import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "league" };
export default function LeagueStackLayout() {
  const { user } = useAuth();
  return <Stack initialRouteName="league" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="league" />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="chat/community" />
      <Stack.Screen name="chat/dm/index" />
      <Stack.Screen name="chat/dm/[username]" />
      <Stack.Screen name="users/[username]" />
    </Stack.Protected>
  </Stack>;
}
