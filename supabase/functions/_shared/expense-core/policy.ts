import type { Category } from './categories.ts';
import { toISODate } from './dates.ts';
import { resolveMember, type Member } from './resolveMember.ts';
import type { ParsedExpense } from './parseVoice.ts';
import type { ParsedReceipt } from './parseReceipt.ts';

export interface PolicyContext {
  members: Member[]; // active members of the resolved room
  selfId: string;
  today: Date;
  autoLimitPaise: number;
  confirmLarge?: boolean; // the user already confirmed an amount over the limit
}

export interface AutoExpense {
  name: string;
  amountPaise: number;
  category: Category;
  merchant?: string;
  date: string;
  paidBy: string;
  participants: string[];
  source: 'voice' | 'receipt';
}

export type AskField = 'amount' | 'payer' | 'participants' | 'date' | 'confirm_large';

export type Decision =
  | { action: 'save'; expense: AutoExpense }
  | { action: 'ask'; field: AskField; question: string; options?: string[] };

const MAX_AGE_DAYS = 60;
const VERBS = 'bought|paid|spent|purchased|got|ordered|payed|pays|buys|pay';
const END = String.raw`(?=\s+(?:for|on|of|worth|yesterday|today|last|this|and split|split|between|from|at)\b|[,.]|$)`;

const ask = (field: AskField, question: string, options?: string[]): Decision => ({ action: 'ask', field, question, options });
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
const nameOf = (members: Member[], id: string) => members.find((m) => m.id === id)?.name ?? 'them';

function dateProblem(iso: string, today: Date): boolean {
  const days = (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.parse(iso)) / 86_400_000;
  return !(days >= 0 && days <= MAX_AGE_DAYS);
}

/** Who paid, from the sentence. No subject at all means the speaker. */
export function extractPayerPhrase(transcript: string): string {
  const t = transcript.trim().replace(/\s+/g, ' ');
  const by = new RegExp(String.raw`\bpaid\s+by\s+(.+?)${END}`, 'i').exec(t);
  if (by) return by[1];
  const subject = new RegExp(String.raw`^(?:(?:hey|ok|okay|so|um|please)\s+)*(.*?)\b(?:${VERBS})\b`, 'i').exec(t);
  // No English verb found (other languages, or a bare phrase): the payer is unknown, never silently the speaker.
  if (!subject) return '';
  const s = subject[1].replace(/\b(just|also|already)\b/gi, '').trim();
  return s || 'i';
}

/** "split between Bob and Sarah" gives their names; null means nothing was said (everyone). */
export function extractParticipantPhrases(transcript: string): string[] | null {
  const m = /\b(?:split|shared?|divided?)\s+(?:it\s+)?(?:equally\s+)?(?:between|among|with|amongst)\s+(.+?)\s*[.]?$/i.exec(transcript.trim());
  if (!m) return null;
  return m[1].split(/\s*(?:,|\band\b|&)\s*/i).map((s) => s.trim()).filter(Boolean);
}

function resolveParticipants(phrases: string[] | null, ctx: PolicyContext): { ids: string[] } | { ask: Decision } {
  const all = ctx.members.map((m) => m.id);
  if (!phrases) return { ids: all };
  const ids = new Set<string>();
  for (const p of phrases) {
    const r = resolveMember(p, ctx.members, ctx.selfId);
    if (r.kind === 'group') return { ids: all };
    if (r.kind === 'one') ids.add(r.id);
    else if (r.kind === 'ambiguous') return { ask: ask('participants', `Which ${p}?`, r.ids) };
    else return { ask: ask('participants', `Who is "${p}"? Pick the people to split with.`) };
  }
  return ids.size ? { ids: [...ids] } : { ask: ask('participants', 'Who should this be split between?') };
}

/** Drops payer names, pronouns and verbs the parser left in the name: "Bob bought groceries" becomes "Groceries". */
function tidyName(name: string, members: Member[], category: Category): string {
  const memberWords = new Set(members.flatMap((m) => m.name.toLowerCase().split(/\s+/)));
  const noise = new RegExp(String.raw`\b(?:${VERBS}|i|we|me|my|by)\b`, 'gi');
  const words = name.replace(noise, ' ').split(/\s+/).filter((w) => w && !memberWords.has(w.toLowerCase()));
  const t = words.join(' ');
  if (t) return t[0].toUpperCase() + t.slice(1);
  return category === 'others' ? 'Expense' : category[0].toUpperCase() + category.slice(1);
}

