import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { useAuth } from "@/contexts/AuthContext";
import { unreachableKind } from "@/services/backendStatus";
import { GENDERS, saveMeasurements, validateMeasurements } from "@/services/bodyMeasurements";
import { saveOnboardingAnswers } from "@/services/onboarding";
import { clearPendingSignUp, getPendingSignUp } from "@/services/pendingSignUp";

// Turns what was typed into a number, or null when the box is empty
function toNumber(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

export default function OnboardingAboutYou() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { signUp } = useAuth();
  const { goal, experience } = useLocalSearchParams<{ goal: string; experience: string }>();
  const [gender, setGender] = useState<string | null>(null);
  const [age, setAge] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [signUpProblem, setSignUpProblem] = useState(false);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    const answers = { gender, ageYears: toNumber(age), heightCm: toNumber(height), weightKg: toNumber(weight) };
    // Every field is optional, but anything typed must make sense
    const problem = validateMeasurements(answers);
    if (problem) { setError(problem); setSignUpProblem(false); return; }

    // The sign-up form's details only live in memory, so a full app reload loses them
    const details = getPendingSignUp();
    if (!details) {
      setError("Your sign-up details were cleared. Go back to the sign-up form and tap Register again.");
      setSignUpProblem(true);
      return;
    }

    setError(null);
    setSignUpProblem(false);
    setSaving(true);
    try {
      // This is where the account is created now, after the onboarding questions
      await signUp(details.username, details.email, details.password);
    } catch (e: any) {
      const unreachable = unreachableKind(e);
      setError(unreachable ? UNREACHABLE_COPY[unreachable].short
        : e?.response?.data?.message || e?.response?.data?.error || "Couldn't create your account. Please try again.");
      setSignUpProblem(!unreachable);
      setSaving(false);
      return;
    }
    clearPendingSignUp();
    try {
      await saveOnboardingAnswers(details.username, { goal: goal || null, experience: experience || null });
      // Gender, age, height and weight go where Profile > Body measurements reads them
      if (Object.values(answers).some(value => value != null)) await saveMeasurements(details.username, answers);
    } catch {
      // The account exists either way; these answers can be filled in later from Profile
    }
    // On to page 4, how you will train. replace() rather than push(): the account exists now,
    // so there's no going back into the sign-up pages from here.
    router.replace("/onboarding/training-mode");
  };

  return (
    <OnboardingFrame step={3} title="About you" hint="All optional. You can change these later in Profile > Body measurements."
      nextLabel={saving ? "Creating your account…" : "Next"} nextDisabled={saving} onNext={() => void finish()} onBack={() => router.back()}>
      <Text style={styles.label}>Gender</Text>
      <View style={styles.chips}>
        {GENDERS.map(option => (
          <OnboardingOption key={option} label={option} selected={gender === option} compact
            onPress={() => setGender(gender === option ? null : option)} />
        ))}
      </View>
      <Field label="Age" unit="years" value={age} onChange={setAge} placeholder="e.g. 21" whole />
      <Field label="Height" unit="cm" value={height} onChange={setHeight} placeholder="e.g. 175" />
      <Field label="Weight" unit="kg" value={weight} onChange={setWeight} placeholder="e.g. 70" />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {signUpProblem ? (
        // Jumps straight back to the filled-in sign-up form, e.g. to pick another username
        <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/login")}>
          <Text style={styles.link}>Change sign-up details</Text>
        </Pressable>
      ) : null}
    </OnboardingFrame>
  );
}

// One labelled number box with its unit on the right
function Field({ label, unit, value, onChange, placeholder, whole }: {
  label: string; unit: string; value: string; onChange: (text: string) => void; placeholder: string; whole?: boolean;
}) {
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput accessibilityLabel={`${label} in ${unit}`} style={styles.input} value={value} onChangeText={onChange}
          keyboardType={whole ? "number-pad" : "decimal-pad"} placeholder={placeholder} placeholderTextColor={c.muted} />
        <Text style={styles.unit}>{unit}</Text>
      </View>
    </View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  label: { fontSize: 14, fontWeight: "700", color: c.forest },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { gap: 6 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: c.forest },
  unit: { fontSize: 15, color: c.muted },
  error: { fontSize: 14, color: c.error },
  link: { fontSize: 15, fontWeight: "600", color: c.green, paddingVertical: 4 },
});
