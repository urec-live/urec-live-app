import { useRouter } from "expo-router";
import { useState } from "react";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { GOALS } from "@/services/onboarding";

export default function OnboardingGoals() {
  const router = useRouter();
  const [goal, setGoal] = useState<string | null>(null);

  return (
    // Optional: Next works with nothing picked, and an empty goal is saved as no answer
    <OnboardingFrame step={1} title="What is your main goal?" hint="Optional. Pick one, or tap Next to skip."
      onNext={() => router.push({ pathname: "/onboarding/experience", params: { goal: goal ?? "" } })}
      // Back to the sign-up form, still filled in (the account isn't created until Finish)
      onBack={() => router.back()}>
      {GOALS.map(option => (
        <OnboardingOption key={option} label={option} selected={goal === option}
          onPress={() => setGoal(goal === option ? null : option)} />
      ))}
    </OnboardingFrame>
  );
}
