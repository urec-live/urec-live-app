import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "ai" };
export default function AiStackLayout() {
  const { user } = useAuth();
  return <Stack initialRouteName="ai" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ai" />
    <Stack.Protected guard={!!user}><Stack.Screen name="matt" /></Stack.Protected>
  </Stack>;
}
