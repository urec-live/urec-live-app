import { Stack } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";


export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {

  const { user } = useAuth();
  return <Stack initialRouteName="index" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="settings" />
      <Stack.Screen name="sessions" />
      <Stack.Screen name="display" />
      <Stack.Screen name="body-measurements" />
      <Stack.Screen name="weight-progress" />
    </Stack.Protected>
  </Stack>;
}
