import { View, ScrollView } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { CategoryBadge, ListRow, EmptyState, Chip, Rule } from '../components/parts';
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
      <Text variant="title">Spends</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} selected={f.offset === offset} onPress={() => onOffset?.(f.offset)} />
        ))}
      </ScrollView>
      {loading ? (
        <Text tone="inkMuted">Loading…</Text>
      ) : error ? (
        <EmptyState icon="wifi-off" title="Could not load" body={error} />
      ) : expenses.length === 0 ? (
        <EmptyState title="Nothing here yet" body="Add the first shared expense for this period." actionLabel="Add expense" onAction={onAdd} />
      ) : (
        <View>
          {expenses.map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Rule /> : null}
              <ListRow
                leading={<CategoryBadge category={e.category} />}
                title={e.name}
                subtitle={`${titleCase(e.category)}, ${e.paidBy}, ${e.dateLabel}`}
                trailing={<Amount paise={e.paise} size="row" />}
                onPress={onOpen ? () => onOpen(e.id) : undefined}
              />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
