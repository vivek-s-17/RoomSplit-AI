import { toISODate } from '@roomsplit/expense-core';
export { toISODate };
const pad = (n: number) => String(n).padStart(2, '0');

/** First and last day (YYYY-MM-DD) of the month `offset` months from now (0 = this month, -1 = last). */
export function monthRange(offset = 0): { from: string; to: string; label: string } {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  return {
    from: toISODate(first),
    to: toISODate(last),
    label: first.toLocaleString('en-IN', { month: 'long' }),
  };
}

export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleString('en-IN', { day: 'numeric', month: 'short' });
}
