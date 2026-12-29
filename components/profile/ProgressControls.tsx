import { useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { Pressable, StyleSheet, Text, View } from "react-native";


export function ProgressSegments<T extends string | number>({ options, value, onChange, disabled, filled = false }: {
  options: readonly { label: string; value: T; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);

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
  const styles = useThemedStyles(createStyles);

  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  segments: { flexDirection: "row", gap: 3, backgroundColor: themeColors.pale, borderRadius: 13, padding: 4 },
  units: { backgroundColor: themeColors.canvas, minWidth: 108 },
  segment: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 15, minHeight: 40, padding: 4 },
  activeUnit: { backgroundColor: themeColors.primary },
  activePeriod: { backgroundColor: themeColors.paper },
  segmentLabel: { color: themeColors.muted, fontSize: 15, fontWeight: "700", textAlign: "center" },
  onGreen: { color: themeColors.onPrimary },
  onPaper: { color: themeColors.forest },
  button: { backgroundColor: themeColors.primary, minHeight: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", padding: 10 },
  buttonLabel: { color: themeColors.onPrimary, fontSize: 15, fontWeight: "700", textAlign: "center" },
  dimmed: { opacity: 0.65 },
}));
