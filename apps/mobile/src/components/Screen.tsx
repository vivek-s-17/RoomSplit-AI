import type { ReactNode } from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { GUTTER, space } from '../theme/tokens';

interface Props {
  children: ReactNode;
  /** Extra bottom padding so content clears the tab bar. */
  tabbed?: boolean;
}

export function Screen({ children, tabbed }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + space.lg,
          paddingBottom: (tabbed ? 110 : insets.bottom) + space.xl,
          paddingHorizontal: GUTTER,
          gap: space.xl,
        }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
