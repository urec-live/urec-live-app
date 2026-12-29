import { useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, StyleSheet, Text } from "react-native";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { findUrecGym, gymAPI } from "@/services/gymAPI";

// Page 4 of onboarding: how the member will train.
// - It comes before the split page (page 5), so the member says where they train before picking a split.
// - UREC is offered directly instead of a "Choose a gym" list. It's the only gym for now, so a list only added taps.
// - No Back button: the account was created at the end of page 3. Skip, and Android's back button, go to the Workout tab.
export default function OnboardingTrainingMode() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const signedIn = !!useAuth().user;
  const { gym, changeGym } = useGym();
  const [mode, setMode] = useState<"independent" | "urec" | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const submitting = useRef(false);
  const skip = useCallback(() => {
    if (!submitting.current) router.dismissTo("/workout");
  }, [router]);

  // The account already exists, so Android Back skips setup instead of reopening sign-up.
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      skip();
      return true;
    });
    return () => subscription.remove();
  }, [skip]));

  const chooseMode = (choice: typeof mode) => {
    if (submitting.current) return;
    setSaveError(false);
    setMode(choice);
  };

  const next = async () => {
    if (submitting.current || !signedIn || mode === null) return;
    submitting.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      if (mode === "urec") {
        // UREC is the only gym for now, so choosing it connects straight away (no gym list to pick from)
        const urec = findUrecGym(await gymAPI.list());
        if (!urec) throw new Error("UREC isn't on this server");
        if (gym?.id !== urec.id) await changeGym(urec.id);
      } else if (gym) {
        // Independent was picked after coming back from the split page with UREC connected:
        // disconnect it, so what's saved matches the member's latest choice
        await changeGym(null);
      }
      router.push("/onboarding/split");
    } catch {
      setSaveError(true);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <OnboardingFrame step={4} title="How will you train?" hint="You can change your gym later in Profile › My gym."
      nextLabel={saving ? (mode === "urec" ? "Connecting…" : "Saving…") : "Next"}
      nextDisabled={!signedIn || mode === null || saving}
      onNext={() => void next()} onSkip={saving ? undefined : skip}>
      <OnboardingOption label="Independent training" detail="Start with an editable weekly plan you can use anywhere."
        selected={mode === "independent"} onPress={() => chooseMode("independent")} disabled={saving} />
      <OnboardingOption label="UREC" detail="Train at UREC, with its equipment map and services."
        selected={mode === "urec"} onPress={() => chooseMode("urec")} disabled={saving} />
      {saveError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {mode === "urec" ? "Couldn’t connect to UREC. Try again, or choose Independent training." : "Couldn’t save your choice. Try again."}
        </Text>
      )}
    </OnboardingFrame>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  error: { fontSize: 14, color: c.error },
});
