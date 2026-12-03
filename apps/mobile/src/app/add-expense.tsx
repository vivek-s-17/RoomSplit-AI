import { useEffect } from 'react';
import { router } from 'expo-router';
import { AddExpenseView } from '../features/AddExpenseView';
import { useDraftStore } from '../data/draft';

export default function AddExpense() {
  const setDraft = useDraftStore((s) => s.setDraft);
  useEffect(() => setDraft(null), [setDraft]); // a fresh add never starts from an old draft
  return (
    <AddExpenseView
      onPick={(method) => {
        const routes = {
          manual: '/expense-form',
          voice: '/quick-capture?mode=voice',
          receipt: '/quick-capture?mode=receipt',
          'voice-review': '/voice-expense',
          'receipt-review': '/scan-receipt',
        } as const;
        router.push(routes[method]);
      }}
    />
  );
}
