import { ExerciseNavigationContext } from "@/components/navigation/exercise-navigation-context";
import { exerciseCatalogPreviewEnabled } from "@/utils/exerciseCatalogPreview";
import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { innerFadeTransition, innerSheetTransition, useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { useAuth } from "@/contexts/AuthContext";
import GymRouteGate from "@/components/navigation/gym-route-gate";

export const unstable_settings = { initialRouteName: "workout" };

export default function WorkoutTabStackLayout() {
  const detailTransition = useInnerTransition();
  const { user } = useAuth();
  return (
    <ExerciseNavigationContext.Provider value="workout">
    <GymRouteGate>
      <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="workout" screenOptions={{ ...detailTransition, headerShown: false }}>
        <Stack.Screen name="workout" options={innerFadeTransition} />
        <Stack.Screen name="workout-session" />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="settings/plan" />
        <Stack.Protected guard={!!user || exerciseCatalogPreviewEnabled}>
          <Stack.Screen name="machine/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="help-request" options={innerSheetTransition} />
          <Stack.Screen name="report-issue" options={innerSheetTransition} />
          <Stack.Screen name="workout-splits" />
          <Stack.Screen name="settings/gym" />
          <Stack.Screen name="exercise/custom" />
          <Stack.Screen name="matt" />
          <Stack.Screen name="demo-player" />
        </Stack.Protected>
      </Stack>
    </GymRouteGate>
    </ExerciseNavigationContext.Provider>
  );
}
