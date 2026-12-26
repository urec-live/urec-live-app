import { Stack } from "expo-router/stack";
import { useAuth } from "@/contexts/AuthContext";
import { ExerciseNavigationContext } from "@/components/navigation/exercise-navigation-context";

export const unstable_settings = { initialRouteName: "ai" };
export default function AiStackLayout() {
  const { user } = useAuth();
  return <ExerciseNavigationContext.Provider value="ai"><Stack initialRouteName="ai" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ai" />
    <Stack.Screen name="explore/exercise/[id]" />
    <Stack.Screen name="explore/machine/[id]" />
    <Stack.Protected guard={!!user}><Stack.Screen name="matt" /></Stack.Protected>
  </Stack></ExerciseNavigationContext.Provider>;
}
