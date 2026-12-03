// Data access: typed Supabase calls wrapped in TanStack Query hooks.
// Authorization is enforced by RLS and the RPCs in supabase/migrations, never here.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useUserId } from '../auth/AuthProvider';
import { randomUUID } from 'expo-crypto';
import type { Category } from '../lib/schemas';
import type { AiSuggestion, AnalyticsData } from '@roomsplit/expense-core';
import type { Draft } from './draft';
import type { QuickResponse } from '../lib/quickRequest';

function unwrap<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new ApiError(res.error.message, res.error.code);
  return res.data;
}

function unwrapOne<T>(res: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> {
  const v = unwrap(res);
  if (v === null) throw new ApiError('not found', 'P0002');
  return v as NonNullable<T>;
}

export class ApiError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
  /** Message safe to show to a user. */
  get userMessage(): string {
    if (this.code === '42501') return 'You do not have permission to do that.';
    if (this.code === '54000') return 'Too many attempts. Try again in a few minutes.';
    if (this.code === 'P0001' && this.message.includes('out of date')) return 'Expenses changed after this was prepared. Prepare it again.';
    if (this.code === '22023' && this.message.includes('no expenses')) return 'There are no expenses in that month.';
    if (this.code === '22023' && this.message.includes('exceed')) return 'That is more than is still owed.';
    if (this.code === 'P0001') return this.message.includes('finalized') ? 'That month is finalized and can no longer change.' : this.message.includes('nicknames') ? 'You can have up to 5 nicknames.' : this.message.includes('admin') ? 'A room must keep at least one admin.' : 'That change is not allowed.';
    if (this.code === '22023') return 'Check the details and try again.';
    if (this.code === '23505') return "That nickname is already taken, or it is someone else's name.";
    return 'Something went wrong. Try again.';
  }
}

// ------------------------------------------------------------------ active room
// shortcut: in-memory only; persisted with user_preferences.default_room_id later.
export const useActiveRoomStore = create<{ roomId: string | null; setRoomId: (id: string | null) => void }>((set) => ({
  roomId: null,
  setRoomId: (roomId) => set({ roomId }),
}));

// ------------------------------------------------------------------ profile
export function useProfile() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['profile', uid],
    queryFn: async () => unwrapOne(await supabase.from('profiles').select('id, full_name, upi_id').eq('id', uid).single()),
  });
}

export function useUpdateProfile() {
  const uid = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { upi_id: string | null }) => unwrap(await supabase.from('profiles').update(v).eq('id', uid)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile', uid] }),
  });
}

// ------------------------------------------------------------------ rooms
export interface RoomSummary {
  id: string;
  name: string;
  description: string | null;
  role: 'admin' | 'member';
}

export function useMyRooms() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['rooms', uid],
    queryFn: async (): Promise<RoomSummary[]> => {
      const rows = unwrap(
        await supabase.from('room_members').select('role, rooms!inner(id, name, description)').eq('user_id', uid).eq('status', 'active'),
      );
      return (rows ?? []).map((r) => ({ id: r.rooms.id, name: r.rooms.name, description: r.rooms.description, role: r.role }));
    },
  });
}

/** The selected room, falling back to the first room the user belongs to. */
export function useCurrentRoom() {
  const rooms = useMyRooms();
  const activeId = useActiveRoomStore((s) => s.roomId);
  const room = rooms.data?.find((r) => r.id === activeId) ?? rooms.data?.[0] ?? null;
  return { room, rooms: rooms.data ?? [], isLoading: rooms.isLoading, error: rooms.error };
}

export function useCreateRoom() {
  const qc = useQueryClient();
  const setRoomId = useActiveRoomStore((s) => s.setRoomId);
  return useMutation({
    mutationFn: async (v: { name: string; description?: string }) =>
      unwrap(await supabase.rpc('create_room', { p_name: v.name, p_description: v.description || undefined })),
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: ['rooms'] });
      setRoomId(id);
    },
  });
}

export function useJoinRoom() {
  const qc = useQueryClient();
  const setRoomId = useActiveRoomStore((s) => s.setRoomId);
  return useMutation({
    mutationFn: async (code: string) => {
      const id = unwrap(await supabase.rpc('redeem_invitation', { p_code: code }));
      if (!id) throw new ApiError('invalid invitation', 'invalid_invite');
      return id;
    },
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: ['rooms'] });
      setRoomId(id);
    },
  });
}

