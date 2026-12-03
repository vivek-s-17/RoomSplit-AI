// Friendly titles from leaderboard facts. Ties share a title. Nothing is awarded for zero.
import type { LeaderRow } from '../data/api';

export interface Title {
  id: 'top-payer' | 'most-expenses' | 'paid-back';
  label: string;
  names: string[];
}

function top(rows: LeaderRow[], value: (r: LeaderRow) => number | null): string[] {
  const vals = rows.map((r) => ({ name: r.name, v: value(r) ?? 0 }));
  const max = Math.max(0, ...vals.map((x) => x.v));
  return max > 0 ? vals.filter((x) => x.v === max).map((x) => x.name) : [];
}

export function leaderboardTitles(rows: LeaderRow[]): Title[] {
  const out: Title[] = [
    { id: 'top-payer', label: 'Paid the most', names: top(rows, (r) => r.paid_paise) },
    { id: 'most-expenses', label: 'Added the most expenses', names: top(rows, (r) => r.expense_count) },
    { id: 'paid-back', label: 'Paid back in full', names: rows.filter((r) => r.paid_back_ratio_pct === 100).map((r) => r.name) },
  ];
  return out.filter((t) => t.names.length > 0);
}
