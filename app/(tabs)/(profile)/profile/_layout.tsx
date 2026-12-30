import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition, useDetailTransition } from "@/components/navigation/transitions";
import { Stack } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";


export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {
  const detailTransition = useDetailTransition();

  const { user } = useAuth();
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="index" screenOptions={{ ...detailTransition, headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
    <Stack.Screen name="index" options={fadeTransition} />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="settings" />
      <Stack.Screen name="sessions" />
      <Stack.Screen name="display" />
      <Stack.Screen name="body-measurements" />
      <Stack.Screen name="weight-progress" />
    </Stack.Protected>
  </Stack>;
}
