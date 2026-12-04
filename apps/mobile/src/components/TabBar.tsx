import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, type Tabs } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';
import { Pressy } from './motion';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const TABS: Record<string, { on: IconName; off: IconName; label: string }> = {
  index: { on: 'home', off: 'home-outline', label: 'Home' },
  expenses: { on: 'receipt-text', off: 'receipt-text-outline', label: 'Spends' },
  settlements: { on: 'swap-horizontal-bold', off: 'swap-horizontal', label: 'Settle' },
  profile: { on: 'account', off: 'account-outline', label: 'You' },
};

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Solid bar with an ink top edge. The active tab gets a filled icon and a bar above it; Add is a turmeric sticker in the middle. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const add = (
    <View key="add" style={styles.addSlot}>
      <Pressy
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        onPress={() => router.push('/add-expense')}
        scale={0.92}
        style={[styles.add, { backgroundColor: colors.accent, borderColor: colors.ink }]}
      >
        <MaterialCommunityIcons name="plus" size={32} color={colors.onAccent} />
      </Pressy>
    </View>
  );

  const items = state.routes.map((route, i) => {
    const meta = TABS[route.name];
    if (!meta) return null;
    const focused = state.index === i;
    const color = focused ? colors.ink : colors.inkMuted;
    return (
      <Pressy
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        // shortcut: skips the tabPress event (no scroll-to-top on re-tap); add if wanted.
        onPress={() => !focused && navigateToTab(route.key)}
        scale={0.94}
        style={styles.tab}
      >
        <View style={[styles.marker, { backgroundColor: focused ? colors.primary : 'transparent' }]} />
        <MaterialCommunityIcons name={focused ? meta.on : meta.off} size={24} color={color} />
        <Text variant="caption" style={{ color, fontSize: 11, fontFamily: focused ? 'DMSans_700Bold' : 'DMSans_400Regular' }}>{meta.label}</Text>
      </Pressy>
    );
  });
  items.splice(2, 0, add);

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.ink, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 2, position: 'absolute', left: 0, right: 0, bottom: 0 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 56, justifyContent: 'flex-end', paddingBottom: 4 },
  marker: { position: 'absolute', top: 0, width: 28, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  addSlot: { flex: 1, alignItems: 'center' },
  add: { width: 60, height: 58, borderRadius: 18, marginTop: -22, borderWidth: 2, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' },
});