export function useCreateInvite(roomId: string) {
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('create_invitation', { p_room: roomId, p_ttl_hours: 72, p_max_uses: 5 })),
  });
}

export interface Member {
  userId: string;
  name: string;
  upiId: string | null;
  role: 'admin' | 'member';
}

export function useMembers(roomId: string | undefined) {
  return useQuery({
    queryKey: ['members', roomId],
    enabled: !!roomId,
    queryFn: async (): Promise<Member[]> => {
      const rows = unwrap(
        await supabase.from('room_members').select('user_id, role, profiles!inner(full_name, upi_id)').eq('room_id', roomId!).eq('status', 'active'),
      );
      return (rows ?? [])
        .map((r) => ({ userId: r.user_id, name: r.profiles.full_name, upiId: r.profiles.upi_id, role: r.role }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

function useRoomMutation<V>(roomId: string, fn: (v: V) => PromiseLike<{ error: { message: string; code?: string } | null }>, also: string[] = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v);
      if (error) throw new ApiError(error.message, error.code);
    },
    onSuccess: () => Promise.all(['members', 'rooms', ...also].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}

export const useRemoveMember = (roomId: string) =>
  useRoomMutation<string>(roomId, (u) => supabase.rpc('remove_member', { p_room: roomId, p_user: u }));
export const useSetRole = (roomId: string) =>
  useRoomMutation<{ userId: string; role: 'admin' | 'member' }>(roomId, (v) => supabase.rpc('set_member_role', { p_room: roomId, p_user: v.userId, p_role: v.role }));
export const useLeaveRoom = (roomId: string) =>
  useRoomMutation<void>(roomId, () => supabase.rpc('leave_room', { p_room: roomId }), ['expenses']);

// ------------------------------------------------------------------ expenses
export interface ExpenseRow {
  id: string;
  name: string;
  amount_paise: number;
  category: Category;
  merchant: string | null;
  expense_date: string;
  paid_by: string;
  created_by: string;
  notes: string | null;
  participants: { user_id: string; share_paise: number }[];
}

export function useExpenses(roomId: string | undefined, range: { from: string; to: string }) {
  return useQuery({
    queryKey: ['expenses', roomId, range.from, range.to],
    enabled: !!roomId,
    queryFn: async (): Promise<ExpenseRow[]> => {
      const rows = unwrap(
        await supabase
          .from('expenses')
          .select('id, name, amount_paise, category, merchant, expense_date, paid_by, created_by, notes, expense_participants(user_id, share_paise)')
          .eq('room_id', roomId!)
          .is('deleted_at', null)
          .gte('expense_date', range.from)
          .lte('expense_date', range.to)
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false }),
      );
      return (rows ?? []).map(({ expense_participants, ...e }) => ({ ...e, participants: expense_participants }));
    },
  });
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: ['expense', id],
    enabled: !!id,
    queryFn: async (): Promise<ExpenseRow> => {
      const { expense_participants, ...e } = unwrapOne(
        await supabase
          .from('expenses')
          .select('id, name, amount_paise, category, merchant, expense_date, paid_by, created_by, notes, expense_participants(user_id, share_paise)')
          .eq('id', id!)
          .single(),
      );
      return { ...e, participants: expense_participants };
    },
  });
}

export interface SaveExpenseInput {
  roomId: string;
  /** Generated once per form open so a double tap or retry cannot create two expenses. */
  idempotencyKey: string;
  expenseId?: string;
  name: string;
  amountPaise: number;
  category: Category;
  merchant?: string;
  date: string;
  paidBy: string;
  notes?: string;
  participants: string[];
  source?: 'manual' | 'voice' | 'receipt';
}

export function useSaveExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: SaveExpenseInput) =>
      unwrap(
        await supabase.rpc('save_expense', {
          p_room: v.roomId,
          p_idempotency_key: v.idempotencyKey,
          p_expense: (v.expenseId ?? null) as string,
          p_name: v.name,
          p_amount_paise: v.amountPaise,
          p_category: v.category,
          p_merchant: (v.merchant || null) as string,
          p_date: v.date,
          p_paid_by: v.paidBy,
          p_notes: (v.notes || null) as string,
          p_source: v.source ?? 'manual',
          p_participants: v.participants,
        }),
      ),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['expenses'] }), qc.invalidateQueries({ queryKey: ['expense'] })]),
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('delete_expense', { p_expense: id })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  });
}

