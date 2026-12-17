import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";
import SplitPicker from "@/components/workout/SplitPicker";

export default function OnboardingSplit() {
  const router = useRouter();
  const skip = useCallback(() => router.dismissTo("/workout"), [router]);

  // The account already exists, so Android Back skips setup instead of reopening sign-up.
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      skip();
      return true;
    });
    return () => subscription.remove();
  }, [skip]));

  return <SplitPicker step={4} onSkip={skip}
    onSelect={split => router.push({ pathname: "/onboarding/training-mode", params: { split } })} />;
}
