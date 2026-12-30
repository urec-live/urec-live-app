import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition, useDetailTransition } from "@/components/navigation/transitions";
// urec-live-app/app/(tabs)/(workout)/workout/_layout.tsx

import { Stack } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';

export default function WorkoutStackLayout() {
  const detailTransition = useDetailTransition();
  const { user } = useAuth();
  return (
    <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} screenOptions={{ ...detailTransition, headerShown: false }}>
      {/* The Workout tab will now navigate through this stack.
        The initial screen is (tabs)/workout/index.tsx (Select Your Workout)
      */}
      <Stack.Screen name="index" options={fadeTransition} />
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="equipment/[exercise]" />
      </Stack.Protected>
    </Stack>
  );
}