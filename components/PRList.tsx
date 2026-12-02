import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { workoutColors as c } from "@/components/workout/palette";
import { PersonalRecord } from "@/services/sessionAPI";

interface PRListProps {
  records: PersonalRecord[];
  limit?: number;
}

export default function PRList({ records, limit = 5 }: PRListProps) {
  const router = useRouter();
  const displayed = records.slice(0, limit);

  if (displayed.length === 0) {
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>Personal records</Text>
        <Text style={styles.empty}>Complete workouts with weights to see PRs</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Personal records</Text>
      {displayed.map((pr, idx) => (
        <Pressable
          key={pr.exerciseName}
          accessibilityRole="button"
          style={[styles.row, idx < displayed.length - 1 && styles.rowBorder]}
          onPress={() =>
            router.push({ pathname: "/progress/[exercise]", params: { exercise: pr.exerciseName } })
          }
        >
          <View style={styles.rankBadge}>
            <Text style={styles.rankText}>{idx + 1}</Text>
          </View>
          <View style={styles.info}>
            <Text style={styles.exerciseName}>{pr.exerciseName}</Text>
          </View>
          <View style={styles.weightSection}>
            <Text style={styles.weight}>{pr.maxWeightLbs}</Text>
            <Text style={styles.weightUnit}>lbs</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={c.muted} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: c.paper,
    borderRadius: 21,
    padding: 16,
    borderWidth: 1,
    borderColor: c.line,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: c.forest,
    marginBottom: 12,
  },
  empty: {
    fontSize: 14,
    color: c.muted,
    paddingBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 49,
    paddingVertical: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 21,
    backgroundColor: c.pale,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  rankText: {
    fontSize: 13,
    fontWeight: "700",
    color: c.green,
  },
  info: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: "600",
    color: c.forest,
  },
  weightSection: {
    flexDirection: "row",
    alignItems: "baseline",
    marginRight: 8,
  },
  weight: {
    fontSize: 18,
    fontWeight: "800",
    color: c.green,
  },
  weightUnit: {
    fontSize: 12,
    fontWeight: "600",
    color: c.muted,
    marginLeft: 2,
  },
});
