import { useRouter } from "expo-router";
import { useState } from "react";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { GOALS } from "@/services/onboarding";

export default function OnboardingGoals() {
  const router = useRouter();
  const [goal, setGoal] = useState<string | null>(null);

  return (
    <OnboardingFrame step={1} title="What is your main goal?" nextDisabled={!goal}
      onNext={() => router.push({ pathname: "/onboarding/experience", params: { goal: goal ?? "" } })}
      // The account already exists, so the sign-up form is gone; Back leaves the setup for the app
      onBack={() => router.replace("/(tabs)")}>
      {GOALS.map(option => (
        <OnboardingOption key={option} label={option} selected={goal === option}
          onPress={() => setGoal(goal === option ? null : option)} />
      ))}
    </OnboardingFrame>
  );
}
