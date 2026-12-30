import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { innerFadeTransition, useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { useAuth } from "@/contexts/AuthContext";


export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {
  const detailTransition = useInnerTransition();

  const { user } = useAuth();
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="index" screenOptions={{ ...detailTransition, headerShown: false, cardStyle: { backgroundColor: "transparent" } }}>
    <Stack.Screen name="index" options={innerFadeTransition} />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="settings" />
      <Stack.Screen name="sessions" />
      <Stack.Screen name="display" />
      <Stack.Screen name="body-measurements" />
      <Stack.Screen name="weight-progress" />
    </Stack.Protected>
  </Stack>;
}
