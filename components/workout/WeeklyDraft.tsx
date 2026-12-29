import { useSplitPaths } from "@/components/navigation/split-navigation-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback } from "react";
import { ActivityIndicator, Text } from "react-native";
import OnboardingFrame from "@/components/onboarding/OnboardingFrame";
import PlanEditor from "@/components/workout/PlanEditor";
import { useAppColors } from "@/contexts/DisplayContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";
import { buildWeeklyDraft, SPLITS } from "@/services/splits";

// The editable week a split template starts. From onboarding, Finalize saves it as the member's
// split and goes on to the Workout tab. From the Workout Splits page it's only added to the list
// (Mario's pick: the member taps it there to switch), unless they have no split yet.
export default function WeeklyDraft({ source }: { source: "onboarding" | "splits" }) {
  const c = useAppColors();
  const router = useRouter();
  const splitPaths = useSplitPaths();
  const finish = useCallback(() => {
    router.dismissTo(source === "onboarding" ? "/workout" : splitPaths.list);
  }, [router, source, splitPaths.list]);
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
      draftSetup={{ plan: buildWeeklyDraft(split, catalog.data ?? []), onFinalized: finish, makeCurrent: source === "onboarding" }} />;
  }

  const canRetry = !!catalog.error && !!user && !!split;
  // No step number: the five numbered onboarding pages end at the split picker, and this draft comes after it
  return (
    <OnboardingFrame headerBack={source === "splits"} title="Your weekly draft"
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
