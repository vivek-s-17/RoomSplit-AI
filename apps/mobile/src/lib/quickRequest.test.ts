import { describe, expect, it } from 'vitest';
import { parseReceipt } from '@roomsplit/expense-core';
import { buildRequest, duplicateText, receiptPayload, rejectionText, savedLine, type Capture } from './quickRequest';

const cap: Capture = { key: 'k', source: 'widget_voice', roomId: null, clientDate: '2026-12-03', transcript: 'Bob bought groceries for 200' };

describe('buildRequest', () => {
  it('sends the transcript and no receipt for voice', () => {
    const r = buildRequest(cap);
    expect(r).toMatchObject({ idempotency_key: 'k', transcript: 'Bob bought groceries for 200', receipt: null, answer: null, force_duplicate: false });
  });
  it('keeps the same key across an answer and a forced retry', () => {
    expect(buildRequest(cap, { answer: { field: 'amount', value: '250' } }).idempotency_key).toBe('k');
    expect(buildRequest(cap, { forceDuplicate: true })).toMatchObject({ idempotency_key: 'k', force_duplicate: true });
  });
  it('sends a receipt and no transcript for photos', () => {
    const c: Capture = { key: 'k2', source: 'widget_receipt', roomId: 'r', clientDate: '2026-12-03', receipt: receiptPayload(parseReceipt('D Mart\nMilk 60.00\nGrand Total 60.00')) };
    expect(buildRequest(c)).toMatchObject({ transcript: null, room_id: 'r', receipt: { total_paise: 6000, items: [{ name: 'Milk', price_paise: 6000 }] } });
  });
});

describe('receiptPayload', () => {
  it('is confident when a Total line was read', () => {
    expect(receiptPayload(parseReceipt('Shop\nMilk 60.00\nGrand Total 60.00')).ocr_total_confident).toBe(true);
  });
  it('is not confident when the total was a guess', () => {
    expect(receiptPayload(parseReceipt('Corner Store\nPen 10.00\nNotebook 120.00')).ocr_total_confident).toBe(false);
  });
  it('is not confident with no total at all', () => {
    const p = receiptPayload(parseReceipt('hello'));
    expect(p.total_paise).toBeNull();
    expect(p.ocr_total_confident).toBe(false);
  });
});

describe('texts', () => {
  it('formats the saved line', () =>
    expect(savedLine({ name: 'Groceries', amount_paise: 20000, paid_by: 'b', paid_by_name: 'Bob', category: 'groceries', date: '2026-12-03' })).toBe('₹200.00 · Bob · Groceries'));
  it('explains each rejection', () => {
    for (const r of ['rate_limited', 'quick_add_disabled', 'not_member', 'no_room'] as const) expect(rejectionText(r).length).toBeGreaterThan(10);
  });
  it('explains a duplicate', () =>
    expect(duplicateText({ expense_id: 'e', name: 'Dinner', amount_paise: 55000, expense_date: '2026-12-03', reason: 'same_merchant' })).toContain('same shop'));
});
