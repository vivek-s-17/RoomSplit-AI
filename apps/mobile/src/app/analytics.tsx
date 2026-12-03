import { useMemo, useState } from 'react';
import { AnalyticsView } from '../features/AnalyticsView';
import { ApiError, useAnalytics, useBudgetMutations, useCurrentRoom, useExpenses, useLeaderboard, useMembers, useSettlement } from '../data/api';
import { monthEnd, monthName, monthStart, shiftMonth } from '../lib/months';
import type { ReportData } from '../lib/report';
import { shareWhatsApp, sharePdf, shareXlsx } from '../lib/shareReport';

export default function Analytics() {
  const { room } = useCurrentRoom();
  const thisMonth = useMemo(() => monthStart(new Date()), []);
  const [month, setMonth] = useState(thisMonth);
  const [exportError, setExportError] = useState<string>();
  const q = useAnalytics(room?.id, month);
  const leaders = useLeaderboard(room?.id, month);
  const expenses = useExpenses(room?.id, { from: month, to: monthEnd(month) });
  const members = useMembers(room?.id);
  const settlement = useSettlement(room?.id, month);
  const ops = useBudgetMutations(room?.id ?? '', month);
  const err = ops.set.error ?? ops.clear.error;

  // Everything in the report comes from server numbers already on screen; this only arranges them.
  const report = (): ReportData | null => {
    if (!room || !q.data || !expenses.data) return null;
    const names = new Map((members.data ?? []).map((m) => [m.userId, m.name]));
    const nameOf = (id: string) => names.get(id) ?? q.data!.people.find((p) => p.user_id === id)?.name ?? 'Former member';
    return {
      roomName: room.name,
      monthLabel: monthName(month, true),
      totalPaise: q.data.total_paise,
      categories: q.data.categories.map((c) => ({ category: c.category, paise: c.paise })),
      people: q.data.people.map((p) => ({ name: p.name, paidPaise: p.paid_paise, sharePaise: p.share_paise })),
      expenses: [...expenses.data].sort((a, b) => a.expense_date.localeCompare(b.expense_date)).map((e) => ({ date: e.expense_date, name: e.name, category: e.category, paidBy: nameOf(e.paid_by), paise: e.amount_paise })),
      transfers: (settlement.data?.transfers ?? []).map((t) => ({ from: t.from, to: t.to, paise: t.paise, status: t.status })),
    };
  };
  const run = (fn: (r: ReportData) => Promise<void>) => async () => {
    setExportError(undefined);
    const r = report();
    if (!r) return setExportError('The month is still loading. Try again in a moment.');
    try {
      await fn(r);
    } catch {
      setExportError('Could not create or share the file.');
    }
  };

  return (
    <AnalyticsView
      data={q.data}
      loading={q.isLoading}
      error={q.error ? 'Check your connection and try again.' : undefined}
      month={month}
      isCurrentMonth={month >= thisMonth}
      isAdmin={room?.role === 'admin'}
      busy={ops.set.isPending || ops.clear.isPending}
      budgetError={err ? (err instanceof ApiError ? err.userMessage : 'Something went wrong. Try again.') : undefined}
      leaders={leaders.data ?? []}
      exportError={exportError}
      onPdf={run(sharePdf)}
      onExcel={run(shareXlsx)}
      onWhatsApp={run(shareWhatsApp)}
      onPrev={() => setMonth((m) => shiftMonth(m, -1))}
      onNext={() => setMonth((m) => (m >= thisMonth ? m : shiftMonth(m, 1)))}
      onSetBudget={(category, amountPaise) => ops.set.mutate({ category, amountPaise })}
      onClearBudget={(category) => ops.clear.mutate(category)}
    />
  );
}
