import { describe, expect, it } from 'vitest';
import { budgetStatus, buildInsights, type AnalyticsData } from './insights.ts';

const base: AnalyticsData = {
  month: '2026-12-01', total_paise: 120000, count: 3, prev_total_paise: 100000, trend: [],
  categories: [{ category: 'electricity', paise: 90000, count: 1 }, { category: 'groceries', paise: 30000, count: 2 }],
  people: [], biggest: { id: 'x', name: 'Power', amount_paise: 90000, category: 'electricity', date: '2026-12-02' },
  budgets: [], suggestions: [], suggestion_total_paise: 0,
};

describe('budgetStatus', () => {
  it('ok below 80 %, warn from 80 %, over only past 100 %', () => {
    expect(budgetStatus(79999, 100000).level).toBe('ok');
    expect(budgetStatus(80000, 100000).level).toBe('warn');
    expect(budgetStatus(100000, 100000).level).toBe('warn');
    expect(budgetStatus(100001, 100000).level).toBe('over');
  });
  it('zero limit never divides', () => expect(budgetStatus(5, 0).ratio).toBe(0));
});

describe('buildInsights', () => {
  it('empty month', () => expect(buildInsights({ ...base, count: 0, total_paise: 0 })[0].id).toBe('empty'));
  it('compares with last month and flags a 20 % rise', () => {
    const i = buildInsights(base).find((x) => x.id === 'vs-prev')!;
    expect(i.tone).toBe('warn');
    expect(i.text).toContain('20%');
    expect(i.text).toContain('higher');
  });
  it('skips the comparison with no previous month', () => {
    expect(buildInsights({ ...base, prev_total_paise: 0 }).some((x) => x.id === 'vs-prev')).toBe(false);
  });
  it('names the top category with its share', () => {
    expect(buildInsights(base).find((x) => x.id === 'top-category')!.text).toContain('75%');
  });
  it('warns on budgets that are near or over, not on healthy ones', () => {
    const ins = buildInsights({ ...base, budgets: [
      { id: '1', category: 'groceries', amount_paise: 100000, spent_paise: 30000 },
      { id: '2', category: 'electricity', amount_paise: 80000, spent_paise: 90000 },
      { id: '3', category: null, amount_paise: 140000, spent_paise: 120000 },
    ] });
    expect(ins.find((x) => x.id === 'budget-groceries')).toBeUndefined();
    expect(ins.find((x) => x.id === 'budget-electricity')!.text).toContain('over budget');
    expect(ins.find((x) => x.id === 'budget-room')!.text).toContain('86%');
  });
});
