// Request and response shapes for the quick-expense Edge Function (supabase/functions/_shared/quickExpense.ts).
import { formatPaise, type Category, type ParsedReceipt } from '@roomsplit/expense-core';

export type QuickSource = 'voice' | 'receipt' | 'widget_voice' | 'widget_receipt';

export interface ReceiptPayload {
  merchant: string | null;
  total_paise: number | null;
  date: string | null;
  tax_paise: number;
  discount_paise: number;
  category: Category;
  items: { name: string; quantity: number; price_paise: number }[];
  image_hash: string | null;
  ocr_total_confident: boolean;
}

export type QuickAnswer =
  | { field: 'amount'; value: string }
  | { field: 'payer'; value: string }
  | { field: 'participants'; value: string[] }
  | { field: 'date'; value: string }
  | { field: 'room'; value: string }
  | { field: 'confirm_large'; value: boolean };

export type NeedsField = 'amount' | 'payer' | 'participants' | 'date' | 'confirm_large' | 'room';

export type QuickResponse =
  | { status: 'saved'; expense_id: string; undo_until: string; summary: { name: string; amount_paise: number; paid_by: string; paid_by_name: string; category: Category; date: string } }
  | { status: 'needs_info'; field: NeedsField; question: string; options?: { id: string; name: string }[] }
  | { status: 'duplicate'; match: { expense_id: string; name: string; amount_paise: number; expense_date: string; reason: string } }
  | { status: 'rejected'; reason: 'rate_limited' | 'quick_add_disabled' | 'not_member' | 'no_room' };

/** What one capture holds across the clarification round trips. The key is created once per capture. */
export interface Capture {
  key: string;
  source: QuickSource;
  roomId: string | null;
  clientDate: string;
  transcript?: string;
  receipt?: ReceiptPayload;
}

export function receiptPayload(r: ParsedReceipt, imageHash: string | null = null): ReceiptPayload {
  return {
    merchant: r.store ?? null,
    total_paise: r.totalPaise,
    date: r.date ?? null,
    tax_paise: r.taxPaise,
    discount_paise: r.discountPaise,
    category: r.category,
    items: r.items.map((i) => ({ name: i.name, quantity: i.quantity, price_paise: i.pricePaise })),
    image_hash: imageHash,
    ocr_total_confident: r.totalPaise !== null && !r.warnings.some((w) => /no total line|could not read a total/i.test(w)),
  };
}

export function buildRequest(c: Capture, extra: { answer?: QuickAnswer; forceDuplicate?: boolean } = {}) {
  return {
    idempotency_key: c.key,
    source: c.source,
    room_id: c.roomId,
    client_date: c.clientDate,
    transcript: c.transcript ?? null,
    receipt: c.receipt ?? null,
    force_duplicate: extra.forceDuplicate === true,
    answer: extra.answer ?? null,
  };
}

/** "₹200 · Bob · Groceries" */
export function savedLine(s: Extract<QuickResponse, { status: 'saved' }>['summary']): string {
  return `${formatPaise(s.amount_paise)} · ${s.paid_by_name || 'Someone'} · ${s.name}`;
}

export function rejectionText(reason: Extract<QuickResponse, { status: 'rejected' }>['reason']): string {
  switch (reason) {
    case 'rate_limited': return 'Too many quick expenses in the last hour. Add this one with the form.';
    case 'quick_add_disabled': return 'Quick add is turned off for you in this room.';
    case 'not_member': return 'You are not a member of that room.';
    case 'no_room': return 'Create or join a room first.';
  }
}

export function duplicateText(m: Extract<QuickResponse, { status: 'duplicate' }>['match']): string {
  const why = m.reason === 'same_photo' ? 'the same receipt photo' : m.reason === 'same_merchant' ? 'the same shop, amount and day' : 'the same amount, day and name';
  return `${formatPaise(m.amount_paise)} for “${m.name}” on ${m.expense_date} is already in this room: ${why}.`;
}
