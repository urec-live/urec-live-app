import { Stack } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { workoutColors } from "@/components/workout/palette";

export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {
  const { user } = useAuth();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: workoutColors.canvas } }}>
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="settings" />
      <Stack.Screen name="change-split" />
      <Stack.Screen name="split-draft" />
      <Stack.Screen name="body-measurements" />
      <Stack.Screen name="weight-progress" />
    </Stack.Protected>
  </Stack>;
}
