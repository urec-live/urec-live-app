import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";

import { StyleSheet, Text, View } from "react-native";

interface StatsCardProps {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  value: string | number;
  subtitle?: string;
  color?: string;
}

export default function StatsCard({ icon, label, value, subtitle, color }: StatsCardProps) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.card}>
      <View style={styles.icon}><MaterialCommunityIcons name={icon} size={18} color={color ?? themeColors.green} /></View>
      <Text style={styles.value}>{value}{subtitle && <Text style={styles.subtitle}> {subtitle}</Text>}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  card: { backgroundColor: themeColors.paper, borderRadius: 21, borderColor: themeColors.line, borderWidth: 1,
    flexGrow: 1, flexBasis: 94, padding: 12, gap: 5 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: themeColors.pale },
  value: { color: themeColors.forest, fontSize: 21, fontWeight: "800", fontVariant: ["tabular-nums"] },
  label: { color: themeColors.muted, fontSize: 12, fontWeight: "600" },
  subtitle: { color: themeColors.muted, fontSize: 11, fontWeight: "600" },
}));
