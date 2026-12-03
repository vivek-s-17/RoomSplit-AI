import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { ListRow, Rule } from '../components/parts';
import { space } from '../theme/tokens';

export type AddMethod = 'manual' | 'voice' | 'receipt' | 'voice-review' | 'receipt-review';

interface Props {
  onPick?: (method: AddMethod) => void;
}

export function AddExpenseView({ onPick }: Props) {
  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text variant="overline" tone="inkMuted">New expense</Text>
        <Text variant="title">How do you want to add it?</Text>
      </View>
      <View>
        <ListRow title="Type it in" subtitle="Name, amount, category, who paid" onPress={() => onPick?.('manual')} />
        <Rule />
        <ListRow title="Say it" subtitle="“Bob bought groceries for 200”: saved right away, undo for 10 s" onPress={() => onPick?.('voice')} />
        <Rule />
        <ListRow title="Scan a receipt" subtitle="Read on your phone, saved right away if the total is clear" onPress={() => onPick?.('receipt')} />
      </View>
      <View style={{ gap: space.xs }}>
        <Text variant="overline" tone="inkMuted">Prefer to check first?</Text>
        <ListRow title="Say it, then review" onPress={() => onPick?.('voice-review')} />
        <Rule />
        <ListRow title="Scan, then review" onPress={() => onPick?.('receipt-review')} />
      </View>
      <Text variant="caption" tone="inkMuted">Quick add saves only when everything is clear. Otherwise it asks one short question.</Text>
    </Screen>
  );
}
