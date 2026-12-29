import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";
import GymRouteGate from "@/components/navigation/gym-route-gate";

export const unstable_settings = { initialRouteName: "workout" };

export default function WorkoutTabStackLayout() {
  const { user } = useAuth();
  return (
    <GymRouteGate>
      <Stack initialRouteName="workout" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="workout" />
        <Stack.Screen name="workout-session" />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="settings/plan" />
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="workout-splits" />
          <Stack.Screen name="settings/gym" />
          <Stack.Screen name="exercise/custom" />
          <Stack.Screen name="matt" />
          <Stack.Screen name="demo-player" />
        </Stack.Protected>
      </Stack>
    </GymRouteGate>
  );
}
