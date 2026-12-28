import { GuestBackupWorker } from "@/components/profile/GuestBackup";
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, usePathname, Link } from 'expo-router';
import { Text, View } from 'react-native';
import { GymProvider, useGym } from '@/contexts/GymContext';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLiveMachineUpdates } from '@/hooks/useLiveMachineUpdates';
import { setCacheGymScope } from '@/services/cachedResources';
import ActiveExerciseTracker from '../components/ActiveExerciseTracker';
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
  const { gym, loading: gymLoading } = useGym();
  const pathname = usePathname();
  const gymRoute = ['/equipment','/machine/','/report-issue','/workout/equipment/'].some(prefix => pathname.startsWith(prefix));
  // Machine statuses stay live on every screen, not just the Equipment tab (before the early return: it's a hook)
  useLiveMachineUpdates(!!user);
  // Saved machine lists and floor plans are per gym. Set before the screens below build their keys;
  // the Stack is keyed by gym, so they remount when it changes.
  setCacheGymScope(gym?.id ?? null);

  if (loading) {
    return null;
  }

  if (user && gymRoute && (gymLoading || !gym)) return <>
    <BackendUnreachableNotice />
    <View style={{ padding: 28, gap: 16 }}>
      <Text>{gymLoading ? 'Loading your gym…' : 'Connect to a gym to use equipment and maps.'}</Text>
      <Link href="/settings/gym">Connect to a gym in Settings</Link><Link href="/workout/library">Browse all exercises</Link>
    </View>
  </>;
  return (
    <>
      {/* Signed in or not: the sign-in screen needs it too */}
      <BackendUnreachableNotice />
      {user ? <HelpRequestBanner /> : null}
      {user ? <DailyWorkoutSummary /> : null}
      {user ? <WorkoutNudgeListener username={user.username} /> : null}
      {user && <GuestBackupWorker />}
      <Stack key={gym?.id ?? "independent"} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="workout-session" />
        <Stack.Screen name="settings/plan" />
        <Stack.Screen name="exercise/[id]" options={{ headerShown: false }} />
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        {/* Open signed in or out: pages 1 to 3 run before the account exists, page 4 right after */}
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="chat/community" options={{ headerShown: false }} />
          <Stack.Screen name="chat/dm/index" options={{ headerShown: false }} />
          <Stack.Screen name="chat/dm/[username]" options={{ headerShown: false }} />
          <Stack.Screen name="demo-player" options={{ headerShown: false }} />
          <Stack.Screen name="help-request" options={{ headerShown: false }} />
          <Stack.Screen name="machine/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="my-reports" options={{ headerShown: false }} />
          <Stack.Screen name="progress/[exercise]" options={{ headerShown: false }} />
          <Stack.Screen name="report-issue" options={{ headerShown: false }} />
          <Stack.Screen name="settings/gym" options={{ headerShown: false }} />
          <Stack.Screen name="exercise/custom" options={{ headerShown: false }} />
          <Stack.Screen name="matt" options={{ headerShown: false }} />
          <Stack.Screen name="summary" options={{ headerShown: false }} />
          <Stack.Screen name="users/[username]" options={{ headerShown: false }} />
          {/* Opened from Settings and from Today's workout's swap icon, so Back returns to either */}
          <Stack.Screen name="workout-splits/index" options={{ headerShown: false }} />
          <Stack.Screen name="workout-splits/new" options={{ headerShown: false }} />
          <Stack.Screen name="workout-splits/draft" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        </Stack.Protected>
        <Stack.Screen name="privacy-policy" />
        <Stack.Screen name="support" />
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
