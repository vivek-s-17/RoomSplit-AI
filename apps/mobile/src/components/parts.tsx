// Small presentational parts: Card, SectionHeader, ListRow, EmptyState, Chip, Avatar, CategoryBadge, Meter, Rule.
import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { styleFor } from '../lib/categoryStyle';
import { Text } from './Text';
import { Button } from './Button';
import { Pressy } from './motion';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Rule() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

/** Flat white panel with a thin outline: no shadow. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1.5, borderColor: colors.line }, style]}>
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
    <Pressy accessibilityRole="button" onPress={onPress} scale={0.99}>
      {body}
    </Pressy>
  ) : (
    body
  );
}

export function EmptyState({ title, body, actionLabel, onAction, icon = 'sprout-outline' }: { title: string; body: string; actionLabel?: string; onAction?: () => void; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.sm, paddingVertical: space.xl }}>
      <View style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm }}>
        <MaterialCommunityIcons name={icon} size={30} color={colors.onAccent} />
      </View>
      <Text variant="title">{title}</Text>
      <Text tone="inkMuted">{body}</Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: space.md, alignSelf: 'stretch' }}>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const { colors } = useTheme();
  const fg = selected ? colors.bg : colors.ink;
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: space.md,
        minHeight: 40,
        justifyContent: 'center',
        borderRadius: radius.sm,
        borderWidth: 1.5,
        borderColor: selected ? colors.ink : colors.line,
        backgroundColor: selected ? colors.ink : colors.surface,
      }}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={17} color={fg} /> : null}
      <Text variant="bodyMedium" style={{ color: fg, fontSize: 14 }}>{label}</Text>
    </Pressy>
  );
}

const AVATAR_TINTS = ['#FF9F8A', '#C6F432', '#8EC5F0', '#7EE0B5', '#B7A4FF', '#FF9CCB'];
const tintFor = (name: string) => AVATAR_TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TINTS.length];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: tintFor(name), alignItems: 'center', justifyContent: 'center' }}
    >
      <Text variant="heading" style={{ fontSize: size * 0.38, color: '#14102B' }}>{initials}</Text>
    </View>
  );
}

/** Flat colour tile with the category icon. */
export function CategoryBadge({ category, size = 44 }: { category: string; size?: number }) {
  const s = styleFor(category);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: s.tint, alignItems: 'center', justifyContent: 'center' }}
    >
      <MaterialCommunityIcons name={s.icon} size={size * 0.54} color="#14102B" />
    </View>
  );
}

/** Horizontal share bar that grows to its width. ratio is 0 to 1. */
export function Meter({ ratio, tone = 'primary' }: { ratio: number; tone?: 'primary' | 'warning' | 'negative' | 'accent' }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const r = Math.max(0, Math.min(1, ratio));
  const anim = useAnimatedStyle(() => ({ width: withSpring(w * r, { damping: 20, stiffness: 120 }) }), [w, r]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: colors[tone] }, anim]} />
    </View>
  );
}

/** Avatar tile for picking people (who paid, who shares). A check badge marks the selected ones. */
export function PersonTile({ name, selected, onPress }: { name: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={name} onPress={onPress} style={{ alignItems: 'center', gap: 6, width: 68 }}>
      <View style={{ opacity: selected ? 1 : 0.45 }}>
        <View style={{ borderRadius: 22, borderWidth: 2.5, borderColor: selected ? colors.ink : 'transparent', padding: 2 }}>
          <Avatar name={name} size={54} />
        </View>
        {selected ? (
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.positive, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg }}>
            <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={1} style={{ fontFamily: selected ? 'DMSans_700Bold' : 'DMSans_400Regular' }}>{name.split(' ')[0]}</Text>
    </Pressy>
  );
}
