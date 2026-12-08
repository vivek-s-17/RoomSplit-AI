import { useEffect, useMemo } from 'react';
import { router } from 'expo-router';
import { HomeView } from '../../features/HomeView';
import { useUserId } from '../../auth/AuthProvider';
import { useCurrentRoom, useExpenses, useMembers, useSettlement, useUnreadCount } from '../../data/api';
import { monthName, monthStart, shiftMonth } from '../../lib/months';
import { dayLabel, monthRange } from '../../lib/dates';
import { summarizeMonth } from '../../lib/summary';
import type { HomeData } from '../../features/types';
import { widget } from '../../lib/widget';

export default function Home() {
  const me = useUserId();
  const { room, isLoading: roomsLoading, error: roomsError } = useCurrentRoom();
  const range = useMemo(() => monthRange(0), []);
  const members = useMembers(room?.id);
  const unread = useUnreadCount();
  const expenses = useExpenses(room?.id, range);
  const lastMonth = useMemo(() => shiftMonth(monthStart(new Date()), -1), []);
  const prev = useSettlement(room?.id, lastMonth);

  useEffect(() => widget.setRoom(room?.id), [room?.id]);

  const data = useMemo<HomeData | null>(() => {
    if (!room || !expenses.data) return null;
    const names = new Map((members.data ?? []).map((m) => [m.userId, m.name]));
    const s = summarizeMonth(expenses.data, me);
    return {
      roomName: room.name,
      monthLabel: range.label,
      totalPaise: s.total,
      myPaidPaise: s.paid,
      mySharePaise: s.share,
      netPaise: s.net,
      transactionCount: expenses.data.length,
      categories: s.categories,
      members: (members.data ?? []).map((m) => ({ id: m.userId, name: m.name })),
      pending: (prev.data?.transfers ?? [])
        .filter((t) => (t.fromId === me || t.toId === me) && t.status !== 'confirmed' && prev.data!.status !== 'draft')
        .map((t) => ({
          id: t.id,
          monthLabel: monthName(lastMonth),
          direction: t.fromId === me ? ('pay' as const) : ('receive' as const),
          counterparty: t.fromId === me ? t.to : t.from,
          paise: t.paise,
          status: t.status === 'payer_marked' ? 'Waiting for confirmation' : t.status === 'rejected' ? 'Rejected' : 'Not paid',
        })),
      recent: expenses.data.slice(0, 5).map((e) => ({
        id: e.id,
        name: e.name,
        merchant: e.merchant ?? undefined,
        category: e.category,
        paise: e.amount_paise,
        dateLabel: dayLabel(e.expense_date),
        paidBy: names.get(e.paid_by) ?? 'Someone',
      })),
    };
  }, [room, expenses.data, members.data, prev.data, lastMonth, me, range]);

  return (
    <HomeView
      data={data}
      loading={roomsLoading || (!!room && expenses.isLoading)}
      error={roomsError || expenses.error ? 'Check your connection and pull to retry.' : undefined}
      onCreateRoom={() => router.push('/create-room')}
      onJoinRoom={() => router.push('/join-room')}
      onSwitchRoom={() => router.push('/rooms')}
      onOpenMembers={() => router.push('/members')}
      onOpenAnalytics={() => router.push('/analytics')}
      onOpenAlerts={() => router.push('/notifications')}
      onAdd={() => router.push('/add-expense')}
      onSettle={() => router.push('/settlements')}
      onVoice={() => router.push('/quick-capture?mode=voice')}
      onScan={() => router.push('/quick-capture?mode=receipt')}
      unread={unread.data}
    />
  );
}
