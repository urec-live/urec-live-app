import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, StyleSheet, Text, TextInput, View } from "react-native";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { workoutColors as c } from "@/components/workout/palette";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import { unreachableKind } from "@/services/backendStatus";
import { cacheKeys, fetchPlanCatalog } from "@/services/cachedResources";
import { planAPI } from "@/services/planAPI";
import { fetchCached } from "@/services/resourceCache";
import { pushPullLegsPlan, RECOMMENDED_SPLIT, searchSplits, SplitId } from "@/services/splits";

// Page 4: comes right after the account is created, so the member is signed in here
export default function OnboardingSplit() {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshActivePlan, refreshTodayPlan } = usePlan();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SplitId>(RECOMMENDED_SPLIT);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const splits = searchSplits(query);

  // Goes back to the Workout tab (the Home tab stays underneath, so nothing is opened twice)
  const goToWorkout = () => router.dismissTo("/workout");

  const skip = () => {
    if (!creating) goToWorkout();
  };

  // Android's back button would return to page 2, but the account already exists, so it skips instead
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!creating) router.dismissTo("/workout");
      return true;
    });
    return () => subscription.remove();
  }, [creating, router]);

  const create = async () => {
    // Only Push Pull Legs has a ready-made plan so far (and saving one needs an account);
    // the other splits go straight to the Workout tab
    if (selected !== "push-pull-legs" || !user) {
      goToWorkout();
      return;
    }
    setError(null);
    setCreating(true);
    try {
      // The plan needs the exercises' ids, so read the exercise list (saved for Today's workout too)
      const catalog = await fetchCached(cacheKeys.planCatalog(user.username), fetchPlanCatalog);
      const today = new Date().getDay() || 7; // 1 = Monday ... 7 = Sunday
      await planAPI.createPlan(pushPullLegsPlan(catalog, today));
      // Let the Workout tab and Today's workout see the new plan before opening them
      await Promise.all([refreshActivePlan(), refreshTodayPlan()]);
      goToWorkout();
      router.push("/workout-session");
    } catch (e: any) {
      const unreachable = unreachableKind(e);
      if (unreachable) setError(UNREACHABLE_COPY[unreachable].short);
      // The server answered with an error
      else if (e?.response) setError("Couldn't create your plan. Try again, or tap Skip.");
      // Something went wrong on the phone, like an exercise missing from the list (the message names it)
      else setError(e?.message ?? "Couldn't create your plan.");
      setCreating(false);
    }
  };

  return (
    <OnboardingFrame step={4} title="Choose your split" hint="We recommend Push Pull Legs to start. You can change your plan any time."
      nextLabel={creating ? "Creating…" : "Create"} nextDisabled={creating} onNext={() => void create()} onSkip={skip}>
      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={20} color={c.muted} />
        <TextInput accessibilityLabel="Search splits" placeholder="Search splits" placeholderTextColor={c.muted}
          value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" style={styles.input} />
      </View>
      {splits.map(split => (
        <OnboardingOption key={split.id} label={split.name} detail={split.detail}
          badge={split.id === RECOMMENDED_SPLIT ? "Recommended" : undefined}
          selected={selected === split.id} onPress={() => setSelected(split.id)} />
      ))}
      {splits.length === 0 ? <Text style={styles.empty}>No splits match “{query.trim()}”.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  input: { flex: 1, paddingVertical: 12, fontSize: 16, color: c.forest },
  empty: { fontSize: 14, color: c.muted, textAlign: "center", paddingVertical: 12 },
  error: { fontSize: 14, color: "#AD2C2C" },
});
