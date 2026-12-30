import { fadeTransition } from "@/components/navigation/transitions";
import { StartupReveal } from '@/components/navigation/StartupReveal';
import * as Sentry from '@sentry/react-native';
import { BackgroundArt } from '@/components/display/BackgroundArt';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { useDisplay } from '@/contexts/DisplayContext';
import { DisplayProvider } from '@/contexts/DisplayProvider';
import { GuestBackupWorker } from "@/components/profile/GuestBackup";
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, usePathname, useSegments } from 'expo-router';
import { Platform } from 'react-native';
import { GymProvider, useGym } from '@/contexts/GymContext';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import React from 'react';
import 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { useLiveMachineUpdates } from '@/hooks/useLiveMachineUpdates';
import { setCacheGymScope } from '@/services/cachedResources';
import ActiveExerciseTracker from '../components/ActiveExerciseTracker';
import AssistantWorkoutPublisher from '../components/AssistantWorkoutPublisher';
import BackendUnreachableNotice from '../components/BackendUnreachableNotice';
import DailyWorkoutSummary from '../components/DailyWorkoutSummary';
import HelpRequestBanner from '../components/HelpRequestBanner';
import WorkoutNudgeListener from '../components/WorkoutNudgeListener';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { HelpRequestProvider } from '../contexts/HelpRequestContext';
import { PlanProvider } from '../contexts/PlanContext';
import { WorkoutProvider } from '../contexts/WorkoutContext';

// Run before the first render so native startup stays covered during restoration.
SplashScreen.setOptions({ fade: true, duration: 300 });
void SplashScreen.preventAutoHideAsync().catch(error => console.warn('Unable to retain splash screen', error));

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayoutNav() {
  const { loading, user } = useAuth();
  const { gym, loading: gymLoading } = useGym();
  // Machine statuses stay live on every screen, not just the Equipment tab (before the early return: it's a hook)
  useLiveMachineUpdates(!!user);
  // Saved machine lists and floor plans are per gym. Set before the screens below build their keys;
  // the Stack is keyed by gym, so they remount when it changes.
  setCacheGymScope(gym?.id ?? null);

  // A null gym is only independent training once restoration has finished.
  if (loading || gymLoading) {
    return null;
  }

  return (
    <StartupReveal>
      {/* Signed in or not: the sign-in screen needs it too */}
      <BackendUnreachableNotice />
      {user ? <HelpRequestBanner /> : null}
      {user ? <DailyWorkoutSummary /> : null}
      {user ? <WorkoutNudgeListener username={user.username} /> : null}
      {user && <GuestBackupWorker />}
      {user ? <AssistantWorkoutPublisher username={user.username} /> : null}
      <Stack key={gym?.id ?? "independent"} screenOptions={{ ...fadeTransition, headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Everything else lives in a tab's own stack (docs/NAVIGATION.md). Onboarding covers the tab bar. */}
        {/* Open signed in or out: pages 1 to 3 run before the account exists, page 4 right after */}
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack>
      {user ? <ActiveExerciseTracker /> : null}
    </StartupReveal>
  );
}

function AppViewport() {

  const { user } = useAuth();
  const { colors, dark, preferences } = useDisplay();
  const pathname = usePathname();
  const segments = useSegments();
  const isLogin = !user && pathname === '/login';
  const isTabs = segments[0] === '(tabs)';

  return (
    <LinearGradient colors={colors.canvasGradient} locations={[0, 0.48, 1]}
      start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }} style={styles.viewport}>
      <BackgroundArt pattern={preferences.background} color={colors.green} dark={dark} />
      {/* The tab bar owns its bottom inset; the canvas continues behind it. */}
      <SafeAreaView edges={isLogin ? [] : isTabs ? ['top', 'left', 'right'] : undefined} style={styles.viewport}>
        <RootLayoutNav />
        <StatusBar style={dark ? "light" : "dark"} />
      </SafeAreaView>
    </LinearGradient>
  );
}

const isNative = Platform.OS === 'ios' || Platform.OS === 'android';

if (isNative && !__DEV__) {
  Sentry.init({
    dsn: 'https://0020f7630ee2af026f69a0fdd12f3c07@o4512357780291584.ingest.us.sentry.io/4512657492082688',
    sendDefaultPii: false,
    tracesSampleRate: 0,
  });
}

function DisplayNavigation({ children }: { children: React.ReactNode }) {
  const { dark, colors } = useDisplay();
  const base = dark ? DarkTheme : DefaultTheme;
  const navigationTheme = React.useMemo(() => ({ ...base, colors: { ...base.colors,
    primary: colors.green, background: 'transparent', card: colors.paper,
    text: colors.forest, border: colors.line, notification: colors.error,
  } }), [base, colors]);
  return <ThemeProvider value={navigationTheme}>{children}</ThemeProvider>;
}

function RootLayout() {

  return (
    <AuthProvider>
      <WorkoutProvider>
        <PlanProvider>
          <HelpRequestProvider><GymProvider>
            <DisplayProvider><DisplayNavigation>
              <SafeAreaProvider>
                <AppViewport />
              </SafeAreaProvider>
            </DisplayNavigation></DisplayProvider>
          </GymProvider></HelpRequestProvider>
        </PlanProvider>
      </WorkoutProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({ viewport: { flex: 1 } });

export default isNative && !__DEV__ ? Sentry.wrap(RootLayout) : RootLayout;
