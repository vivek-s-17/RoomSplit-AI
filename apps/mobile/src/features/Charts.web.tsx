// Web preview fallback. Victory Native XL draws with Skia, which needs a CanvasKit wasm setup on web.
// The Android app uses Charts.tsx. This file only keeps the web preview usable, with plain bars.
import { View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from '../components/Text';
import { Meter } from '../components/parts';
import { formatPaise } from '@roomsplit/expense-core';
import { space } from '../theme/tokens';

export function TrendChart({ points }: { points: { label: string; paise: number }[] }) {
  const { colors } = useTheme();
  const top = Math.max(1, ...points.map((p) => p.paise));
  return (
    <View accessible accessibilityLabel={`Spend over ${points.length} months`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 160, gap: space.sm }}>
      {points.map((p, i) => (
        <View key={p.label + i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 4 }}>
          <View style={{ width: '100%', height: `${(p.paise / top) * 80}%`, minHeight: 2, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: i === points.length - 1 ? colors.primary : colors.surfaceAlt }} />
          <Text variant="caption" tone="inkMuted">{p.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function CategoryDonut({ slices }: { slices: { label: string; paise: number; color: string }[] }) {
  const top = Math.max(1, ...slices.map((s) => s.paise));
  return (
    <View accessible accessibilityLabel="Spend by category" style={{ gap: space.sm }}>
      {slices.map((s) => (
        <View key={s.label} style={{ gap: 2 }}>
          <Text variant="caption" tone="inkMuted">{s.label} {formatPaise(s.paise)}</Text>
          <Meter ratio={s.paise / top} />
        </View>
      ))}
    </View>
  );
}
