// Small presentational parts: Card, SectionHeader, ListRow, EmptyState, Chip, Avatar, CategoryBadge, Meter, Rule.
import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { styleFor } from '../lib/categoryStyle';
import { Text } from './Text';
import { Button } from './Button';
import { Pressy } from './motion';

export function Rule() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

/** Rounded white card with a soft shadow. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          padding: space.lg,
          shadowColor: '#3B2BA8',
          shadowOpacity: scheme === 'dark' ? 0 : 0.08,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: scheme === 'dark' ? 0 : 3,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text variant="heading" accessibilityRole="header">{title}</Text>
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
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.sm }}>
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="bodyMedium" numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="caption" tone="inkMuted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
  return onPress ? (
    <Pressy accessibilityRole="button" onPress={onPress} scale={0.98}>
      {body}
    </Pressy>
  ) : (
    body
  );
}

export function EmptyState({ title, body, actionLabel, onAction, emoji = '🫧' }: { title: string; body: string; actionLabel?: string; onAction?: () => void; emoji?: string }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
      <Text style={{ fontSize: 44, lineHeight: 52 }}>{emoji}</Text>
      <Text variant="title" style={{ textAlign: 'center' }}>{title}</Text>
      <Text tone="inkMuted" style={{ textAlign: 'center' }}>{body}</Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: space.md, alignSelf: 'stretch' }}>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </Card>
  );
}

export function Chip({ label, selected, onPress, emoji }: { label: string; selected?: boolean; onPress?: () => void; emoji?: string }) {
  const { colors } = useTheme();
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: space.lg,
        minHeight: 40,
        justifyContent: 'center',
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.primary : colors.surfaceAlt,
      }}
    >
      {emoji ? <Text style={{ fontSize: 16 }}>{emoji}</Text> : null}
      <Text variant="bodyMedium" style={{ color: selected ? colors.onPrimary : colors.ink, fontSize: 14 }}>{label}</Text>
    </Pressy>
  );
}

const AVATAR_TINTS = ['#FFB4C6', '#B9A8FF', '#9BE7C9', '#FFD58A', '#9ED8FF', '#FFC2A1'];
const tintFor = (name: string) => AVATAR_TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TINTS.length];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tintFor(name), alignItems: 'center', justifyContent: 'center' }}
    >
      <Text variant="heading" style={{ fontSize: size * 0.38, color: '#1B1535' }}>{initials}</Text>
    </View>
  );
}

/** Round colourful emoji badge for an expense category. */
export function CategoryBadge({ category, size = 44 }: { category: string; size?: number }) {
  const s = styleFor(category);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: s.tint, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }}>{s.emoji}</Text>
    </View>
  );
}

/** Horizontal share bar that springs to its width. ratio is 0 to 1. */
export function Meter({ ratio, tone = 'primary' }: { ratio: number; tone?: 'primary' | 'warning' | 'negative' | 'accent' }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const r = Math.max(0, Math.min(1, ratio));
  const anim = useAnimatedStyle(() => ({ width: withSpring(w * r, { damping: 18, stiffness: 120 }) }), [w, r]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 10, borderRadius: 5, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: colors[tone] }, anim]} />
    </View>
  );
}
