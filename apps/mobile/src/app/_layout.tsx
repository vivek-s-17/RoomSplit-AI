import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { AuthProvider, useAuth } from '../auth/AuthProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

/** Last line of defence: a render error shows this instead of a blank screen. It never shows the error text. */
export function ErrorBoundary({ retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, backgroundColor: '#F4EFE6' }}>
      <Text accessibilityRole="header" style={{ fontSize: 22, color: '#17231E' }}>Something went wrong</Text>
      <Text style={{ fontSize: 16, color: '#59665E', textAlign: 'center' }}>The app hit a problem. Your expenses are safe. Try again.</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={{ minHeight: 52, paddingHorizontal: 28, borderRadius: 12, backgroundColor: '#1E5A46', justifyContent: 'center' }}>
        <Text style={{ fontSize: 16, color: '#F4EFE6' }}>Try again</Text>
      </Pressable>
    </View>
  );
}

function Shell() {
  const { scheme, colors } = useTheme();
  const { session } = useAuth();
  const signedIn = !!session;
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        {/* Routes behind the guard are unreachable without a session; RLS is the real enforcement. */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add-expense" options={{ presentation: 'modal' }} />
          <Stack.Screen name="quick-capture" options={{ presentation: 'modal' }} />
          <Stack.Screen name="expense-form" />
          <Stack.Screen name="analytics" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="voice-expense" />
          <Stack.Screen name="scan-receipt" />
          <Stack.Screen name="rooms" options={{ presentation: 'modal' }} />
          <Stack.Screen name="create-room" options={{ presentation: 'modal' }} />
          <Stack.Screen name="join-room" options={{ presentation: 'modal' }} />
          <Stack.Screen name="members" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        {/* Reachable in both states: the recovery link signs the user in before they set a new password. */}
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="design-preview" />
      </Stack>
    </>
  );
}

function Gate() {
  const { loading } = useAuth();
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);
  if (loading) return null;
  return <Shell />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });
  // On font error the app still renders with system fonts rather than a blank screen.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
