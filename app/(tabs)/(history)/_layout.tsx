import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { innerFadeTransition, useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { useAuth } from "@/contexts/AuthContext";

export const unstable_settings = { initialRouteName: "history" };
export default function HistoryStackLayout() {
  const detailTransition = useInnerTransition();
  const { user } = useAuth();
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="history" screenOptions={{ ...detailTransition, headerShown: false }}>
    <Stack.Screen name="history" options={innerFadeTransition} />
    <Stack.Protected guard={!!user}>
      <Stack.Screen name="progress/[exercise]" />
      <Stack.Screen name="summary" />
    </Stack.Protected>
  </Stack>;
}
