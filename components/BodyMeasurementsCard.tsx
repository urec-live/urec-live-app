import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import { ProgressButton, ProgressSegments } from "@/components/profile/ProgressControls";

import { useBodyMeasurements } from "@/hooks/useBodyMeasurements";
import { BodyMeasurements, saveMeasurements, validateMeasurements } from "@/services/bodyMeasurements";

export default function BodyMeasurementsCard({ username, hideTitle = false }: { username: string; hideTitle?: boolean }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { data, loading, error, refresh } = useBodyMeasurements(username);
  return (
    <View style={styles.content}>
      {!hideTitle && <Text style={styles.title}>Body measurements</Text>}
      <View style={styles.notice}>
        <Text style={styles.title}>Optional, and personal to you</Text>
        <Text style={styles.description}>Weight helps estimate calories burned. Height is saved for future calculations.</Text>
      </View>
      {data ? <MeasurementsForm key={username} username={username} initial={data} />
        : loading ? <ActivityIndicator accessibilityLabel="Loading measurements" color={themeColors.green} />
        : error ? (
          <View style={styles.feedback}>
            <Text accessibilityRole="alert" style={styles.error}>Couldn’t load your measurements.</Text>
            <ProgressButton label="Try again" onPress={refresh} />
          </View>
        ) : null}
      <View style={styles.privacy}>
        <MaterialCommunityIcons name="lock-outline" size={17} color={themeColors.muted} />
        <Text style={styles.description}>Saved privately to your account.</Text>
      </View>
    </View>
  );
}

function formatInput(value: number | null, unitFactor: number): string {
  if (value == null) return "";
  return unitFactor === 1 ? String(value) : String(Number((value / unitFactor).toFixed(2)));
}

function MeasurementsForm({ username, initial }: { username: string; initial: BodyMeasurements }) {
  const styles = useThemedStyles(createStyles);

  const [weightDraft, setWeight] = useState<string | null>(null);
  const [heightDraft, setHeight] = useState<string | null>(null);
  const [weightUnit, setWeightUnit] = useState<"kg" | "lb">("kg");
  const [heightUnit, setHeightUnit] = useState<"cm" | "in">("cm");
  const weight = weightDraft ?? formatInput(initial.weightKg, weightUnit === "lb" ? 0.45359237 : 1);
  const height = heightDraft ?? formatInput(initial.heightCm, heightUnit === "in" ? 2.54 : 1);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const edit = (setter: (value: string) => void, value: string) => { setter(value); setMessage(""); setError(""); };
  const parse = (value: string) => value.trim() ? Number(value.trim().replace(",", ".")) : null;
  const switchUnit = (kind: "weight" | "height") => {
    const value = parse(kind === "weight" ? weight : height);
    if (value != null && !Number.isFinite(value)) { setError("Enter a number or clear the field before changing units."); return; }
    if (kind === "weight") {
      if (weightDraft != null && value != null) setWeight(String(Number((weightUnit === "kg" ? value / 0.45359237 : value * 0.45359237).toFixed(2))));
      setWeightUnit(weightUnit === "kg" ? "lb" : "kg");
    } else {
      if (heightDraft != null && value != null) setHeight(String(Number((heightUnit === "cm" ? value / 2.54 : value * 2.54).toFixed(2))));
      setHeightUnit(heightUnit === "cm" ? "in" : "cm");
    }
    setMessage(""); setError("");
  };
  const save = async () => {
    if (saving) return;
    Keyboard.dismiss();
    const w = parse(weight), h = parse(height);
    const value = { weightKg: weightDraft == null ? initial.weightKg : w == null ? null : w * (weightUnit === "lb" ? 0.45359237 : 1), heightCm: heightDraft == null ? initial.heightCm : h == null ? null : h * (heightUnit === "in" ? 2.54 : 1) };
    const validation = validateMeasurements(value);
    if (validation) { setError(validation); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      await saveMeasurements(username, value);
      setWeight(null);
      setHeight(null);
      setMessage("Measurements saved.");
    }
    catch { setError("Couldn’t save your measurements. Your entries are still here; try again."); }
    finally { setSaving(false); }
  };
  return (
    <>
      <View style={styles.fields}>
        <MeasurementField label="Weight" value={weight} unit={weightUnit} units={["kg", "lb"]}
          placeholder={weightUnit === "kg" ? "e.g. 70" : "e.g. 154"} disabled={saving}
          onEdit={value => edit(setWeight, value)} onSwitch={() => switchUnit("weight")} />
        <MeasurementField label="Height" value={height} unit={heightUnit} units={["cm", "in"]}
          placeholder={heightUnit === "cm" ? "e.g. 175" : "e.g. 69"} disabled={saving}
          onEdit={value => edit(setHeight, value)} onSwitch={() => switchUnit("height")} />
      </View>
      <ProgressButton label={saving ? "Saving…" : "Save measurements"} disabled={saving} onPress={() => void save()} />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.success}>{message}</Text>}
      <Text style={styles.description}>Each save records today’s weight. Saving again on the same day updates that entry.</Text>
      <Text style={styles.description}>Clear a field and save to remove that measurement. Dated weigh-ins remain in your progress history.</Text>
    </>
  );
}

function MeasurementField({ label, value, unit, units, placeholder, disabled, onEdit, onSwitch }: {
  label: string;
  value: string;
  unit: string;
  units: readonly string[];
  placeholder: string;
  disabled: boolean;
  onEdit: (value: string) => void;
  onSwitch: () => void;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.field}>
      <View style={styles.fieldHeader}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.unitControl}>
          <ProgressSegments options={units.map(option => ({ label: option, value: option, accessibilityLabel: `Use ${option}` }))}
            value={unit} onChange={option => { if (option !== unit) onSwitch(); }} disabled={disabled} filled />
        </View>
      </View>
      <View style={styles.inputBox}>
        <TextInput accessibilityLabel={`${label} (${unit})`} value={value} onChangeText={onEdit}
          keyboardType="decimal-pad" editable={!disabled} placeholder={placeholder} placeholderTextColor={themeColors.muted}
          style={[styles.input, !value && styles.inputEmpty]} />
        <Text style={styles.suffix} accessible={false}>{unit}</Text>
      </View>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  content: { gap: 24 },
  notice: { borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.pale, borderRadius: 21, padding: 16, gap: 10 },
  title: { color: themeColors.forest, fontSize: 16, fontWeight: "700" },
  description: { flexShrink: 1, color: themeColors.muted, fontSize: 13, lineHeight: 19 },
  fields: { backgroundColor: themeColors.paper, borderRadius: 21, borderWidth: 1, borderColor: themeColors.line, padding: 17, gap: 20 },
  field: { gap: 14 },
  fieldHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 15, fontWeight: "700", color: themeColors.forest },
  unitControl: { width: 108 },
  inputBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: themeColors.line,
    borderRadius: 12, paddingRight: 23, backgroundColor: themeColors.canvas },
  input: { flex: 1, minHeight: 47, paddingHorizontal: 14, paddingVertical: 10, fontSize: 24, color: themeColors.forest },
  inputEmpty: { fontSize: 16 },
  suffix: { color: themeColors.muted, fontSize: 13, fontWeight: "600" },
  feedback: { gap: 10 },
  error: { color: themeColors.error, fontSize: 13, lineHeight: 19 },
  success: { color: themeColors.green, fontSize: 13 },
  privacy: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 5 },
}));
