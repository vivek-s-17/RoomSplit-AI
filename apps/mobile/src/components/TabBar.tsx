import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { router, type Tabs } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

const ICONS: Record<string, { icon: React.ComponentProps<typeof Feather>['name']; label: string }> = {
  index: { icon: 'home', label: 'Home' },
  expenses: { icon: 'list', label: 'Expenses' },
  settlements: { icon: 'repeat', label: 'Settle' },
  profile: { icon: 'user', label: 'Profile' },
};

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Four tabs with a raised Add button between Expenses and Settle. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const add = (
    <View key="add" style={styles.addSlot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        onPress={() => router.push('/add-expense')}
        style={({ pressed }) => [styles.add, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1, borderColor: colors.bg }]}
      >
        <Feather name="plus" size={26} color={colors.onAccent} />
      </Pressable>
    </View>
  );

  const items = state.routes.map((route, i) => {
    const meta = ICONS[route.name];
    if (!meta) return null;
    const focused = state.index === i;
    const color = focused ? colors.primary : colors.inkMuted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        // shortcut: skips the tabPress event (no scroll-to-top on re-tap); add if wanted.
        onPress={() => !focused && navigateToTab(route.key)}
        style={styles.tab}
      >
        <Feather name={meta.icon} size={22} color={color} />
        <Text variant="caption" style={{ color, fontSize: 11 }}>{meta.label}</Text>
      </Pressable>
    );
  });

  items.splice(2, 0, add);

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 8, position: 'absolute', left: 0, right: 0, bottom: 0 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
  addSlot: { flex: 1, alignItems: 'center' },
  add: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: -26,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
