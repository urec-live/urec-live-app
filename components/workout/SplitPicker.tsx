import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import OnboardingFrame, { OnboardingOption } from "@/components/onboarding/OnboardingFrame";
import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { RECOMMENDED_SPLIT, searchSplits, type SplitId } from "@/services/splits";

export default function SplitPicker({ step, onSelect, onBack, onSkip }: {
  step?: number;
  onSelect: (split: SplitId) => void;
  onBack?: () => void;
  onSkip?: () => void;
}) {
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  const isOnboarding = step != null;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SplitId | null>(isOnboarding ? RECOMMENDED_SPLIT : null);
  const splits = searchSplits(query);

  return (
    <OnboardingFrame headerBack={!isOnboarding} step={step} title={isOnboarding ? "Choose your split" : "Add a split"}
      hint={isOnboarding ? "We recommend Push Pull Legs to start. You can change your plan any time."
        : "Choose a split to preview an editable weekly plan. Finalize adds it to your Workout Splits, and your current split stays until you switch."}
      nextLabel={isOnboarding ? "Next" : "Preview weekly draft"} nextDisabled={selected === null}
      onNext={() => { if (selected) onSelect(selected); }} onBack={onBack} onSkip={onSkip}>
      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={20} color={c.muted} />
        <TextInput accessibilityLabel="Search splits" placeholder="Search splits" placeholderTextColor={c.muted}
          value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" style={styles.input} />
      </View>
      {splits.map(split => (
        <OnboardingOption key={split.id} label={split.name} detail={split.detail}
          badge={isOnboarding && split.id === RECOMMENDED_SPLIT ? "Recommended" : undefined}
          selected={selected === split.id} onPress={() => setSelected(split.id)} />
      ))}
      {splits.length === 0 ? <Text style={styles.empty}>No splits match “{query.trim()}”.</Text> : null}
    </OnboardingFrame>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  input: { flex: 1, paddingVertical: 12, fontSize: 16, color: c.forest },
  empty: { fontSize: 14, color: c.muted, textAlign: "center", paddingVertical: 12 },
});
