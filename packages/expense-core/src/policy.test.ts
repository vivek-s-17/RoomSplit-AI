import { describe, expect, it } from 'vitest';
import { decideReceipt, decideVoice, extractParticipantPhrases, extractPayerPhrase, type PolicyContext } from './policy.ts';
import { parseVoice } from './parseVoice.ts';
import { parseReceipt } from './parseReceipt.ts';

const today = new Date(2026, 11, 3);
const ctx: PolicyContext = {
  members: [{ id: 'a', name: 'Alice' }, { id: 'b', name: 'Bob' }, { id: 's', name: 'Sarah' }, { id: 'r1', name: 'Ravi K' }, { id: 'r2', name: 'Ravi S' }],
  selfId: 'a',
  today,
  autoLimitPaise: 1_000_000,
};
const everyone = ['a', 'b', 's', 'r1', 'r2'];
const voice = (t: string, c = ctx) => decideVoice(t, parseVoice(t, today), c);

describe('payer phrase', () => {
  it.each([
    ['Bob bought groceries for 200', 'Bob'],
    ['I paid 500 rupees for electricity', 'I'],
    ['Sarah spent 350 on dinner yesterday', 'Sarah'],
    ['bought milk for 60', 'i'],
    ['groceries paid by Bob for 200', 'Bob'],
    ['hey we spent 300 on dinner', 'we'],
  ])('%s', (t, who) => expect(extractPayerPhrase(t)).toBe(who));

  it('does not guess the speaker when no English verb is found', () => {
    expect(extractPayerPhrase('Bob ne 200 rupaye ka ration kharida')).toBe('');
    expect(extractPayerPhrase('बॉब ने 200 रुपये का राशन खरीदा')).toBe('');
  });
  it('asks who paid instead of charging the speaker', () => {
    expect(voice('Bob ne 200 rupees for ration kharida')).toMatchObject({ action: 'ask', field: 'payer', question: 'Who paid?' });
  });
});

describe('participant phrase', () => {
  it('reads two names', () => expect(extractParticipantPhrases('Bob paid 300 split between Alice and Sarah')).toEqual(['Alice', 'Sarah']));
  it('returns null when nothing said', () => expect(extractParticipantPhrases('Bob paid 300')).toBeNull());
});

describe('decideVoice: the design table', () => {
  it('saves "Bob bought groceries for 200"', () => {
    expect(voice('Bob bought groceries for 200')).toMatchObject({
      action: 'save',
      expense: { paidBy: 'b', amountPaise: 20000, category: 'groceries', participants: everyone, source: 'voice' },
    });
  });
  it('saves "I paid 500 for electricity" with the caller as payer', () => {
    expect(voice('I paid 500 for electricity')).toMatchObject({ action: 'save', expense: { paidBy: 'a', amountPaise: 50000, category: 'electricity' } });
  });
  it('saves "We spent 300 on dinner": caller pays, split everyone', () => {
    expect(voice('We spent 300 on dinner')).toMatchObject({ action: 'save', expense: { paidBy: 'a', amountPaise: 30000, participants: everyone } });
  });
  it('asks only for the amount when missing', () => {
    expect(voice('Sarah bought something yesterday')).toMatchObject({ action: 'ask', field: 'amount', question: 'How much did Sarah pay?' });
  });
  it('asks which Ravi', () => {
    expect(voice('Ravi paid 500 for internet')).toMatchObject({ action: 'ask', field: 'payer', options: ['r1', 'r2'] });
  });
  it('asks about an unknown payer', () => {
    expect(voice('Priya paid 500 for internet')).toMatchObject({ action: 'ask', field: 'payer' });
  });
  it('asks when two numbers are heard', () => {
    expect(voice('Bob bought 3 items 450')).toMatchObject({ action: 'ask', field: 'amount' });
  });
  it('asks to confirm over the limit, saves once confirmed', () => {
    expect(voice('I paid 90000 rupees for rent')).toMatchObject({ action: 'ask', field: 'confirm_large' });
    expect(voice('I paid 90000 rupees for rent', { ...ctx, confirmLarge: true })).toMatchObject({ action: 'save' });
  });
  it('treats a bare number as rupees and defaults to groceries paid by the speaker', () => {
    expect(voice('350rs')).toMatchObject({ action: 'save', expense: { amountPaise: 35000, category: 'groceries', paidBy: 'a' } });
  });
  it('still asks who paid when a roommate is named without a verb', () => {
    expect(voice('Bob groceries 200 d-mart')).toMatchObject({ action: 'ask', field: 'payer' });
  });
  it('splits only between named people', () => {
    expect(voice('Bob paid 300 rupees for dinner split between Alice and Sarah')).toMatchObject({
      action: 'save',
      expense: { paidBy: 'b', participants: ['a', 's'] },
    });
  });
  it('asks when a split name is unknown', () => {
    expect(voice('Bob paid 300 rupees for dinner split between Alice and Zed')).toMatchObject({ action: 'ask', field: 'participants' });
  });
  it('resolves yesterday', () => {
    expect(voice('Sarah spent 350 rupees on dinner yesterday')).toMatchObject({ action: 'save', expense: { date: '2026-12-02', paidBy: 's' } });
  });
});

describe('decideVoice: expense name', () => {
  const name = (t: string) => { const d = voice(t); return d.action === 'save' ? d.expense.name : d; };
  it('drops the payer and verb', () => expect(name('Bob bought groceries for 200')).toBe('Groceries'));
  it('falls back to the category', () => expect(name('Bob paid 500 rupees for electricity')).toBe('Electricity'));
  it('keeps a real item name', () => expect(name('Sarah bought pizza for 300 rupees')).toBe('Pizza'));
});

describe('decideReceipt', () => {
  it('saves a clear receipt with the caller as payer', () => {
    const r = parseReceipt('D Mart\nDate: 02/12/2026\nMilk 60.00\nGrand Total 60.00');
    expect(decideReceipt(r, ctx)).toMatchObject({ action: 'save', expense: { paidBy: 'a', amountPaise: 6000, source: 'receipt', date: '2026-12-02' } });
  });
  it('asks when there is no total line', () => {
    expect(decideReceipt(parseReceipt('Corner Store\nPen 10.00\nNotebook 120.00'), ctx)).toMatchObject({ action: 'ask', field: 'amount' });
  });
  it('asks when items do not add up', () => {
    expect(decideReceipt(parseReceipt('Shop\nMilk 60.00\nTotal 500.00'), ctx)).toMatchObject({ action: 'ask', field: 'amount' });
  });
  it('asks for a date more than 60 days old', () => {
    expect(decideReceipt(parseReceipt('Shop\nDate: 01/01/2026\nMilk 60.00\nTotal 60.00'), ctx)).toMatchObject({ action: 'ask', field: 'date' });
  });
  it('uses today when the receipt has no date', () => {
    expect(decideReceipt(parseReceipt('Shop\nMilk 60.00\nTotal 60.00'), ctx)).toMatchObject({ action: 'save', expense: { date: '2026-12-03' } });
  });
});
