import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ExpensesView } from '../../features/ExpensesView';
import { useCurrentRoom, useExpenses, useMembers } from '../../data/api';
import { dayLabel, monthRange } from '../../lib/dates';

export default function Expenses() {
  const [offset, setOffset] = useState(0);
  const { room } = useCurrentRoom();
  const range = useMemo(() => monthRange(offset), [offset]);
  const members = useMembers(room?.id);
  const expenses = useExpenses(room?.id, range);
  const names = new Map((members.data ?? []).map((m) => [m.userId, m.name]));

  return (
    <ExpensesView
      offset={offset}
      onOffset={setOffset}
      loading={expenses.isLoading}
      error={expenses.error ? 'Could not load expenses.' : undefined}
      expenses={(expenses.data ?? []).map((e) => ({
        id: e.id,
        name: e.name,
        category: e.category,
        paise: e.amount_paise,
        dateLabel: dayLabel(e.expense_date),
        paidBy: names.get(e.paid_by) ?? 'Someone',
      }))}
      onOpen={(id) => router.push({ pathname: '/expense-form', params: { id } })}
      onAdd={() => router.push('/add-expense')}
    />
  );
}
