import { Pressable, StyleSheet, Text, View } from "react-native";
import { workoutColors as c } from "@/components/workout/palette";

export function ProgressSegments<T extends string | number>({ options, value, onChange, disabled, filled = false }: {
  options: readonly { label: string; value: T; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  return (
    <View style={[styles.segments, filled && styles.units]}>
      {options.map(option => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.accessibilityLabel}
            accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => onChange(option.value)}
            style={[styles.segment, selected && (filled ? styles.activeUnit : styles.activePeriod)]}>
            <Text style={[styles.segmentLabel, selected && (filled ? styles.onGreen : styles.onPaper)]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgressButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  segments: { flexDirection: "row", gap: 3, backgroundColor: c.pale, borderRadius: 13, padding: 4 },
  units: { backgroundColor: c.canvas, minWidth: 108 },
  segment: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 15, minHeight: 40, padding: 4 },
  activeUnit: { backgroundColor: c.green },
  activePeriod: { backgroundColor: c.paper },
  segmentLabel: { color: c.muted, fontSize: 15, fontWeight: "700", textAlign: "center" },
  onGreen: { color: c.paper },
  onPaper: { color: c.forest },
  button: { backgroundColor: c.green, minHeight: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", padding: 10 },
  buttonLabel: { color: c.paper, fontSize: 15, fontWeight: "700", textAlign: "center" },
  dimmed: { opacity: 0.65 },
});
