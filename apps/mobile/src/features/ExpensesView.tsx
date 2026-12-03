import { View, ScrollView } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { ListRow, EmptyState, Chip } from '../components/parts';
import { space } from '../theme/tokens';
import type { ExpenseItem } from './types';

const FILTERS = [
  { label: 'This month', offset: 0 },
  { label: 'Last month', offset: -1 },
] as const;

interface Props {
  expenses: ExpenseItem[];
  offset?: number;
  loading?: boolean;
  error?: string;
  onOffset?: (offset: number) => void;
  onOpen?: (id: string) => void;
  onAdd?: () => void;
}

export function ExpensesView({ expenses, offset = 0, loading, error, onOffset, onOpen, onAdd }: Props) {
  return (
    <Screen tabbed>
      <Text variant="title">Expenses</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} selected={f.offset === offset} onPress={() => onOffset?.(f.offset)} />
        ))}
      </ScrollView>
      {loading ? (
        <Text tone="inkMuted">Loading…</Text>
      ) : error ? (
        <EmptyState title="Could not load" body={error} />
      ) : expenses.length === 0 ? (
        <EmptyState title="Nothing recorded" body="Add the first shared expense for this period." actionLabel="Add expense" onAction={onAdd} />
      ) : (
        <View>
          {expenses.map((e) => (
            <ListRow
              key={e.id}
              title={e.name}
              subtitle={`${e.category} · ${e.paidBy} · ${e.dateLabel}`}
              trailing={<Amount paise={e.paise} size="row" />}
              onPress={onOpen ? () => onOpen(e.id) : undefined}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