// ------------------------------------------------------------------ AI + receipts
/** One optional AI call for gaps the on-device parser left. Any failure returns null; the app never depends on it. */
export async function fetchAiSuggestion(transcript: string): Promise<AiSuggestion | null> {
  try {
    const res = await Promise.race([
      supabase.functions.invoke('ai-parse-expense', { body: { transcript } }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 10_000)),
    ]);
    const body = res.data as { available?: boolean; result?: AiSuggestion } | null;
    return res.error || !body?.available || !body.result ? null : body.result;
  } catch {
    return null;
  }
}

/** Uploads the receipt photo to private storage and stores OCR text and items. Called after the expense is saved. */
export async function attachReceipt(roomId: string, expenseId: string, userId: string, draft: Draft): Promise<void> {
  if (draft.imageUri) {
    const blob = await (await fetch(draft.imageUri)).blob();
    const path = `${roomId}/${expenseId}/${randomUUID()}.jpg`;
    const up = await supabase.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw new ApiError(up.error.message);
    unwrap(await supabase.from('expense_receipts').insert({ expense_id: expenseId, storage_path: path, ocr_text: draft.ocrText ?? null, uploaded_by: userId, image_hash: (draft.imageHash ?? null) as unknown as number }));
  }
  const rows = [
    ...(draft.items ?? []).map((i) => ({ expense_id: expenseId, name: i.name.slice(0, 200), quantity: i.quantity, price_paise: i.pricePaise, kind: 'item' })),
    ...(draft.taxPaise ? [{ expense_id: expenseId, name: 'Tax', quantity: 1, price_paise: draft.taxPaise, kind: 'tax' }] : []),
    ...(draft.discountPaise ? [{ expense_id: expenseId, name: 'Discount', quantity: 1, price_paise: draft.discountPaise, kind: 'discount' }] : []),
  ];
  if (rows.length) unwrap(await supabase.from('expense_items').insert(rows));
}

// ------------------------------------------------------------------ quick (hands-free) expenses
/** One round trip to the quick-expense function. It answers saved, needs_info, duplicate or rejected; HTTP errors throw. */
export async function callQuickExpense(body: unknown): Promise<QuickResponse> {
  const res = await supabase.functions.invoke('quick-expense', { body: body as Record<string, unknown> });
  if (res.error) {
    const status = (res.error as { context?: { status?: number } }).context?.status;
    throw new ApiError('quick-expense failed', status === 403 ? '42501' : status === 400 ? '22023' : status === 409 ? 'P0001' : undefined);
  }
  return res.data as QuickResponse;
}

/** Undo = soft delete through the same RPC as the normal delete. Restore reverses it. */
export async function undoExpense(id: string): Promise<void> {
  unwrap(await supabase.rpc('delete_expense', { p_expense: id }));
}

// ------------------------------------------------------------------ nicknames (quick add)
export function useMyAliases(roomId: string | undefined) {
  const uid = useUserId();
  return useQuery({
    queryKey: ['aliases', roomId, uid],
    enabled: !!roomId,
    queryFn: async (): Promise<string[]> =>
      (unwrap(await supabase.from('member_aliases').select('alias').eq('room_id', roomId!).eq('user_id', uid).order('created_at')) ?? []).map((r) => r.alias),
  });
}

export function useAliasMutations(roomId: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['aliases'] });
  const add = useMutation({
    mutationFn: async (alias: string) => unwrap(await supabase.rpc('add_member_alias', { p_room: roomId, p_alias: alias })),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: async (alias: string) => unwrap(await supabase.rpc('remove_member_alias', { p_room: roomId, p_alias: alias })),
    onSuccess: done,
  });
  return { add, remove };
}

