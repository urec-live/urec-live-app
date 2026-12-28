import { useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import {
  OUT_OF_ORDER_COLOR,
  OUT_OF_ORDER_STATUS,
} from "@/constants/machineStatus";

interface EquipmentMarkerProps {
  x: number;
  y: number;
  status: string;
  name: string;
  label?: string | null;
  dimmed?: boolean;
  highlighted?: boolean;
  onPress: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  available: "#4CAF50",
  "in use": "#FF5722",
  reserved: "#FF9800",
  [OUT_OF_ORDER_STATUS.toLowerCase()]: OUT_OF_ORDER_COLOR,
  "no live status": "#57718B", // local map layout copies, which aren't real machines
};

export function markerColor(status: string): string {
  return STATUS_COLORS[status.trim().toLowerCase()] || "#9E9E9E";
}

export default function EquipmentMarker({
  x,
  y,
  status,
  name,
  label,
  dimmed = false,
  highlighted = false,
  onPress,
}: EquipmentMarkerProps) {
  const styles = useThemedStyles(createStyles);

  const color = markerColor(status);
  const markerScale = highlighted ? 1.4 : 1;

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={onPress}
      style={[
        styles.container,
        {
          left: x - 22,
          top: y - 22,
          opacity: dimmed ? 0.15 : 1,
          transform: [{ scale: markerScale }],
        },
      ]}
    >
      {/* Outer glow ring */}
      <View style={[styles.outerRing, { backgroundColor: color }]} />
      {/* Inner solid dot */}
      <View style={[styles.innerDot, { backgroundColor: color }]} />
      {/* Label */}
      <Text
        style={[
          styles.label,
          dimmed && styles.labelDimmed,
          highlighted && styles.labelHighlighted,
        ]}
        numberOfLines={1}
      >
        {label || name.substring(0, 10)}
      </Text>
    </TouchableOpacity>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  container: {
    position: "absolute",
    alignItems: "center",
    width: 80,
    zIndex: 10,
    elevation: 10,
  },
  outerRing: {
    position: "absolute",
    top: 0,
    left: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    opacity: 0.25,
  },
  innerDot: {
    marginTop: 9,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  label: {
    fontSize: 10,
    fontWeight: "700",
    color: c.forest,
    textAlign: "center",
    marginTop: 2,
    backgroundColor: c.paper,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden",
  },
  labelDimmed: {
    color: c.muted,
  },
  labelHighlighted: {
    backgroundColor: c.forest,
    color: "#fff",
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
});
