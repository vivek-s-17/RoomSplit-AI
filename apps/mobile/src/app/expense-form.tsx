import { useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { ExpenseFormView } from '../features/ExpenseFormView';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { useUserId } from '../auth/AuthProvider';
import { ApiError, attachReceipt, useCurrentRoom, useDeleteExpense, useExpense, useMembers, useSaveExpense } from '../data/api';
import { useDraftStore } from '../data/draft';
import { parseRupeesToPaise } from '@roomsplit/expense-core';
import { toISODate } from '../lib/dates';
import { closeAll, closeScreen } from '../lib/nav';
import type { ExpenseForm } from '../lib/schemas';

function confirmDelete(onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm('Delete this expense? Roommates will no longer see it.')) onYes();
    return;
  }
  Alert.alert('Delete this expense?', 'Roommates will no longer see it.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onYes },
  ]);
}

function tell(title: string, body: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n${body}`);
  else Alert.alert(title, body);
}

export default function ExpenseFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useUserId();
  const { room } = useCurrentRoom();
  const members = useMembers(room?.id);
  const existing = useExpense(id);
  const save = useSaveExpense();
  const del = useDeleteExpense();
  const draft = useDraftStore((s) => (id ? null : s.draft));
  const setDraft = useDraftStore((s) => s.setDraft);
  const key = useRef(randomUUID()); // one key per opened form: retries and double taps cannot duplicate

  if (!room) {
    return (
      <Screen>
        <Text variant="title">No room selected</Text>
        <Text tone="inkMuted">Create or join a room before adding expenses.</Text>
        <Button label="Close" onPress={closeScreen} />
      </Screen>
    );
  }
  if (members.isLoading || (id && existing.isLoading)) return <Screen><Text tone="inkMuted">Loading…</Text></Screen>;
  if (members.error || existing.error) return <Screen><Text tone="negative">Could not load. Close and try again.</Text></Screen>;

  const list = members.data ?? [];
  const e = existing.data;
  const canEdit = !e || e.created_by === me || room.role === 'admin';
  const base = { merchant: '', paidBy: me, participants: list.map((m) => m.userId), notes: '' };
  const initial: ExpenseForm = e
    ? {
        name: e.name,
        amount: (e.amount_paise / 100).toFixed(2),
        category: e.category,
        merchant: e.merchant ?? '',
        date: e.expense_date,
        paidBy: e.paid_by,
        participants: e.participants.map((p) => p.user_id),
        notes: e.notes ?? '',
      }
    : draft
      ? { ...base, name: draft.name, amount: draft.amountPaise ? (draft.amountPaise / 100).toFixed(2) : '', category: draft.category, merchant: draft.merchant ?? '', date: draft.date }
      : { ...base, name: '', amount: '', category: 'groceries', date: toISODate(new Date()) };

  const errMsg = (x: unknown) => (x instanceof ApiError ? x.userMessage : 'Something went wrong. Try again.');
  const notices = draft
    ? [draft.source === 'voice' ? 'Filled from your voice. Check every field before saving.' : 'Filled from the receipt. Check every field before saving.', ...draft.warnings]
    : undefined;

  return (
    <ExpenseFormView
      title={e ? 'Expense' : 'New expense'}
      notices={notices}
      members={list}
      initial={initial}
      readOnly={!canEdit}
      loading={save.isPending}
      error={save.error ? errMsg(save.error) : del.error ? errMsg(del.error) : undefined}
      submitLabel={e ? 'Save changes' : 'Add expense'}
      onSubmit={(v) =>
        save.mutate(
          {
            roomId: room.id,
            idempotencyKey: key.current,
            expenseId: e?.id,
            name: v.name,
            amountPaise: parseRupeesToPaise(v.amount)!, // validated by the form schema
            category: v.category,
            merchant: v.merchant,
            date: v.date,
            paidBy: v.paidBy,
            notes: v.notes,
            participants: v.participants,
            source: draft?.source,
          },
          {
            onSuccess: async (expenseId) => {
              // The expense is already saved. A failed receipt upload must not lose it.
              if (draft && expenseId) {
                try {
                  await attachReceipt(room.id, expenseId, me, draft);
                } catch {
                  tell('Expense saved', 'The receipt photo or items could not be uploaded. You can add them later.');
                }
              }
              setDraft(null);
              closeAll();
            },
          },
        )
      }
      onDelete={e ? () => confirmDelete(() => del.mutate(e.id, { onSuccess: closeAll })) : undefined}
    />
  );
}