// ------------------------------------------------------------------ analytics and budgets (phase 6)
/** All numbers come from the room_analytics RPC. The app only draws them. */
export function useAnalytics(roomId: string | undefined, month: string) {
  return useQuery({
    queryKey: ['analytics', roomId, month],
    enabled: !!roomId,
    queryFn: async (): Promise<AnalyticsData> => unwrap(await supabase.rpc('room_analytics', { p_room: roomId!, p_month: month })) as unknown as AnalyticsData,
  });
}

export function useBudgetMutations(roomId: string, month: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['analytics', roomId] });
  const set = useMutation({
    mutationFn: async (v: { category: Category | null; amountPaise: number }) =>
      unwrap(await supabase.rpc('set_budget', { p_room: roomId, p_category: v.category as Category, p_month: month, p_amount_paise: v.amountPaise })),
    onSuccess: done,
  });
  const clear = useMutation({
    mutationFn: async (category: Category | null) =>
      unwrap(await supabase.rpc('clear_budget', { p_room: roomId, p_category: category as Category, p_month: month })),
    onSuccess: done,
  });
  return { set, clear };
}

// ------------------------------------------------------------------ settlements (phase 7)
// The engine runs in SQL (generate_settlement). The app only shows the result and calls the payment RPCs.
export interface SettlementSummary {
  id: string;
  month: string;
  status: 'draft' | 'pending' | 'partially_paid' | 'paid' | 'disputed';
  totalPaise: number;
}

export interface SettlementPayment {
  id: string;
  amountPaise: number;
  method: string;
  upiRef: string | null;
  confirmed: boolean;
}

export interface SettlementTransfer {
  id: string;
  fromId: string;
  toId: string;
  from: string;
  to: string;
  toUpi: string | null;
  paise: number;
  status: 'pending' | 'payer_marked' | 'confirmed' | 'rejected';
  payments: SettlementPayment[];
}

export interface SettlementDetail extends SettlementSummary {
  balances: { userId: string; name: string; paidPaise: number; owedPaise: number; netPaise: number }[];
  transfers: SettlementTransfer[];
}

export function useSettlementHistory(roomId: string | undefined) {
  return useQuery({
    queryKey: ['settlements', roomId],
    enabled: !!roomId,
    queryFn: async (): Promise<SettlementSummary[]> =>
      (unwrap(await supabase.from('monthly_settlements').select('id, period_month, status, total_paise').eq('room_id', roomId!).order('period_month', { ascending: false })) ?? [])
        .map((r) => ({ id: r.id, month: r.period_month, status: r.status, totalPaise: Number(r.total_paise) })),
  });
}

/** One month's settlement with names, balances, transfers and payments. Null when none was prepared yet. */
export function useSettlement(roomId: string | undefined, month: string) {
  return useQuery({
    queryKey: ['settlement', roomId, month],
    enabled: !!roomId,
    queryFn: async (): Promise<SettlementDetail | null> => {
      const s = unwrap(await supabase.from('monthly_settlements').select('id, period_month, status, total_paise').eq('room_id', roomId!).eq('period_month', month).maybeSingle());
      if (!s) return null;
      const [bal, tx] = await Promise.all([
        supabase.from('settlement_balances').select('user_id, paid_paise, owed_paise, net_paise').eq('settlement_id', s.id),
        supabase.from('settlement_transactions').select('id, from_user, to_user, amount_paise, status, settlement_payments(id, amount_paise, method, upi_ref, confirmed_at)').eq('settlement_id', s.id).order('amount_paise', { ascending: false }),
      ]);
      const balances = unwrap(bal) ?? [];
      const txs = unwrap(tx) ?? [];
      const ids = [...new Set([...balances.map((b) => b.user_id), ...txs.flatMap((t) => [t.from_user, t.to_user])])];
      const profiles = unwrap(await supabase.from('profiles').select('id, full_name, upi_id').in('id', ids)) ?? [];
      const byId = new Map(profiles.map((p) => [p.id, p]));
      const name = (id: string) => byId.get(id)?.full_name ?? 'Former member';
      return {
        id: s.id,
        month: s.period_month,
        status: s.status,
        totalPaise: Number(s.total_paise),
        balances: balances.map((b) => ({ userId: b.user_id, name: name(b.user_id), paidPaise: Number(b.paid_paise), owedPaise: Number(b.owed_paise), netPaise: Number(b.net_paise) })).sort((a, b) => b.netPaise - a.netPaise),
        transfers: txs.map((t) => ({
          id: t.id, fromId: t.from_user, toId: t.to_user, from: name(t.from_user), to: name(t.to_user), toUpi: byId.get(t.to_user)?.upi_id ?? null,
          paise: Number(t.amount_paise), status: t.status,
          payments: (t.settlement_payments ?? []).map((p) => ({ id: p.id, amountPaise: Number(p.amount_paise), method: p.method, upiRef: p.upi_ref, confirmed: !!p.confirmed_at })),
        })),
      };
    },
  });
}

