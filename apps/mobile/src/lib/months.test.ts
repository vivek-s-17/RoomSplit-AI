import { describe, expect, it } from 'vitest';
import { monthEnd, monthName, monthStart, shiftMonth } from './months';

describe('months', () => {
  it('shifts across year ends', () => {
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01');
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
    expect(shiftMonth('2026-03-01', -5)).toBe('2025-10-01');
  });
  it('month start from any day', () => expect(monthStart(new Date(2026, 11, 31))).toBe('2026-12-01'));
  it('names', () => {
    expect(monthName('2026-12-01')).toBe('Dec');
    expect(monthName('2026-12-01', true)).toContain('2026');
  });
});

describe('monthEnd', () => {
  it('handles leap years and 30 or 31 days', () => {
    expect(monthEnd('2028-02-01')).toBe('2028-02-29');
    expect(monthEnd('2026-02-01')).toBe('2026-02-28');
    expect(monthEnd('2026-11-01')).toBe('2026-11-30');
    expect(monthEnd('2026-12-01')).toBe('2026-12-31');
  });
});
