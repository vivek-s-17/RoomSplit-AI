// Small presentational parts: SectionHeader, ListRow, EmptyState, Chip, Avatar, Meter, Rule.
import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { Text } from './Text';
import { Button } from './Button';

export function Rule() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Text variant="overline" tone="inkMuted" accessibilityRole="header">{title}</Text>
      {action}
    </View>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  leading?: ReactNode;
  onPress?: () => void;
}

export function ListRow({ title, subtitle, trailing, leading, onPress }: RowProps) {
  const { colors } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm }}>
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="bodyMedium" numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="caption" tone="inkMuted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function EmptyState({ title, body, actionLabel, onAction }: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.xl, gap: space.sm }}>
      <Text variant="title">{title}</Text>
      <Text tone="inkMuted">{body}</Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: space.md, alignSelf: 'flex-start' }}>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        paddingHorizontal: space.lg,
        minHeight: 36,
        justifyContent: 'center',
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? colors.ink : colors.line,
        backgroundColor: selected ? colors.ink : 'transparent',
      }}
    >
      <Text variant="caption" style={{ color: selected ? colors.bg : colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text variant="caption" style={{ fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

/** Horizontal share bar. `ratio` in 0..1. */
export function Meter({ ratio, tone = 'primary' }: { ratio: number; tone?: 'primary' | 'warning' | 'negative' }) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ height: 6, width: `${pct}%`, backgroundColor: colors[tone] }} />
    </View>
  );
}