export function useSettlementActions(roomId: string) {
  const qc = useQueryClient();
  const done = () => Promise.all([qc.invalidateQueries({ queryKey: ['settlement', roomId] }), qc.invalidateQueries({ queryKey: ['settlements', roomId] })]);
  return {
    generate: useMutation({ mutationFn: async (month: string) => unwrap(await supabase.rpc('generate_settlement', { p_room: roomId, p_month: month })), onSuccess: done }),
    finalize: useMutation({ mutationFn: async (id: string) => unwrap(await supabase.rpc('finalize_settlement', { p_settlement: id })), onSuccess: done }),
    markPaid: useMutation({
      mutationFn: async (v: { transactionId: string; amountPaise: number; method: string; upiRef?: string }) =>
        unwrap(await supabase.rpc('mark_payment_sent', { p_transaction: v.transactionId, p_amount_paise: v.amountPaise, p_method: v.method, p_upi_ref: v.upiRef as string })),
      onSuccess: done,
    }),
    confirm: useMutation({ mutationFn: async (paymentId: string) => unwrap(await supabase.rpc('confirm_payment', { p_payment: paymentId })), onSuccess: done }),
    reject: useMutation({ mutationFn: async (paymentId: string) => unwrap(await supabase.rpc('reject_payment', { p_payment: paymentId })), onSuccess: done }),
  };
}

// ------------------------------------------------------------------ notifications and leaderboard (phase 8)
export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  createdAt: string;
  read: boolean;
}

export function useNotifications() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['notifications', uid],
    queryFn: async (): Promise<AppNotification[]> =>
      (unwrap(await supabase.from('notifications').select('id, type, title, body, created_at, read_at').order('created_at', { ascending: false }).limit(50)) ?? [])
        .map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, createdAt: n.created_at, read: !!n.read_at })),
  });
}

export function useUnreadCount() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['notifications-unread', uid],
    refetchInterval: 30_000,
    queryFn: async (): Promise<number> => {
      const res = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (res.error) throw new ApiError(res.error.message, res.error.code);
      return res.count ?? 0;
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['notifications'] }), qc.invalidateQueries({ queryKey: ['notifications-unread'] })]),
  });
}

export type NotificationGroup = 'settlement' | 'payment' | 'member';

export function useNotificationPrefs() {
  const uid = useUserId();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notification-prefs', uid],
    queryFn: async (): Promise<Record<string, boolean>> => {
      const row = unwrap(await supabase.from('user_preferences').select('notifications').eq('user_id', uid).maybeSingle());
      return (row?.notifications ?? {}) as Record<string, boolean>;
    },
  });
  const set = useMutation({
    mutationFn: async (v: { group: NotificationGroup; enabled: boolean }) =>
      unwrap(await supabase.from('user_preferences').upsert({ user_id: uid, notifications: { ...(q.data ?? {}), [v.group]: v.enabled } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notification-prefs'] }),
  });
  return { prefs: q.data ?? {}, set };
}

export interface LeaderRow {
  user_id: string;
  name: string;
  paid_paise: number;
  expense_count: number;
  share_paise: number;
  paid_back_ratio_pct: number | null;
}

export function useLeaderboard(roomId: string | undefined, month: string) {
  return useQuery({
    queryKey: ['leaderboard', roomId, month],
    enabled: !!roomId,
    queryFn: async (): Promise<LeaderRow[]> => (unwrap(await supabase.rpc('room_leaderboard', { p_room: roomId!, p_month: month })) ?? []) as unknown as LeaderRow[],
  });
}
