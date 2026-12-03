import { describe, expect, it } from 'vitest';
import { extractDate, parseReceipt } from './parseReceipt.ts';

const DMART = `
D MART
Avenue Supermarts Ltd
GSTIN: 29AABCA1234F1Z5
Tax Invoice
Date: 02/12/2026 18:42
Bill No: 10234
Basmati Rice 5kg   1 x 450.00   450.00
Amul Milk 1L   2 x 30.00   60.00
Toor Dal 1kg   165.50
Sub Total   675.50
CGST 2.5%   8.45
SGST 2.5%   8.45
Discount   10.00
Grand Total   682.40
Paid by UPI   682.40
Thank you, visit again
`;

describe('parseReceipt', () => {
  const r = parseReceipt(DMART);

  it('reads store, date, total', () => {
    expect(r.store).toBe('D Mart');
    expect(r.date).toBe('2026-12-02');
    expect(r.totalPaise).toBe(68240);
  });
  it('reads tax and discount', () => {
    expect(r.taxPaise).toBe(1690);
    expect(r.discountPaise).toBe(1000);
  });
  it('reads items with quantity and price', () => {
    expect(r.items).toEqual([
      { name: 'Basmati Rice 5kg', quantity: 1, pricePaise: 45000 },
      { name: 'Amul Milk 1L', quantity: 2, pricePaise: 6000 },
      { name: 'Toor Dal 1kg', quantity: 1, pricePaise: 16550 },
    ]);
  });
  it('categorizes from store and items', () => expect(r.category).toBe('groceries'));
  it('has no warnings when items, tax, discount add up', () => {
    // 450 + 60 + 165.50 + 16.90 - 10 = 682.40
    expect(r.warnings).toEqual([]);
  });
});

describe('parseReceipt: edge cases', () => {
  it('warns when items do not add to the total', () => {
    const r = parseReceipt('Shop\nMilk 60.00\nTotal 500.00');
    expect(r.warnings.some((w) => w.includes('do not add up'))).toBe(true);
  });
  it('falls back to the largest amount, with a warning', () => {
    const r = parseReceipt('Corner Store\nPen 10.00\nNotebook 120.00');
    expect(r.totalPaise).toBe(12000);
    expect(r.warnings.some((w) => w.includes('largest'))).toBe(true);
  });
  it('does not treat Sub Total as the total', () => {
    expect(parseReceipt('Shop\nSub Total 100.00\nTotal 118.00').totalPaise).toBe(11800);
  });
  it('prefers Grand Total over a plain Total line', () => {
    expect(parseReceipt('Shop\nTotal 100.00\nGrand Total 105.00').totalPaise).toBe(10500);
  });
  it('ignores GSTIN digits and phone numbers', () => {
    const r = parseReceipt('Shop\nGSTIN 29AABCA1234F1Z5\nPh 9876543210\nTotal 50.00');
    expect(r.totalPaise).toBe(5000);
  });
  it('does not mistake a printed year for the total', () => {
    expect(parseReceipt('Corner Store\nDate: 02/12/2026\nPen 10.00\nNotebook 120.00').totalPaise).toBe(12000);
  });
  it('uses a printed Total GST line instead of adding CGST and SGST again', () => {
    expect(parseReceipt('Shop\nPen 10.00\nTotal Tax 1.80\nCGST 0.90\nSGST 0.90\nTotal 11.80').taxPaise).toBe(180);
  });
  it('returns nulls and warnings for empty OCR', () => {
    const r = parseReceipt('');
    expect(r.totalPaise).toBeNull();
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

describe('extractDate', () => {
  it.each([
    ['02/12/2026', '2026-12-02'],
    ['2-12-26', '2026-12-02'],
    ['2026-12-02', '2026-12-02'],
    ['02 Dec 2026', '2026-12-02'],
    ['2-Dec-26', '2026-12-02'],
  ])('%s', (t, iso) => expect(extractDate(t)).toBe(iso));
  it('rejects impossible dates', () => expect(extractDate('31/02/2026')).toBeUndefined());
});
