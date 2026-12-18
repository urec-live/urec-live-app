import { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { workoutColors as c } from "@/components/workout/palette";

// Five numbered pages: 1 goals, 2 experience, 3 about you (creates the account),
// 4 how you'll train, 5 split. The weekly draft after the split isn't numbered, so the
// "Step x of 5" counter and the page dots never point at a page that doesn't exist.
export const ONBOARDING_STEPS = 5;

// Shared layout for the onboarding pages: title, content, Next above Back, and page dots at the bottom.
// Leave out onBack to hide Back; pass onSkip to show Skip at the top.
export default function OnboardingFrame({ step, title, hint, children, nextLabel = "Next", nextDisabled, onNext, onBack, onSkip }: {
  step?: number;
  title: string;
  hint?: string;
  children: ReactNode;
  nextLabel?: string;
  nextDisabled?: boolean;
  onNext: () => void;
  onBack?: () => void;
  onSkip?: () => void;
}) {
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {onSkip ? (
          <Pressable accessibilityRole="button" style={styles.skip} onPress={onSkip}>
            <Text style={styles.backText}>Skip</Text>
          </Pressable>
        ) : null}
        {step != null && <Text style={styles.step}>Step {step} of {ONBOARDING_STEPS}</Text>}
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        {children}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!nextDisabled }} disabled={nextDisabled}
            style={[styles.next, nextDisabled && styles.disabled]} onPress={onNext}>
            <Text style={styles.nextText}>{nextLabel}</Text>
          </Pressable>
          {onBack ? (
            <Pressable accessibilityRole="button" style={styles.back} onPress={onBack}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : null}
          {step != null && <View accessible accessibilityLabel={`Page ${step} of ${ONBOARDING_STEPS}`} style={styles.dots}>
            {Array.from({ length: ONBOARDING_STEPS }, (_, index) => (
              <View key={index} testID={index + 1 === step ? "onboarding-dot-current" : "onboarding-dot"}
                style={[styles.dot, index + 1 === step && styles.dotCurrent]} />
            ))}
          </View>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// One tappable answer, with an optional line of detail and a small tag (like "Recommended")
export function OnboardingOption({ label, selected, onPress, compact, detail, badge, disabled }: {
  label: string; selected: boolean; onPress: () => void; compact?: boolean; detail?: string; badge?: string; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={[compact ? styles.chip : styles.option, selected && styles.selected]}>
      <View style={styles.optionRow}>
        <Text style={styles.optionText}>{label}</Text>
        {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      </View>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  content: { flexGrow: 1, padding: 24, gap: 12 },
  step: { fontSize: 13, fontWeight: "600", color: c.muted },
  title: { fontSize: 26, fontWeight: "800", color: c.forest },
  hint: { fontSize: 14, color: c.muted, marginBottom: 4 },
  option: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  chip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  selected: { borderColor: c.green, backgroundColor: c.pale },
  optionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  optionText: { fontSize: 16, color: c.forest },
  badge: { fontSize: 12, fontWeight: "700", color: c.forest, backgroundColor: c.lime, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  detail: { fontSize: 13, color: c.muted, marginTop: 4 },
  actions: { marginTop: "auto", paddingTop: 16, gap: 4 },
  next: { alignItems: "center", padding: 16, borderRadius: 14, backgroundColor: c.green },
  disabled: { opacity: 0.4 },
  nextText: { fontSize: 16, fontWeight: "700", color: c.paper },
  back: { alignItems: "center", padding: 12 },
  skip: { alignSelf: "flex-end", paddingVertical: 8, paddingHorizontal: 4 },
  backText: { fontSize: 15, fontWeight: "600", color: c.green },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8, paddingTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.line },
  dotCurrent: { width: 20, backgroundColor: c.green },
});
