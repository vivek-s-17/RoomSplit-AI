import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Pop, Pressy } from '../components/motion';
import { useTheme } from '../theme/ThemeProvider';
import { space } from '../theme/tokens';

export type AddMethod = 'manual' | 'voice' | 'receipt' | 'voice-review' | 'receipt-review';

interface Props {
  onPick?: (method: AddMethod) => void;
}

function Tile({ emoji, title, hint, tint, onPress }: { emoji: string; title: string; hint: string; tint: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, backgroundColor: colors.surface, borderRadius: 26, padding: space.lg, shadowColor: '#3B2BA8', shadowOpacity: 0.09, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 }}
    >
      <View style={{ width: 68, height: 68, borderRadius: 22, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 34, lineHeight: 42 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="title" style={{ fontSize: 20, lineHeight: 26 }}>{title}</Text>
        <Text variant="caption" tone="inkMuted">{hint}</Text>
      </View>
    </Pressy>
  );
}

export function AddExpenseView({ onPick }: Props) {
  const { colors } = useTheme();
  return (
    <Screen>
      <Pop style={{ gap: space.xs }}>
        <Text variant="title">Add an expense 💸</Text>
        <Text tone="inkMuted">Pick the quickest way.</Text>
      </Pop>
      <View style={{ gap: space.md }}>
        <Pop index={1}><Tile emoji="🎙️" title="Say it" hint="“Bob bought groceries for 200”. Saved right away, undo for 10 s." tint="#D9D2FF" onPress={() => onPick?.('voice')} /></Pop>
        <Pop index={2}><Tile emoji="🧾" title="Scan a receipt" hint="Read on your phone. Saved if the total is clear." tint="#FFE8B8" onPress={() => onPick?.('receipt')} /></Pop>
        <Pop index={3}><Tile emoji="✍️" title="Type it" hint="Name, amount, category, who paid." tint="#CFF5E6" onPress={() => onPick?.('manual')} /></Pop>
      </View>
      <Pop index={4} style={{ gap: space.sm }}>
        <Text variant="caption" tone="inkMuted">Want to check before it saves?</Text>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Pressy accessibilityRole="button" onPress={() => onPick?.('voice-review')} style={{ flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: 18, padding: space.md, alignItems: 'center' }}>
            <Text variant="bodyMedium">🎙️ Say, then review</Text>
          </Pressy>
          <Pressy accessibilityRole="button" onPress={() => onPick?.('receipt-review')} style={{ flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: 18, padding: space.md, alignItems: 'center' }}>
            <Text variant="bodyMedium">🧾 Scan, then review</Text>
          </Pressy>
        </View>
      </Pop>
    </Screen>
  );
}
