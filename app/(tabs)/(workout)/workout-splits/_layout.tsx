import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { SplitNavigationContext } from "@/components/navigation/split-navigation-context";

export const unstable_settings = { initialRouteName: "index" };

export default function SplitStack() {
  const detailTransition = useInnerTransition();
  return <SplitNavigationContext.Provider value="workout">
    <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="index" screenOptions={{ ...detailTransition, headerShown: false, cardStyle: { backgroundColor: "transparent" } }} />
  </SplitNavigationContext.Provider>;
}
