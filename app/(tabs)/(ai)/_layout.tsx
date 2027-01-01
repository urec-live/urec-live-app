import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { innerFadeTransition, innerSheetTransition, useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { useAuth } from "@/contexts/AuthContext";
import { ExerciseNavigationContext } from "@/components/navigation/exercise-navigation-context";

export const unstable_settings = { initialRouteName: "ai" };
export default function AiStackLayout() {
  const detailTransition = useInnerTransition();
  const { user } = useAuth();
  return <ExerciseNavigationContext.Provider value="ai"><Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="ai" screenOptions={{ ...detailTransition, headerShown: false }}>
    <Stack.Screen name="ai" options={innerFadeTransition} />
    <Stack.Screen name="explore/exercise/[id]" />
    <Stack.Screen name="explore/machine/[id]" />
    <Stack.Protected guard={!!user}><Stack.Screen name="help-request" options={innerSheetTransition} /><Stack.Screen name="report-issue" options={innerSheetTransition} /><Stack.Screen name="demo-player" /><Stack.Screen name="matt" /></Stack.Protected>
  </Stack></ExerciseNavigationContext.Provider>;
}
