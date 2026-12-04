import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Pressy } from '../components/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';

export type AddMethod = 'manual' | 'voice' | 'receipt' | 'voice-review' | 'receipt-review';

interface Props {
  onPick?: (method: AddMethod) => void;
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function AddExpenseView({ onPick }: Props) {
  const { colors } = useTheme();
  const block = (bg: string) => ({ backgroundColor: bg, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.ink, borderBottomWidth: 5, padding: space.lg });

  const Small = ({ icon, title, hint, method }: { icon: IconName; title: string; hint: string; method: AddMethod }) => (
    <Pressy accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`} onPress={() => onPick?.(method)} style={[block(colors.surface), { flex: 1, gap: space.md, minHeight: 150, justifyContent: 'space-between' }]}>
      <MaterialCommunityIcons name={icon} size={32} color={colors.ink} />
      <View style={{ gap: 2 }}>
        <Text variant="heading">{title}</Text>
        <Text variant="caption" tone="inkMuted">{hint}</Text>
      </View>
    </Pressy>
  );

  return (
    <Screen>
      <Text variant="title">Add an expense</Text>

      <Pressy accessibilityRole="button" accessibilityLabel="Say it. Speak the expense and it is saved right away." onPress={() => onPick?.('voice')} style={[block(colors.accent), { gap: space.lg }]}>
        <MaterialCommunityIcons name="microphone" size={44} color={colors.onAccent} />
        <View style={{ gap: 4 }}>
          <Text variant="title" style={{ color: colors.onAccent }}>Say it</Text>
          <Text style={{ color: colors.onAccent }}>“Bob bought groceries for 200.” It saves right away and you can undo for 10 seconds.</Text>
        </View>
      </Pressy>

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Small icon="receipt-text-outline" title="Scan a receipt" hint="Saved if the total is clear" method="receipt" />
        <Small icon="pencil-outline" title="Type it in" hint="Name, amount, who paid" method="manual" />
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="caption" tone="inkMuted">Want to check before it saves?</Text>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <Pressy accessibilityRole="button" onPress={() => onPick?.('voice-review')}>
            <Text variant="bodyMedium" tone="primary" style={{ textDecorationLine: 'underline' }}>Say it, then review</Text>
          </Pressy>
          <Pressy accessibilityRole="button" onPress={() => onPick?.('receipt-review')}>
            <Text variant="bodyMedium" tone="primary" style={{ textDecorationLine: 'underline' }}>Scan, then review</Text>
          </Pressy>
        </View>
      </View>
    </Screen>
  );
}
