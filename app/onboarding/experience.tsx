import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { EXPERIENCE_LEVELS } from "@/services/onboarding";

export default function OnboardingExperience() {
  const router = useRouter();
  const { goal } = useLocalSearchParams<{ goal: string }>();
  const [experience, setExperience] = useState<string | null>(null);

  return (
    // Optional, like the goals page: Next works with nothing picked
    <OnboardingFrame step={2} title="How experienced are you?" hint="Optional. Pick one, or tap Next to skip."
      onNext={() => router.push({ pathname: "/onboarding/about-you", params: { goal: goal ?? "", experience: experience ?? "" } })}
      onBack={() => router.back()}>
      {EXPERIENCE_LEVELS.map(option => (
        <OnboardingOption key={option} label={option} selected={experience === option}
          onPress={() => setExperience(experience === option ? null : option)} />
      ))}
    </OnboardingFrame>
  );
}
