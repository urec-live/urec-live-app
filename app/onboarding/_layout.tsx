import { Stack } from "expo-router";

export default function OnboardingLayout() {
  // No swipe-back: members move with the Next and Back buttons
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false }} />;
}
