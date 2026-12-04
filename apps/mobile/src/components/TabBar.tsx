import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import { router, type Tabs } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';
import { Pressy } from './motion';

const ICONS: Record<string, { icon: React.ComponentProps<typeof Feather>['name']; label: string }> = {
  index: { icon: 'home', label: 'Home' },
  expenses: { icon: 'list', label: 'Spends' },
  settlements: { icon: 'repeat', label: 'Settle' },
  profile: { icon: 'user', label: 'Me' },
};

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabItem({ focused, icon, label, onPress }: { focused: boolean; icon: React.ComponentProps<typeof Feather>['name']; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const lift = useSharedValue(0);
  useEffect(() => { lift.value = withSpring(focused ? 1 : 0, { damping: 12, stiffness: 220 }); }, [focused, lift]);
  const pill = useAnimatedStyle(() => ({ transform: [{ scale: 0.6 + 0.4 * lift.value }], opacity: lift.value }));
  return (
    <Pressy accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} onPress={onPress} style={styles.tab}>
      <View style={styles.iconWrap}>
        <Animated.View style={[styles.pill, { backgroundColor: colors.surfaceAlt }, pill]} />
        <Feather name={icon} size={22} color={focused ? colors.primary : colors.inkMuted} />
      </View>
      <Text variant="caption" style={{ color: focused ? colors.primary : colors.inkMuted, fontSize: 11, fontWeight: focused ? '700' : '400' }}>{label}</Text>
    </Pressy>
  );
}

/** Floating rounded bar: four tabs and a big coral Add button in the middle. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();

  const add = (
    <View key="add" style={styles.addSlot}>
      <Pressy
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        onPress={() => router.push('/add-expense')}
        scale={0.88}
        style={[styles.add, { backgroundColor: colors.accent, borderColor: colors.surface }]}
      >
        <Feather name="plus" size={30} color={colors.onAccent} />
      </Pressy>
    </View>
  );

  const items = state.routes.map((route, i) => {
    const meta = ICONS[route.name];
    if (!meta) return null;
    const focused = state.index === i;
    // shortcut: skips the tabPress event (no scroll-to-top on re-tap); add if wanted.
    return <TabItem key={route.key} focused={focused} icon={meta.icon} label={meta.label} onPress={() => !focused && navigateToTab(route.key)} />;
  });
  items.splice(2, 0, add);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View
        style={[
          styles.bar,
          { backgroundColor: colors.surface, shadowOpacity: scheme === 'dark' ? 0 : 0.14, borderColor: colors.line, borderWidth: scheme === 'dark' ? 1 : 0 },
        ]}
      >
        {items}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: {
    flexDirection: 'row',
    borderRadius: 32,
    paddingVertical: 8,
    shadowColor: '#3B2BA8',
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
  iconWrap: { width: 48, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', width: 48, height: 30, borderRadius: 15 },
  addSlot: { flex: 1, alignItems: 'center' },
  add: { width: 62, height: 62, borderRadius: 31, marginTop: -30, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
});
