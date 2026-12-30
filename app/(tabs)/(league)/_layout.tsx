import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition, useDetailTransition } from "@/components/navigation/transitions";
import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "league" };
export default function LeagueStackLayout() {
  const detailTransition = useDetailTransition();
  const { user } = useAuth();
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="league" screenOptions={{ ...detailTransition, headerShown: false }}>
    <Stack.Screen name="league" options={fadeTransition} />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="chat/community" />
      <Stack.Screen name="chat/dm/index" />
      <Stack.Screen name="chat/dm/[username]" />
      <Stack.Screen name="users/[username]" />
    </Stack.Protected>
  </Stack>;
}
