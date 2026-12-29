import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "profile" };
export default function ProfileTabStackLayout() {
  const { user } = useAuth();
  return <Stack initialRouteName="profile" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="profile" />
    <Stack.Screen name="privacy-policy" />
    <Stack.Screen name="support" />
    <Stack.Protected guard={!user}><Stack.Screen name="(auth)" /></Stack.Protected>
    <Stack.Protected guard={!!user}>
          <Stack.Screen name="workout-splits" />
      <Stack.Screen name="settings/gym" />
      <Stack.Screen name="my-reports" />
      <Stack.Screen name="modal" />
    </Stack.Protected>
  </Stack>;
}
