import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TodayGoalItem } from "@/services/planAPI";

interface TodayGoalCardProps {
  item: TodayGoalItem;
}

export default function TodayGoalCard({ item }: TodayGoalCardProps) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const progress = Math.min(item.completedCount / item.targetCount, 1);
  const progressPercent = Math.round(progress * 100);

  const handlePress = () => {
    if (item.exerciseId) {
      router.push({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: item.exerciseId } });
      return;
    }
    router.push(`/workout/exercises/${encodeURIComponent(item.muscleGroup)}` as any);
  };

  return (
    <Pressable style={[styles.card, item.completed && styles.cardCompleted]} onPress={handlePress}>
      <View style={styles.row}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name={item.completed ? "check-circle" : "target"}
            size={24}
            color={item.completed ? themeColors.green : "#FF9800"}
          />
        </View>
        <View style={styles.info}>
          <Text style={[styles.muscleGroup, item.completed && styles.textCompleted]}>
            {item.exerciseName || item.muscleGroup}
          </Text>
          <Text style={styles.progress}>
            {item.completedCount}/{item.targetCount} {item.exerciseId ? "completed workouts" : "exercises"}
          </Text>
        </View>
        <View style={styles.progressBar}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progressPercent}%`,
                  backgroundColor: item.completed ? themeColors.green : "#FF9800",
                },
              ]}
            />
          </View>
          <Text style={styles.progressText}>{progressPercent}%</Text>
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  card: {
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: themeColors.line,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  cardCompleted: {
    borderColor: themeColors.line,
    backgroundColor: themeColors.paper,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconContainer: {
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  muscleGroup: {
    fontSize: 16,
    fontWeight: "700",
    color: themeColors.forest,
  },
  textCompleted: {
    color: themeColors.green,
  },
  progress: {
    fontSize: 13,
    color: themeColors.muted,
    marginTop: 2,
  },
  progressBar: {
    alignItems: "flex-end",
    width: 70,
  },
  progressTrack: {
    width: 60,
    height: 6,
    backgroundColor: themeColors.line,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  progressText: {
    fontSize: 11,
    color: themeColors.muted,
    marginTop: 3,
  },
}));
