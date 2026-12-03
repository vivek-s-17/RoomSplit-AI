import { describe, expect, it } from 'vitest';
import { leaderboardTitles } from './leaderboard';

const row = (name: string, paid: number, n: number, pct: number | null) => ({ user_id: name, name, paid_paise: paid, expense_count: n, share_paise: 0, paid_back_ratio_pct: pct });

describe('leaderboardTitles', () => {
  it('awards the top payer, most expenses and full payback', () => {
    const t = leaderboardTitles([row('A', 300000, 1, null), row('B', 150000, 4, null), row('C', 0, 0, 100)]);
    expect(t.find((x) => x.id === 'top-payer')!.names).toEqual(['A']);
    expect(t.find((x) => x.id === 'most-expenses')!.names).toEqual(['B']);
    expect(t.find((x) => x.id === 'paid-back')!.names).toEqual(['C']);
  });
  it('ties share a title', () => {
    expect(leaderboardTitles([row('A', 100, 1, null), row('B', 100, 1, null)])[0].names).toEqual(['A', 'B']);
  });
  it('awards nothing for zero or an empty board', () => {
    expect(leaderboardTitles([])).toEqual([]);
    expect(leaderboardTitles([row('A', 0, 0, 50)])).toEqual([]);
  });
});
