import { describe, expect, it } from 'vitest';
import { extractAmount, parseVoice } from './parseVoice.ts';
import { categorize } from './categorize.ts';

const today = new Date(2026, 11, 3); // 3 Dec 2026

describe('parseVoice: the brief example', () => {
  it('extracts name, amount, category, merchant', () => {
    expect(parseVoice('Bought groceries from D-Mart for 2500 rupees.', today)).toMatchObject({
      name: 'Groceries', amountPaise: 250000, category: 'groceries', merchant: 'D-Mart', date: '2026-12-03',
    });
  });
});

describe('extractAmount: Indian expressions', () => {
  it.each([
    ['2500 rupees', 250000],
    ['rs 2500', 250000],
    ['Rs. 2,500', 250000],
    ['₹2,500.50', 250050],
    ['inr 99', 9900],
    ['2.5k rupees', 250000],
    ['2 thousand rupees', 200000],
    ['1.5 lakh rupees', 15000000],
    ['two hundred and fifty rupees 250', 25000],
    ['paid 450 bucks', 45000],
    ['1,00,000 rupees', 10000000],
  ])('%s', (text, paise) => expect(extractAmount(text).paise).toBe(paise));

  it('accepts one bare number with a warning', () => {
    const r = extractAmount('bought milk 60');
    expect(r.paise).toBe(6000);
    expect(r.warning).toBeDefined();
  });
  it('refuses ambiguous numbers', () => expect(extractAmount('bought 3 items 450').paise).toBeNull());
  it('reports a missing amount', () => expect(extractAmount('bought groceries').paise).toBeNull());
  it('rejects amounts over the cap', () => expect(extractAmount('500 crore rupees').paise).toBeNull());
  it('has no float drift', () => expect(extractAmount('rs 0.29').paise).toBe(29));
});

describe('parseVoice: sentence structures', () => {
  it('handles lowercase speech output', () => {
    expect(parseVoice('paid electricity bill 1840 rupees', today)).toMatchObject({ category: 'electricity', amountPaise: 184000 });
  });
  it('reads the merchant after "at"', () => {
    expect(parseVoice('spent 300 rupees at pvr on movie tickets', today)).toMatchObject({ merchant: 'Pvr', category: 'entertainment', amountPaise: 30000 });
  });
  it('keeps date words out of the name', () => expect(parseVoice('got some stuff yesterday for 450 rupees', today).name).toBe('Stuff'));
  it('resolves yesterday', () => expect(parseVoice('bought milk for 60 rupees yesterday', today).date).toBe('2026-12-02'));
  it('flags missing amount and unknown category', () => {
    const r = parseVoice('bought something from the corner shop', today);
    expect(r.amountPaise).toBeNull();
    expect(r.category).toBe('others');
    expect(r.warnings.length).toBeGreaterThanOrEqual(2);
  });
  it('handles empty input', () => expect(parseVoice('   ', today).warnings).toContain('Nothing was heard.'));
});

describe('categorize', () => {
  it.each([
    ['monthly rent', 'rent'],
    ['LPG cylinder refill', 'gas'],
    ['airtel broadband', 'internet'],
    ['maid salary', 'cleaning'],
    ['BigBasket order', 'groceries'],
    ['random thing', 'others'],
  ])('%s -> %s', (text, cat) => expect(categorize(text)).toBe(cat));
});
