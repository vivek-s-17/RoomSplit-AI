import { View, ScrollView } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Card, CategoryBadge, ListRow, EmptyState, Chip } from '../components/parts';
import { Pop } from '../components/motion';
import { space } from '../theme/tokens';
import { titleCase } from '../lib/categoryStyle';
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
      <Text variant="title">Spends 🧾</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} selected={f.offset === offset} onPress={() => onOffset?.(f.offset)} />
        ))}
      </ScrollView>
      {loading ? (
        <Text tone="inkMuted">Loading…</Text>
      ) : error ? (
        <EmptyState emoji="📡" title="Could not load" body={error} />
      ) : expenses.length === 0 ? (
        <EmptyState emoji="🌱" title="Nothing here yet" body="Add the first shared expense for this period." actionLabel="Add expense" onAction={onAdd} />
      ) : (
        <View style={{ gap: space.sm }}>
          {expenses.map((e, i) => (
            <Pop key={e.id} index={i}>
              <Card style={{ paddingVertical: space.xs }}>
                <ListRow
                  leading={<CategoryBadge category={e.category} />}
                  title={e.name}
                  subtitle={`${titleCase(e.category)} · ${e.paidBy} · ${e.dateLabel}`}
                  trailing={<Amount paise={e.paise} size="row" />}
                  onPress={onOpen ? () => onOpen(e.id) : undefined}
                />
              </Card>
            </Pop>
          ))}
        </View>
      )}
    </Screen>
  );
}
