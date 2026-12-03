// Deterministic month insights over the numbers room_analytics returns. No AI, no summing of money here.
import { formatPaise } from './money.ts';

export interface AnalyticsData {
  month: string;
  total_paise: number;
  count: number;
  prev_total_paise: number;
  trend: { month: string; total_paise: number }[];
  categories: { category: string; paise: number; count: number }[];
  people: { user_id: string; name: string; paid_paise: number; share_paise: number }[];
  biggest: { id: string; name: string; amount_paise: number; category: string; date: string } | null;
  budgets: { id: string; category: string | null; amount_paise: number; spent_paise: number }[];
  suggestions: { category: string; amount_paise: number }[];
  suggestion_total_paise: number;
}

export type BudgetLevel = 'ok' | 'warn' | 'over';

/** warn from 80 % of the limit, over past 100 %. Integer maths, no float drift at the edges. */
export function budgetStatus(spentPaise: number, limitPaise: number): { ratio: number; level: BudgetLevel } {
  const ratio = limitPaise > 0 ? spentPaise / limitPaise : 0;
  const level: BudgetLevel = spentPaise > limitPaise ? 'over' : spentPaise * 5 >= limitPaise * 4 ? 'warn' : 'ok';
  return { ratio, level };
}

export interface Insight {
  id: string;
  tone: 'info' | 'warn';
  text: string;
}

const label = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);

export function buildInsights(a: AnalyticsData): Insight[] {
  const out: Insight[] = [];
  if (a.count === 0) return [{ id: 'empty', tone: 'info', text: 'No expenses this month yet.' }];

  if (a.prev_total_paise > 0) {
    const diff = a.total_paise - a.prev_total_paise;
    const pct = Math.round((Math.abs(diff) * 100) / a.prev_total_paise);
    out.push({
      id: 'vs-prev',
      tone: diff > 0 && pct >= 20 ? 'warn' : 'info',
      text: diff === 0 ? 'Spending is the same as last month.' : `Spending is ${formatPaise(Math.abs(diff))} (${pct}%) ${diff > 0 ? 'higher' : 'lower'} than last month.`,
    });
  }
  const top = a.categories[0];
  if (top) {
    const pct = Math.round((top.paise * 100) / a.total_paise);
    out.push({ id: 'top-category', tone: 'info', text: `${label(top.category)} is the biggest category: ${formatPaise(top.paise)}, ${pct}% of the month.` });
  }
  if (a.biggest && a.count > 1) {
    out.push({ id: 'biggest', tone: 'info', text: `Largest expense: ${a.biggest.name}, ${formatPaise(a.biggest.amount_paise)}.` });
  }
  for (const b of a.budgets) {
    const s = budgetStatus(b.spent_paise, b.amount_paise);
    if (s.level === 'ok') continue;
    const what = b.category ? label(b.category) : 'The room budget';
    out.push({
      id: `budget-${b.category ?? 'room'}`,
      tone: 'warn',
      text: s.level === 'over'
        ? `${what} is over budget by ${formatPaise(b.spent_paise - b.amount_paise)}.`
        : `${what} has used ${Math.round(s.ratio * 100)}% of its budget.`,
    });
  }
  return out;
}
