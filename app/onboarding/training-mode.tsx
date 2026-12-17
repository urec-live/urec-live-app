import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text } from "react-native";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { gymAPI, type Gym } from "@/services/gymAPI";
import { RECOMMENDED_SPLIT, SPLITS } from "@/services/splits";

export default function OnboardingTrainingMode() {
  const router = useRouter();
  const signedIn = !!useAuth().user;
  const { changeGym } = useGym();
  const { split } = useLocalSearchParams<{ split?: string }>();
  const splitId = SPLITS.find(option => option.id === split)?.id ?? RECOMMENDED_SPLIT;
  const [mode, setMode] = useState<"independent" | "gym" | null>(null);
  const [gymId, setGymId] = useState<number | null>(null);
  const [gyms, setGyms] = useState<Gym[] | null>(null);
  const [listError, setListError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const submitting = useRef(false);

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => submitting.current);
    return () => subscription.remove();
  }, []));

  useEffect(() => {
    if (mode !== "gym" || gyms !== null || !signedIn) return;
    let cancelled = false;
    void gymAPI.list().then(
      list => { if (!cancelled) setGyms(list); },
      () => { if (!cancelled) setListError(true); },
    );
    return () => { cancelled = true; };
  }, [mode, signedIn, gyms, attempt]);

  const retry = () => {
    setListError(false);
    setAttempt(value => value + 1);
  };

  const chooseMode = (choice: typeof mode) => {
    if (submitting.current || choice === mode) return;
    setListError(false);
    setSaveError(false);
    setMode(choice);
  };

  const next = async () => {
    if (submitting.current || !signedIn) return;
    if (mode === "independent") {
      router.push({ pathname: "/onboarding/weekly-draft", params: { split: splitId } });
      return;
    }
    if (mode !== "gym" || gymId === null) return;
    submitting.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      await changeGym(gymId);
      router.dismissTo("/workout");
    } catch {
      setSaveError(true);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <OnboardingFrame step={5} title="How will you train?" hint="You can change your gym later in Profile › My gym."
      nextLabel={saving ? "Connecting…" : mode === "gym" ? "Connect gym" : "Next"}
      nextDisabled={!signedIn || mode === null || (mode === "gym" && gymId === null) || saving}
      onNext={() => void next()} onBack={saving ? undefined : () => router.back()}
      onSkip={saving ? undefined : () => router.dismissTo("/workout")}>
      <OnboardingOption label="Independent training" detail="Start with an editable weekly plan you can use anywhere."
        selected={mode === "independent"} onPress={() => chooseMode("independent")} disabled={saving} />
      <OnboardingOption label="Choose a gym" detail="Connect to a gym for its maps and services. Gym-specific plans are coming later."
        selected={mode === "gym"} onPress={() => chooseMode("gym")} disabled={saving} />
      {mode === "gym" && (
        <>
          {gyms === null && !listError && <ActivityIndicator accessibilityLabel="Loading gyms" color={c.green} />}
          {gyms?.length === 0 && <Text style={styles.detail}>No gyms are available right now. You can continue with independent training.</Text>}
          {gyms?.map(gym => (
            <OnboardingOption key={gym.id} label={gym.name} selected={gymId === gym.id}
              disabled={saving} onPress={() => { setGymId(gym.id); setSaveError(false); }} />
          ))}
          {listError && (
            <>
              <Text accessibilityRole="alert" style={styles.error}>Couldn’t load the gym list.</Text>
              <Pressable accessibilityRole="button" onPress={retry}><Text style={styles.link}>Retry loading gyms</Text></Pressable>
            </>
          )}
          {saveError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t connect to this gym. Try again.</Text>}
        </>
      )}
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  detail: { fontSize: 14, color: c.muted },
  error: { fontSize: 14, color: "#AD2C2C" },
  link: { fontSize: 15, fontWeight: "600", color: c.green, paddingVertical: 10 },
});
