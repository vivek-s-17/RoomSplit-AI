// Display summaries over already-fetched rows. Integer paise only.
// This is a running view for the home screen, not the settlement (which is computed server-side in Phase 7).
export interface SummaryExpense {
  amount_paise: number;
  category: string;
  paid_by: string;
  participants: { user_id: string; share_paise: number }[];
}

export function summarizeMonth(expenses: SummaryExpense[], me: string) {
  let total = 0;
  let paid = 0;
  let share = 0;
  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    total += e.amount_paise;
    if (e.paid_by === me) paid += e.amount_paise;
    for (const p of e.participants) if (p.user_id === me) share += p.share_paise;
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount_paise);
  }
  const categories = [...byCategory.entries()]
    .map(([category, paise]) => ({ category, paise }))
    .sort((a, b) => b.paise - a.paise || a.category.localeCompare(b.category));
  return { total, paid, share, net: paid - share, categories };
}
