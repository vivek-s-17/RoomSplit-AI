import { describe, expect, it } from 'vitest';
import { formatPaise, parseRupeesToPaise, splitPaise } from './money.ts';

describe('parseRupeesToPaise', () => {
  it.each([
    ['2500', 250000],
    ['2,500.5', 250050],
    ['₹99.99', 9999],
    ['0.01', 1],
    ['10000000', 1000000000],
  ])('parses %s', (input, paise) => expect(parseRupeesToPaise(input)).toBe(paise));

  it.each(['', '0', '0.00', '-5', '1.234', 'abc', '1e5', '100000000.01', '12.'])('rejects %j', (input) =>
    expect(parseRupeesToPaise(input)).toBeNull(),
  );

  it('has no float drift', () => expect(parseRupeesToPaise('0.29')).toBe(29)); // 0.29*100 = 28.999… in floats
});

describe('formatPaise', () => {
  it.each([
    [0, '₹0.00'],
    [5, '₹0.05'],
    [150000, '₹1,500.00'],
    [123456789, '₹12,34,567.89'],
    [-4250, '−₹42.50'],
  ])('formats %i', (p, out) => expect(formatPaise(p)).toBe(out));

  it('rejects non-integers', () => expect(() => splitPaise(1.5)).toThrow());
});
