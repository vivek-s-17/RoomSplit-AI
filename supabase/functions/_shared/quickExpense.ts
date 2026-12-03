// Core of the quick-expense Edge Function, free of Deno APIs so vitest can drive it.
// Flow: validate -> resolve room and members -> deterministic parse (AI only fills gaps) -> policy -> save RPC.
// The model never decides who pays, how much, or whether to save. The policy and the database do.
import {
  CATEGORIES,
  decideReceipt,
  decideVoice,
  MAX_PAISE,
  mergeAi,
  parseRupeesToPaise,
  parseVoice,
  type Category,
  type Member,
  type ParsedReceipt,
  type PolicyContext,
} from './expense-core/index.ts';
import { matchPeopleWithProvider, MAX_INPUT, parseWithProvider, type LLMProvider } from './llm.ts';

export type Source = 'voice' | 'receipt' | 'widget_voice' | 'widget_receipt';
const SOURCES: Source[] = ['voice', 'receipt', 'widget_voice', 'widget_receipt'];

export interface ReceiptInput {
  merchant: string | null;
  total_paise: number | null;
  date: string | null;
  tax_paise: number;
  discount_paise: number;
  category: Category;
  items: { name: string; quantity: number; price_paise: number }[];
  image_hash: string | null; // 64-bit as a decimal string: JSON numbers lose precision
  ocr_total_confident: boolean;
}

export type Answer =
  | { field: 'amount'; value: string | number }
  | { field: 'payer'; value: string }
  | { field: 'participants'; value: string[] }
  | { field: 'date'; value: string }
  | { field: 'room'; value: string }
  | { field: 'confirm_large'; value: boolean };

export interface QuickRequest {
  idempotency_key: string;
  source: Source;
  room_id: string | null;
  client_date: string | null; // the phone's local date, YYYY-MM-DD
  transcript: string | null;
  receipt: ReceiptInput | null;
  force_duplicate: boolean;
  answer: Answer | null;
}

export type QuickResponse =
  | { status: 'saved'; expense_id: string; undo_until: string; summary: { name: string; amount_paise: number; paid_by: string; paid_by_name: string; category: Category; date: string } }
  | { status: 'needs_info'; field: 'amount' | 'payer' | 'participants' | 'date' | 'confirm_large' | 'room'; question: string; options?: { id: string; name: string }[] }
  | { status: 'duplicate'; match: unknown }
  | { status: 'rejected'; reason: 'rate_limited' | 'quick_add_disabled' | 'not_member' | 'no_room' };

export interface RoomInfo {
  id: string;
  autoLimitPaise: number;
  members: Member[];
}

export interface SaveAutoArgs {
  roomId: string;
  idempotencyKey: string;
  source: Source;
  name: string;
  amountPaise: number;
  category: Category;
  merchant: string | null;
  date: string;
  paidBy: string;
  participants: string[];
  imageHash: string | null;
  forceDuplicate: boolean;
  confirmedLarge: boolean;
}

export type SaveAutoResult =
  | { status: 'saved'; expense_id: string; undo_until: string }
  | { status: 'duplicate'; match: unknown }
  | { status: 'rejected'; reason: string };

export interface QuickDeps {
  userId: string;
  listRooms(): Promise<{ id: string; name: string }[]>;
  loadRoom(roomId: string): Promise<RoomInfo | null>;
  saveAuto(args: SaveAutoArgs): Promise<SaveAutoResult>;
  llm: LLMProvider | null;
  llmAllowed(): Promise<boolean>;
  serverDate: string; // YYYY-MM-DD, UTC
}

