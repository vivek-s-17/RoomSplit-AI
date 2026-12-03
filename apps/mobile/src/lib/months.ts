// Month helpers for analytics. A month is its first day, YYYY-MM-01.
const pad = (n: number) => String(n).padStart(2, '0');

export function monthStart(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return monthStart(new Date(y, m - 1 + by, 1));
}

export function monthName(month: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', withYear ? { month: 'long', year: 'numeric' } : { month: 'short' });
}

/** Last day of the month, YYYY-MM-DD. */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
}
