import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";

import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";

// The Edit toggle left of Matt: a pencil, pale while off (like the Matt button) and filled green while on.
// What editing shows is up to the screen (Today's workout: the swap icon, the tools that change the
// workout, and Sync once something changed). Screen readers still hear "Edit", from the label.
export default function EditToggle({ on, onToggle, disabled }: {
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Edit"
      accessibilityHint="Shows the tools that change this workout"
      accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={onToggle}
      style={({ pressed }) => [s.toggle, on && s.on, (pressed || disabled) && s.faded]}>
      <MaterialCommunityIcons name="pencil" size={22} color={on ? c.onPrimary : c.green} />
    </Pressable>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  // A 44-point square, as tall and round as the Matt button beside it. Without the word it's 20 points
  // narrower than before, which leaves more room for the timer's buttons on the same line.
  toggle: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: c.pale },
  on: { backgroundColor: c.primary },
  faded: { opacity: 0.45 },
});
