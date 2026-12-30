import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition, useDetailTransition } from "@/components/navigation/transitions";
import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";
import GymRouteGate from "@/components/navigation/gym-route-gate";
import { ExerciseNavigationContext } from "@/components/navigation/exercise-navigation-context";
import { exerciseCatalogPreviewEnabled } from "@/utils/exerciseCatalogPreview";

export const unstable_settings = { initialRouteName: "equipment" };

export default function EquipmentStackLayout() {
  const detailTransition = useDetailTransition();
  const { user } = useAuth();
  return (
    <ExerciseNavigationContext.Provider value="equipment">
      <GymRouteGate>
        <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} initialRouteName="equipment" screenOptions={{ ...detailTransition, headerShown: false }}>
          <Stack.Screen name="equipment" options={fadeTransition} />
          <Stack.Screen name="exercise/[id]" />
          <Stack.Protected guard={!!user || exerciseCatalogPreviewEnabled}>
            <Stack.Screen name="machine/[id]" />
          </Stack.Protected>
          <Stack.Protected guard={!!user}>
            <Stack.Screen name="help-request" options={{ presentation: "containedTransparentModal", animation: "slide_from_bottom", animationDuration: 150, contentStyle: { backgroundColor: "transparent" } }} />
            <Stack.Screen name="report-issue" options={{ presentation: "containedTransparentModal", animation: "slide_from_bottom", animationDuration: 150, contentStyle: { backgroundColor: "transparent" } }} />
            <Stack.Screen name="my-reports" />
            <Stack.Screen name="demo-player" />
          </Stack.Protected>
        </Stack>
      </GymRouteGate>
    </ExerciseNavigationContext.Provider>
  );
}
