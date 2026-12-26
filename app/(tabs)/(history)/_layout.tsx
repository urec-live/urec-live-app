import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "history" };
export default function HistoryStackLayout() {
  const { user } = useAuth();
  return <Stack initialRouteName="history" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="history" />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="progress/[exercise]" />
      <Stack.Screen name="summary" />
    </Stack.Protected>
  </Stack>;
}
