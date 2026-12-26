import { Stack } from 'expo-router';

import { workoutColors } from '@/components/workout/palette';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: workoutColors.canvas } }} />;
}
