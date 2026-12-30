import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";

// Five numbered pages: 1 goals, 2 experience, 3 about you (creates the account),
// 4 how you'll train, 5 split. The weekly draft after the split isn't numbered, so the
// "Step x of 5" counter and the page dots never point at a page that doesn't exist.
export const ONBOARDING_STEPS = 5;

// Shared layout for the onboarding pages: title, content, Next above Back, and page dots at the bottom.
// Leave out onBack to hide Back; pass onSkip to show Skip at the top.
export default function OnboardingFrame({ step, title, hint, children, nextLabel = "Next", nextDisabled, onNext, onBack, onSkip, headerBack = false }: {
  headerBack?: boolean;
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
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  const actions = (
    <View style={[styles.actions, headerBack && styles.memberActions]}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!nextDisabled }} disabled={nextDisabled}
        style={[styles.next, headerBack && styles.memberNext, nextDisabled && styles.disabled]} onPress={onNext}>
        <Text style={[styles.nextText, headerBack && styles.memberNextText]}>{nextLabel}</Text>
      </Pressable>
      {onBack && !headerBack ? (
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
  );
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {headerBack && onBack && <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.headerBack} onPress={onBack}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>{title}</Text>
      </View>}
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.content, headerBack && styles.memberContent]} keyboardShouldPersistTaps="handled">
        {onSkip ? (
          <Pressable accessibilityRole="button" style={styles.skip} onPress={onSkip}>
            <Text style={styles.backText}>Skip</Text>
          </Pressable>
        ) : null}
        {step != null && <Text style={styles.step}>Step {step} of {ONBOARDING_STEPS}</Text>}
        {!(headerBack && onBack) && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
        {hint ? <Text style={[styles.hint, headerBack && styles.memberHint]}>{hint}</Text> : null}
        {children}
        {!headerBack && actions}
      </ScrollView>
      {headerBack && actions}
    </KeyboardAvoidingView>
  );
}

// One tappable answer, with an optional line of detail and a small tag (like "Recommended")
export function OnboardingOption({ label, selected, onPress, compact, detail, badge, disabled }: {
  label: string; selected: boolean; onPress: () => void; compact?: boolean; detail?: string; badge?: string; disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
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

const createStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 18 },
  headerBack: { minWidth: 30, minHeight: 44, justifyContent: "center", alignItems: "flex-start" },
  headerTitle: { flex: 1, fontSize: 29, fontWeight: "800", color: c.forest },
  content: { flexGrow: 1, padding: 24, gap: 12 },
  memberContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20, gap: 12 },
  memberHint: { fontSize: 15, lineHeight: 21, marginBottom: 8 },
  memberActions: { marginTop: 0, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line },
  memberNext: { minHeight: 48, justifyContent: "center", padding: 10 },
  memberNextText: { fontSize: 14 },
  step: { fontSize: 13, fontWeight: "600", color: c.muted },
  title: { fontSize: 26, fontWeight: "800", color: c.forest },
  hint: { fontSize: 14, color: c.muted, marginBottom: 4 },
  option: { padding: 15, borderRadius: 21, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  chip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  selected: { borderColor: c.green, backgroundColor: c.pale },
  optionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  optionText: { fontSize: 16, fontWeight: "700", color: c.forest },
  badge: { fontSize: 12, fontWeight: "700", color: c.onPrimary, backgroundColor: c.primary, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  detail: { fontSize: 13, lineHeight: 19, color: c.muted, marginTop: 4 },
  actions: { marginTop: "auto", paddingTop: 16, gap: 4 },
  next: { alignItems: "center", padding: 16, borderRadius: 14, backgroundColor: c.primary },
  disabled: { opacity: 0.4 },
  nextText: { fontSize: 16, fontWeight: "700", color: c.onPrimary },
  back: { alignItems: "center", padding: 12 },
  skip: { alignSelf: "flex-end", paddingVertical: 8, paddingHorizontal: 4 },
  backText: { fontSize: 15, fontWeight: "600", color: c.green },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8, paddingTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.line },
  dotCurrent: { width: 20, backgroundColor: c.green },
});
