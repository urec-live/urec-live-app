import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback } from "react";
import { ActivityIndicator, Text } from "react-native";
import OnboardingFrame from "@/components/onboarding/OnboardingFrame";
import PlanEditor from "@/components/workout/PlanEditor";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";
import { buildWeeklyDraft, SPLITS } from "@/services/splits";

export default function WeeklyDraft({ source }: { source: "onboarding" | "profile" }) {
  const router = useRouter();
  const finish = useCallback(() => {
    router.dismissTo(source === "onboarding" ? "/workout" : "/profile/settings");
  }, [router, source]);
  const { user } = useAuth();
  const { split: splitId } = useLocalSearchParams<{ split?: string }>();
  const split = SPLITS.find(option => option.id === splitId);
  const catalog = useCachedResource(
    user && split && split.id !== "custom" ? cacheKeys.planCatalog(user.username) : null,
    fetchPlanCatalog,
    { staleTime: STALE_MS.catalog },
  );

  if (user && split && (catalog.data || split.id === "custom")) {
    return <PlanEditor key={`${user.username}:${split.id}`}
      draftSetup={{ plan: buildWeeklyDraft(split, catalog.data ?? []), onFinalized: finish }} />;
  }

  const canRetry = !!catalog.error && !!user && !!split;
  // No step number: the five numbered onboarding pages end at the split picker, and this draft comes after it
  return (
    <OnboardingFrame title="Your weekly draft"
      nextLabel={canRetry ? "Retry" : "Next"} nextDisabled={!canRetry || catalog.refreshing}
      onNext={() => void catalog.refresh()} onBack={() => router.back()} onSkip={source === "onboarding" ? finish : undefined}>
      {catalog.loading || catalog.refreshing ? <ActivityIndicator accessibilityLabel="Building your draft" color={c.green} /> : (
        <Text accessibilityRole="alert" style={{ color: c.forest }}>
          {!user ? "Sign in to build a workout plan." : !split ? "Go back and choose a split." : "Couldn’t load the exercise catalog. Try again."}
        </Text>
      )}
    </OnboardingFrame>
  );
}