/** Decides save or ask for a spoken expense. Pure: no AI, no I/O. */
export function decideVoice(
  transcript: string,
  parsed: ParsedExpense,
  ctx: PolicyContext,
  overrides: { payerId?: string; participantIds?: string[] } = {}, // answers the user gave to an earlier question
): Decision {
  const noAmount = parsed.amountPaise === null || parsed.warnings.some((w) => /more than one number|no amount/i.test(w));
  const payerText = extractPayerPhrase(transcript);
  const known = (id?: string) => (id && ctx.members.some((m) => m.id === id) ? id : undefined);
  const forcedPayer = known(overrides.payerId);
  const payer = forcedPayer ? { kind: 'one' as const, id: forcedPayer } : resolveMember(payerText, ctx.members, ctx.selfId);

  if (parsed.amountPaise === null || noAmount) {
    const who = payer.kind === 'one' && payer.id !== ctx.selfId ? nameOf(ctx.members, payer.id) : null;
    return ask('amount', who ? `How much did ${who} pay?` : 'How much was it?');
  }
  const amount = parsed.amountPaise;
  if (payer.kind === 'ambiguous') return ask('payer', 'Which one paid?', payer.ids);
  // No payer words and no roommate named: the speaker paid. A named person we cannot place still asks.
  const heardWords = new Set(transcript.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const namesSomeone = ctx.members.some((m) => heardWords.has(m.name.split(/\s+/)[0].toLowerCase()));
  if (payer.kind === 'none' && (payerText || namesSomeone)) return ask('payer', payerText ? `Who is "${payerText}"? Pick who paid.` : 'Who paid?');
  // "We spent 300": the speaker paid, split across everyone (design Q3).
  const paidBy = payer.kind === 'one' ? payer.id : ctx.selfId;
  // No category said: groceries.
  const category: Category = parsed.category === 'others' ? 'groceries' : parsed.category;

  const forcedParts = overrides.participantIds?.filter((id) => known(id));
  const parts = forcedParts?.length ? { ids: [...new Set(forcedParts)] } : resolveParticipants(extractParticipantPhrases(transcript), ctx);
  if ('ask' in parts) return parts.ask;

  if (dateProblem(parsed.date, ctx.today)) return ask('date', 'Which date was it?');
  if (amount > ctx.autoLimitPaise && !ctx.confirmLarge) return ask('confirm_large', `${rupees(amount)} is a large expense. Save it?`);

  return {
    action: 'save',
    expense: {
      name: tidyName(parsed.name, ctx.members, category),
      amountPaise: amount,
      category,
      merchant: parsed.merchant,
      date: parsed.date,
      paidBy,
      participants: parts.ids,
      source: 'voice',
    },
  };
}

/** Decides save or ask for a scanned receipt. A receipt never says who paid, so the payer is the caller. */
export function decideReceipt(parsed: ParsedReceipt, ctx: PolicyContext): Decision {
  const total = parsed.totalPaise;
  if (total === null || parsed.warnings.some((w) => /no total line|could not read a total|do not add up/i.test(w))) {
    return ask('amount', 'I could not read the total clearly. What is it?');
  }
  const date = parsed.date ?? toISODate(ctx.today);
  if (dateProblem(date, ctx.today)) return ask('date', 'The receipt date looks wrong. Which date was it?');
  if (total > ctx.autoLimitPaise && !ctx.confirmLarge) return ask('confirm_large', `${rupees(total)} is a large expense. Save it?`);

  return {
    action: 'save',
    expense: {
      name: parsed.store ?? 'Receipt',
      amountPaise: total,
      category: parsed.category,
      merchant: parsed.store,
      date,
      paidBy: ctx.selfId,
      participants: ctx.members.map((m) => m.id),
      source: 'receipt',
    },
  };
}
