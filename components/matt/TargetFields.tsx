import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { CoachingTargets, PlanSetTarget } from "@/services/planAPI";

export function plannedSetTargets(value: CoachingTargets): PlanSetTarget[] {
  return value.setTargets ?? Array.from({ length: value.plannedSets ?? 1 }, () => ({
    reps: value.plannedReps,
    weightLbs: value.weightLbs,
  }));
}

export function TargetFields({
  value,
  onChange,
}: {
  value: CoachingTargets;
  onChange: (patch: CoachingTargets) => void;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const sets = plannedSetTargets(value);
  const update = (setTargets: PlanSetTarget[]) => onChange({
    setTargets,
    plannedSets: setTargets.length,
    plannedReps: setTargets[0]?.reps,
    weightLbs: setTargets[0]?.weightLbs,
  });
  const edit = (index: number, patch: PlanSetTarget) =>
    update(sets.map((set, i) => i === index ? { ...set, ...patch } : set));

  return (
    <View style={styles.sets}>
      <View style={styles.row}>
        <Text style={[styles.label, styles.number]}>Set</Text>
        <Text style={[styles.label, styles.field]}>Reps</Text>
        <Text style={[styles.label, styles.field]}>Load (lb)</Text>
        <View style={styles.remove} />
      </View>
      {sets.map((set, index) => (
        <View key={index} style={styles.row}>
          <Text style={[styles.label, styles.number]}>{index + 1}</Text>
          <View style={styles.field}>
            <TargetInput label={`Set ${index + 1} reps`} value={set.reps} min={1} max={1000}
              onChange={(reps) => edit(index, { reps })} />
          </View>
          <View style={styles.field}>
            <TargetInput label={`Set ${index + 1} load in pounds`} value={set.weightLbs} max={5000} decimal
              onChange={(weightLbs) => edit(index, { weightLbs })} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove set ${index + 1}`}
            disabled={sets.length === 1} style={styles.remove}
            onPress={() => update(sets.filter((_, i) => i !== index))}>
            {sets.length > 1 && <MaterialCommunityIcons name="minus-circle-outline" size={20} color={themeColors.error} />}
          </Pressable>
        </View>
      ))}
      <Pressable accessibilityRole="button" disabled={sets.length >= 100}
        style={[styles.add, sets.length >= 100 && { opacity: 0.5 }]}
        onPress={() => update([...sets, { ...sets[sets.length - 1] }])}>
        <MaterialCommunityIcons name="plus" size={18} color={themeColors.green} />
        <Text style={styles.addText}>Add Set</Text>
      </Pressable>
    </View>
  );
}

export function TargetInput({
  label, value, min = 0, max, decimal = false, placeholder = "—", editable = true, onChange,
}: {
  label: string;
  value?: number | null;
  min?: number;
  max: number;
  decimal?: boolean;
  placeholder?: string;
  // False shows the value without letting it change (Today's workout before Start and after Finish)
  editable?: boolean;
  onChange: (n: number | null) => void;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      accessibilityLabel={label}
      editable={editable}
      placeholder={placeholder}
      placeholderTextColor={themeColors.muted}
      keyboardType={decimal ? "decimal-pad" : "number-pad"}
      style={styles.input}
      value={draft ?? (value == null ? "" : String(value))}
      onBlur={() => setDraft(null)}
      onChangeText={(input) => {
        const text = decimal ? input.replace(",", ".") : input;
        if (!(decimal ? /^\d*(\.\d{0,2})?$/ : /^\d*$/).test(text) || Number(text) > max) return;
        setDraft(input);
        onChange(text && text !== "." && Number(text) >= min ? Number(text) : null);
      }}
    />
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  sets: { gap: 6, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontSize: 13, color: themeColors.muted },
  number: { width: 32, textAlign: "center" },
  field: { flex: 1 },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 44, backgroundColor: themeColors.pale, borderRadius: 9, paddingHorizontal: 10, color: themeColors.forest },
  add: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 9, backgroundColor: themeColors.pale },
  addText: { color: themeColors.green, fontWeight: "700" },
}));
