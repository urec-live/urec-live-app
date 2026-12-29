import { Stack } from "expo-router/stack";
import { SplitNavigationContext } from "@/components/navigation/split-navigation-context";

export const unstable_settings = { initialRouteName: "index" };

export default function SplitStack() {
  return <SplitNavigationContext.Provider value="workout">
    <Stack initialRouteName="index" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />
  </SplitNavigationContext.Provider>;
}
