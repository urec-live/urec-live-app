// urec-live-app/app/(tabs)/(workout)/workout/_layout.tsx

import { Stack } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';

export default function WorkoutStackLayout() {
  const { user } = useAuth();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* The Workout tab will now navigate through this stack.
        The initial screen is (tabs)/workout/index.tsx (Select Your Workout)
      */}
      <Stack.Screen name="index" />
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="equipment/[exercise]" />
      </Stack.Protected>
    </Stack>
  );
}