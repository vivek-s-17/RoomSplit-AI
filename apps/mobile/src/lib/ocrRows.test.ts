import { describe, expect, it } from 'vitest';
import { linesToRows } from './ocrRows';
import { parseReceipt } from '@roomsplit/expense-core';

const L = (text: string, top: number, left: number, height = 20) => ({ text, frame: { top, left, height } });

describe('linesToRows', () => {
  it('joins a name and its price printed on the same row', () => {
    expect(linesToRows([L('450.00', 102, 300), L('Basmati Rice 5kg', 100, 10)])).toBe('Basmati Rice 5kg   450.00');
  });
  it('keeps separate rows apart', () => {
    expect(linesToRows([L('Milk', 100, 10), L('60.00', 100, 300), L('Dal', 140, 10), L('165.50', 141, 300)])).toBe('Milk   60.00\nDal   165.50');
  });
  it('drops empty lines', () => expect(linesToRows([L('  ', 0, 0), L('Shop', 10, 0)])).toBe('Shop'));

  it('lets the receipt parser read a column-layout receipt', () => {
    const text = linesToRows([
      L('D MART', 10, 120), L('Basmati Rice', 60, 10), L('450.00', 62, 300), L('Amul Milk', 90, 10), L('60.00', 91, 300),
      L('Grand Total', 130, 10), L('510.00', 131, 300), L('02/12/2026', 160, 10),
    ]);
    const r = parseReceipt(text);
    expect(r.totalPaise).toBe(51000);
    expect(r.items.map((i) => i.pricePaise)).toEqual([45000, 6000]);
  });
});
