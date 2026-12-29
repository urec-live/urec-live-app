import { GuestBackupWorker } from "@/components/profile/GuestBackup";
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, usePathname } from 'expo-router';
import { GymProvider, useGym } from '@/contexts/GymContext';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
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

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayoutNav() {
  const { loading, user } = useAuth();
  const { gym } = useGym();
  // Machine statuses stay live on every screen, not just the Equipment tab (before the early return: it's a hook)
  useLiveMachineUpdates(!!user);
  // Saved machine lists and floor plans are per gym. Set before the screens below build their keys;
  // the Stack is keyed by gym, so they remount when it changes.
  setCacheGymScope(gym?.id ?? null);

  if (loading) {
    return null;
  }

  return (
    <>
      {/* Signed in or not: the sign-in screen needs it too */}
      <BackendUnreachableNotice />
      {user ? <HelpRequestBanner /> : null}
      {user ? <DailyWorkoutSummary /> : null}
      {user ? <WorkoutNudgeListener username={user.username} /> : null}
      {user && <GuestBackupWorker />}
      {user ? <AssistantWorkoutPublisher username={user.username} /> : null}
      <Stack key={gym?.id ?? "independent"} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Everything else lives in a tab's own stack (docs/NAVIGATION.md). These two cover the tab bar. */}
        {/* Open signed in or out: pages 1 to 3 run before the account exists, page 4 right after */}
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Protected guard={!!user}>
          {/* Opened from Settings (Profile) and from Today's workout's swap icon (Workout), so Back returns to either */}
          <Stack.Screen name="workout-splits/index" options={{ headerShown: false }} />
          <Stack.Screen name="workout-splits/new" options={{ headerShown: false }} />
          <Stack.Screen name="workout-splits/draft" options={{ headerShown: false }} />
          <Stack.Screen name="workout-splits/[id]" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      {user ? <ActiveExerciseTracker /> : null}
    </>
  );
}

function AppViewport() {
  const { user } = useAuth();
  const pathname = usePathname();
  const isLogin = !user && pathname === '/login';

  return (
    <SafeAreaView edges={isLogin ? [] : undefined} style={{ flex: 1, backgroundColor: '#f5f5f5' }}>
      <RootLayoutNav />
      <StatusBar style={isLogin ? "light" : "auto"} />
    </SafeAreaView>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AuthProvider>
      <WorkoutProvider>
        <PlanProvider>
          <HelpRequestProvider><GymProvider>
            <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
              <SafeAreaProvider>
                <AppViewport />
              </SafeAreaProvider>
            </ThemeProvider>
          </GymProvider></HelpRequestProvider>
        </PlanProvider>
      </WorkoutProvider>
    </AuthProvider>
  );
}
