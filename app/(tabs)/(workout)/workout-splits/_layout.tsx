import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { useDetailTransition } from "@/components/navigation/transitions";
import { Stack } from "expo-router/stack";
import { SplitNavigationContext } from "@/components/navigation/split-navigation-context";

export const unstable_settings = { initialRouteName: "index" };

export default function SplitStack() {
  const detailTransition = useDetailTransition();
  return <SplitNavigationContext.Provider value="workout">
    <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="index" screenOptions={{ ...detailTransition, headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />
  </SplitNavigationContext.Provider>;
}
