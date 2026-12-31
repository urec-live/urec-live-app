import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition } from "@/components/navigation/transitions";
import { Stack } from "expo-router";

export default function OnboardingLayout() {
  // No swipe-back: members move with the Next and Back buttons
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} screenOptions={{ ...fadeTransition, headerShown: false, gestureEnabled: false }} />;
}
