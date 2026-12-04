import { useMemo } from 'react';
import { router } from 'expo-router';
import { HomeView } from '../../features/HomeView';
import { useUserId } from '../../auth/AuthProvider';
import { useCurrentRoom, useExpenses, useMembers, useUnreadCount } from '../../data/api';
import { dayLabel, monthRange } from '../../lib/dates';
import { summarizeMonth } from '../../lib/summary';
import type { HomeData } from '../../features/types';

export default function Home() {
  const me = useUserId();
  const { room, isLoading: roomsLoading, error: roomsError } = useCurrentRoom();
  const range = useMemo(() => monthRange(0), []);
  const members = useMembers(room?.id);
  const unread = useUnreadCount();
  const expenses = useExpenses(room?.id, range);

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
  }, [room, expenses.data, members.data, me, range]);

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
      onVoice={() => router.push('/quick-capture?mode=voice')}
      onScan={() => router.push('/quick-capture?mode=receipt')}
      unread={unread.data}
    />
  );
}
