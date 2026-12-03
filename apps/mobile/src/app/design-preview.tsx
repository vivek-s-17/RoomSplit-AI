import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chip } from '../components/parts';
import { Text } from '../components/Text';
import { useTheme } from '../theme/ThemeProvider';
import { HomeView } from '../features/HomeView';
import { ExpensesView } from '../features/ExpensesView';
import { ProfileView } from '../features/ProfileView';
import { AddExpenseView } from '../features/AddExpenseView';
import { LoginView } from '../features/LoginView';
import { sampleExpenses, sampleHome } from '../dev/fixtures';

const SCREENS = {
  Login: () => <LoginView />,
  Home: () => <HomeView data={sampleHome} />,
  Expenses: () => <ExpensesView expenses={sampleExpenses} />,
  Add: () => <AddExpenseView />,
  Profile: () => <ProfileView user={{ name: 'Sample User', email: 'sample@example.com' }} />,
  'Home (empty)': () => <HomeView data={null} />,
} as const;

/** Dev-only gallery. Renders every screen with SAMPLE data. Not reachable in release builds. */
export default function DesignPreview() {
  const { colors } = useTheme();
  const [name, setName] = useState<keyof typeof SCREENS>('Home');
  if (!__DEV__) return <Redirect href="/" />;
  const Current = SCREENS[name];
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="overline" tone="warning" style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          Design preview · sample data · dev only
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 12 }}>
          {(Object.keys(SCREENS) as (keyof typeof SCREENS)[]).map((k) => (
            <Chip key={k} label={k} selected={k === name} onPress={() => setName(k)} />
          ))}
        </ScrollView>
      </SafeAreaView>
      <View style={{ flex: 1 }}>
        <Current />
      </View>
    </View>
  );
}
