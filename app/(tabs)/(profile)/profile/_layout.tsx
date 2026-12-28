import { useAppColors } from '@/contexts/DisplayContext';
import { Stack } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";


export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {
  const themeColors = useAppColors();

  const { user } = useAuth();
  return <Stack initialRouteName="index" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: themeColors.canvas } }}>
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="settings" />
      <Stack.Screen name="display" />
      <Stack.Screen name="body-measurements" />
      <Stack.Screen name="weight-progress" />
    </Stack.Protected>
  </Stack>;
}