// ---------------------------------------------------------------- request validation
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRealDate(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

const isPaise = (v: unknown, min = 1): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= MAX_PAISE;
const clean = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

function parseHash(v: unknown): string | null {
  if (typeof v !== 'string' || !/^-?\d{1,19}$/.test(v)) return null;
  const b = BigInt(v);
  return b >= -(2n ** 63n) && b < 2n ** 63n ? v : null;
}

function parseReceiptInput(v: unknown): ReceiptInput | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const items = Array.isArray(r.items) ? r.items : [];
  if (items.length > 100) return null;
  const outItems: ReceiptInput['items'] = [];
  for (const it of items) {
    const o = (it ?? {}) as Record<string, unknown>;
    const name = clean(o.name, 200);
    if (!name || !isPaise(o.price_paise) || typeof o.quantity !== 'number' || !(o.quantity > 0) || o.quantity > 100000) return null;
    outItems.push({ name, quantity: o.quantity, price_paise: o.price_paise });
  }
  const tax = r.tax_paise === undefined ? 0 : r.tax_paise;
  const disc = r.discount_paise === undefined ? 0 : r.discount_paise;
  if (!isPaise(tax, 0) || !isPaise(disc, 0)) return null;
  if (r.total_paise !== null && r.total_paise !== undefined && !isPaise(r.total_paise)) return null;
  const hash = r.image_hash == null ? null : parseHash(r.image_hash);
  if (r.image_hash != null && hash === null) return null;
  return {
    merchant: clean(r.merchant, 120),
    total_paise: (r.total_paise as number | null | undefined) ?? null,
    date: isRealDate(r.date) ? r.date : null,
    tax_paise: tax,
    discount_paise: disc,
    category: (CATEGORIES as readonly string[]).includes(r.category as string) ? (r.category as Category) : 'others',
    items: outItems,
    image_hash: hash,
    ocr_total_confident: r.ocr_total_confident === true,
  };
}

function parseAnswer(v: unknown): Answer | null | 'bad' {
  if (v == null) return null;
  const a = v as { field?: unknown; value?: unknown };
  switch (a.field) {
    case 'amount': return typeof a.value === 'string' || typeof a.value === 'number' ? { field: 'amount', value: a.value } : 'bad';
    case 'payer':
    case 'room': return typeof a.value === 'string' && UUID.test(a.value) ? { field: a.field, value: a.value } : 'bad';
    case 'participants': return Array.isArray(a.value) && a.value.length <= 50 && a.value.every((x) => typeof x === 'string' && UUID.test(x)) ? { field: 'participants', value: a.value as string[] } : 'bad';
    case 'date': return isRealDate(a.value) ? { field: 'date', value: a.value } : 'bad';
    case 'confirm_large': return typeof a.value === 'boolean' ? { field: 'confirm_large', value: a.value } : 'bad';
    default: return 'bad';
  }
}

/** Returns null for anything malformed. The caller answers 400. */
export function parseRequest(body: unknown): QuickRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.idempotency_key !== 'string' || !UUID.test(b.idempotency_key)) return null;
  if (!SOURCES.includes(b.source as Source)) return null;
  if (b.room_id != null && (typeof b.room_id !== 'string' || !UUID.test(b.room_id))) return null;
  const answer = parseAnswer(b.answer);
  if (answer === 'bad') return null;

  const transcript = typeof b.transcript === 'string' ? b.transcript.trim() : null;
  if (transcript !== null && (transcript.length === 0 || transcript.length > MAX_INPUT)) return null;
  const receipt = b.receipt == null ? null : parseReceiptInput(b.receipt);
  if (b.receipt != null && !receipt) return null;
  if ((transcript === null) === (receipt === null)) return null; // exactly one input
  const voiceSource = (b.source as string).endsWith('voice');
  if (voiceSource !== (transcript !== null)) return null;

  return {
    idempotency_key: b.idempotency_key,
    source: b.source as Source,
    room_id: (b.room_id as string | null | undefined) ?? null,
    client_date: isRealDate(b.client_date) ? b.client_date : null,
    transcript,
    receipt,
    force_duplicate: b.force_duplicate === true,
    answer,
  };
}

