import { useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { OUT_OF_ORDER_COLOR } from "@/constants/machineStatus";

const LEGEND_ITEMS = [
  { color: "#4CAF50", label: "Available" },
  { color: "#FF5722", label: "In Use" },
  { color: "#FF9800", label: "Reserved" },
  { color: OUT_OF_ORDER_COLOR, label: "Out of Order" },
];

export default function MapLegend() {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container}>
      {LEGEND_ITEMS.map((item) => (
        <View key={item.label} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: c.paper,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.line,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: c.muted,
  },
});
