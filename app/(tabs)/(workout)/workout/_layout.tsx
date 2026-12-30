import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";
import { innerFadeTransition, useInnerTransition } from "@/components/navigation/inner-transitions";
import { useAuth } from '@/contexts/AuthContext';

export default function WorkoutStackLayout() {
  const detailTransition = useInnerTransition();
  const { user } = useAuth();
  return (
    <Stack
      screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>}
      screenOptions={{ ...detailTransition, headerShown: false }}
    >
      <Stack.Screen name="index" options={innerFadeTransition} />
      <Stack.Screen name="library" />
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="equipment/[exercise]" />
      </Stack.Protected>
    </Stack>
  );
}