// ---------------------------------------------------------------- helpers
/** An AI amount is only trusted when its digits appear in what the user said (2.5k, 1 lakh, 2,500). */
export function amountInTranscript(paise: number, transcript: string): boolean {
  const nums = [...transcript.replace(/,/g, '').matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  return nums.some((n) => [1, 100, 1000, 100_000, 10_000_000].some((mult) => Math.round(n * mult * 100) === paise));
}

function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The phone's date, unless it is more than two days from the server's (clock or tampering). */
function pickToday(clientDate: string | null, serverDate: string): Date {
  if (clientDate && Math.abs(Date.parse(clientDate) - Date.parse(serverDate)) <= 2 * 86_400_000) return localDate(clientDate);
  return localDate(serverDate);
}

const needsMore = (p: { amountPaise: number | null; category: string; name: string }) => p.amountPaise === null || p.category === 'others' || !p.name;

const asking = (field: Extract<QuickResponse, { status: 'needs_info' }>['field'], question: string, options?: { id: string; name: string }[]): QuickResponse =>
  ({ status: 'needs_info', field, question, ...(options ? { options } : {}) });

// ---------------------------------------------------------------- main
export async function handleQuickExpense(req: QuickRequest, deps: QuickDeps): Promise<QuickResponse> {
  // 1. Room
  const rooms = await deps.listRooms();
  let roomId = req.answer?.field === 'room' ? req.answer.value : req.room_id;
  if (roomId && !rooms.some((r) => r.id === roomId)) return { status: 'rejected', reason: 'not_member' };
  if (!roomId) {
    if (rooms.length === 0) return { status: 'rejected', reason: 'no_room' };
    if (rooms.length > 1) return asking('room', 'Which room?', rooms);
    roomId = rooms[0].id;
  }
  const room = await deps.loadRoom(roomId);
  if (!room || !room.members.some((m) => m.id === deps.userId)) return { status: 'rejected', reason: 'not_member' };

  const ctx: PolicyContext = {
    members: room.members,
    selfId: deps.userId,
    today: pickToday(req.client_date, deps.serverDate),
    autoLimitPaise: room.autoLimitPaise,
    confirmLarge: req.answer?.field === 'confirm_large' && req.answer.value === true,
  };
  const options = (ids: string[]) => ids.map((id) => ({ id, name: room.members.find((m) => m.id === id)?.name ?? '?' }));

  // 2. Decide
  let expenseDecision;
  if (req.transcript !== null) {
    let parsed = parseVoice(req.transcript, ctx.today);
    const overrides: { payerId?: string; participantIds?: string[] } = {};

    if (req.answer?.field === 'amount') {
      const paise = parseRupeesToPaise(String(req.answer.value));
      if (paise === null) return asking('amount', 'Enter the amount as a number, like 250 or 99.50.');
      parsed = { ...parsed, amountPaise: paise, warnings: parsed.warnings.filter((w) => !/amount|number|currency/i.test(w)) };
    } else if (req.answer?.field === 'date') {
      parsed = { ...parsed, date: req.answer.value };
    } else if (req.answer?.field === 'payer') overrides.payerId = req.answer.value;
    else if (req.answer?.field === 'participants') overrides.participantIds = req.answer.value;

    // AI fills gaps only: no amount, no category or no name. A failed or refused AI call just means we ask.
    if (deps.llm && req.answer?.field !== 'amount' && needsMore(parsed)) {
      try {
        if (await deps.llmAllowed()) {
          const ai = await parseWithProvider(deps.llm, req.transcript, deps.serverDate);
          const safe = ai && ai.amountPaise !== null && !amountInTranscript(ai.amountPaise, req.transcript) ? { ...ai, amountPaise: null } : ai;
          parsed = mergeAi(parsed, safe);
        }
      } catch {
        // never log the transcript
      }
    }
    expenseDecision = decideVoice(req.transcript, parsed, ctx, overrides);

    // The deterministic resolver is English only. When it could not name the payer or the split, let the model
    // pick members from this room's list (ids validated), then decide again. Ambiguity with options stays a question.
    const d = expenseDecision;
    const unresolved = d.action === 'ask' && !d.options && (d.field === 'payer' || d.field === 'participants') && req.answer?.field !== d.field;
    if (unresolved && deps.llm) {
      try {
        if (await deps.llmAllowed()) {
          const people = await matchPeopleWithProvider(deps.llm, req.transcript, room.members, deps.userId);
          if (d.field === 'payer' && people.payerId) overrides.payerId = people.payerId;
          if (d.field === 'participants' && people.participantIds) overrides.participantIds = people.participantIds;
          expenseDecision = decideVoice(req.transcript, parsed, ctx, overrides);
        }
      } catch {
        // never log the transcript
      }
    }
  } else {
    const r = req.receipt!;
    const userTotal = req.answer?.field === 'amount' ? parseRupeesToPaise(String(req.answer.value)) : null;
    if (req.answer?.field === 'amount' && userTotal === null) return asking('amount', 'Enter the total as a number, like 250 or 99.50.');
    const total = userTotal ?? r.total_paise;
    const date = req.answer?.field === 'date' ? req.answer.value : r.date;

    const warnings: string[] = [];
    if (userTotal === null) {
      if (total === null) warnings.push('Could not read a total.');
      else if (!r.ocr_total_confident) warnings.push('No total line found.');
      const sum = r.items.reduce((s, i) => s + i.price_paise, 0) + r.tax_paise - r.discount_paise;
      if (total !== null && r.items.length && Math.abs(sum - total) > 100) warnings.push('Items, tax and discount do not add up.');
    }
    if (!date) warnings.push('Could not read the date.');
    const parsed: ParsedReceipt = {
      store: r.merchant ?? undefined,
      date: date ?? undefined,
      totalPaise: total,
      taxPaise: r.tax_paise,
      discountPaise: r.discount_paise,
      items: r.items.map((i) => ({ name: i.name, quantity: i.quantity, pricePaise: i.price_paise })),
      category: r.category,
      warnings,
    };
    expenseDecision = decideReceipt(parsed, ctx);
  }

  if (expenseDecision.action === 'ask') {
    const d = expenseDecision;
    return asking(d.field, d.question, d.options ? options(d.options) : undefined);
  }

  // 3. Save through the database function, which re-checks everything.
  const e = expenseDecision.expense;
  const result = await deps.saveAuto({
    roomId: room.id,
    idempotencyKey: req.idempotency_key,
    source: req.source,
    name: e.name.slice(0, 120),
    amountPaise: e.amountPaise,
    category: e.category,
    merchant: e.merchant ? e.merchant.slice(0, 120) : null,
    date: e.date,
    paidBy: e.paidBy,
    participants: e.participants,
    imageHash: req.receipt?.image_hash ?? null,
    forceDuplicate: req.force_duplicate,
    confirmedLarge: ctx.confirmLarge === true,
  });

  if (result.status === 'saved') {
    return {
      status: 'saved',
      expense_id: result.expense_id,
      undo_until: result.undo_until,
      summary: {
        name: e.name,
        amount_paise: e.amountPaise,
        paid_by: e.paidBy,
        paid_by_name: room.members.find((m) => m.id === e.paidBy)?.name ?? '',
        category: e.category,
        date: e.date,
      },
    };
  }
  if (result.status === 'duplicate') return { status: 'duplicate', match: result.match };
  switch (result.reason) {
    case 'over_limit': return asking('confirm_large', 'This is a large expense. Save it?');
    case 'bad_date': return asking('date', 'Which date was it?');
    case 'quick_add_disabled': return { status: 'rejected', reason: 'quick_add_disabled' };
    default: return { status: 'rejected', reason: 'rate_limited' };
  }
}
