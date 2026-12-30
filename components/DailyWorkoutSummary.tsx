import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useWorkout, SetDetail } from "../contexts/WorkoutContext";
import WeeklyWorkoutGoal from "./WeeklyWorkoutGoal";

export default function DailyWorkoutSummary() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { todayWorkouts } = useWorkout();
  const [modalVisible, setModalVisible] = useState(false);

  // Count unique muscle groups
  const muscleGroups = new Set(todayWorkouts.map((w) => w.muscleGroup));
  const exerciseCount = todayWorkouts.length;
  const muscleGroupCount = muscleGroups.size;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const formatDuration = (startTime: number, endTime?: number) => {
    if (!endTime) return "In Progress";
    const seconds = Math.floor((endTime - startTime) / 1000);
    return formatTime(seconds);
  };

  if (exerciseCount === 0) return null;

  return (
    <>
      <TouchableOpacity
        style={styles.container}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="trophy" size={18} color={themeColors.green} />
        <Text style={styles.text}>
          {exerciseCount} exercise{exerciseCount !== 1 ? "s" : ""} • {muscleGroupCount}{" "}
          muscle group{muscleGroupCount !== 1 ? "s" : ""}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={themeColors.green} />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <MaterialCommunityIcons name="trophy" size={24} color={themeColors.green} />
                <Text style={styles.modalTitle}>Today&apos;s Workouts</Text>
              </View>
              <Pressable onPress={() => setModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={24} color={themeColors.green} />
              </Pressable>
            </View>

            <View style={styles.modalSummary}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{exerciseCount}</Text>
                <Text style={styles.summaryLabel}>
                  Exercise{exerciseCount !== 1 ? "s" : ""}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{muscleGroupCount}</Text>
                <Text style={styles.summaryLabel}>
                  Muscle Group{muscleGroupCount !== 1 ? "s" : ""}
                </Text>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.workoutList}>
              {modalVisible && <WeeklyWorkoutGoal editable={false} />}
              {todayWorkouts.map((workout, index) => (
                <View key={index} style={styles.workoutCard}>
                  <View style={styles.workoutHeader}>
                    <MaterialCommunityIcons
                      name="dumbbell"
                      size={20}
                      color={themeColors.green}
                    />
                    <Text style={styles.exerciseName}>{workout.exerciseName}</Text>
                  </View>
                  <View style={styles.workoutDetails}>
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons
                        name="weight-lifter"
                        size={16}
                        color={themeColors.muted}
                      />
                      <Text style={styles.detailText}>{workout.machineCode}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons
                        name="arm-flex"
                        size={16}
                        color={themeColors.muted}
                      />
                      <Text style={styles.detailText}>{workout.muscleGroup}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons name="timer" size={16} color={themeColors.green} />
                      <Text style={styles.durationText}>
                        {formatDuration(workout.startTime, workout.endTime)}
                      </Text>
                    </View>

                    {workout.setDetails && workout.setDetails.length > 0 && (
                      <View style={styles.setTable}>
                        {/* Header */}
                        <View style={styles.setTableHeader}>
                          <Text style={[styles.setCell, styles.setCellLabel]}>Set</Text>
                          <Text style={[styles.setCell, styles.setCellValue]}>Reps</Text>
                          <Text style={[styles.setCell, styles.setCellValue]}>Weight</Text>
                        </View>
                        {workout.setDetails.map((s: SetDetail, si: number) => (
                          <View key={si} style={styles.setTableRow}>
                            <Text style={[styles.setCell, styles.setCellLabel]}>{si + 1}</Text>
                            <Text style={[styles.setCell, styles.setCellValue]}>
                              {s.durationSeconds !== undefined ? `${s.durationSeconds} sec` : s.reps !== undefined ? `${s.reps} reps` : "—"}
                            </Text>
                            <Text style={[styles.setCell, styles.setCellValue]}>
                              {s.distanceMeters !== undefined ? `${s.distanceMeters} m` : s.weightLbs !== undefined ? `${s.weightLbs} lbs` : "—"}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </ScrollView>

            <Pressable
              style={styles.closeButton}
              onPress={() => setModalVisible(false)}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: {
    backgroundColor: themeColors.pale,
    borderRadius: 15,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: themeColors.line,
    margin: 10,
  },
  text: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.green,
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    justifyContent: "center",
    padding: 20,
  },
  modalContainer: {
    backgroundColor: themeColors.hero,
    borderRadius: 20,
    padding: 20,
    maxHeight: "80%",
    borderWidth: 2,
    borderColor: themeColors.green,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.forest,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: themeColors.green,
  },
  modalSummary: {
    flexDirection: "row",
    justifyContent: "space-around",
    padding: 15,
    backgroundColor: themeColors.hero,
    borderRadius: 15,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  summaryItem: {
    alignItems: "center",
    flex: 1,
  },
  summaryValue: {
    fontSize: 28,
    fontWeight: "900",
    color: themeColors.green,
    marginBottom: 5,
  },
  summaryLabel: {
    fontSize: 12,
    color: themeColors.muted,
    textAlign: "center",
  },
  divider: {
    width: 1,
    backgroundColor: themeColors.hero,
    marginHorizontal: 15,
  },
  workoutList: {
    maxHeight: 300,
  },
  workoutCard: {
    backgroundColor: themeColors.hero,
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: themeColors.primary,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  workoutHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  exerciseName: {
    fontSize: 18,
    fontWeight: "700",
    color: themeColors.green,
  },
  workoutDetails: {
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailText: {
    fontSize: 14,
    color: themeColors.muted,
  },
  durationText: {
    fontSize: 14,
    color: themeColors.green,
    fontWeight: "600",
  },
  setTable: {
    marginTop: 10,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: themeColors.hero,
  },
  setTableHeader: {
    flexDirection: "row",
    backgroundColor: themeColors.hero,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  setTableRow: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: themeColors.hero,
  },
  setCell: {
    fontSize: 13,
  },
  setCellLabel: {
    width: 36,
    color: themeColors.muted,
    fontWeight: "600",
  },
  setCellValue: {
    flex: 1,
    color: themeColors.green,
    fontWeight: "600",
    textAlign: "center",
  },
  closeButton: {
    backgroundColor: themeColors.primary,
    borderWidth: 2,
    borderColor: themeColors.green,
    borderRadius: 12,
    padding: 15,
    alignItems: "center",
    marginTop: 15,
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: themeColors.green,
  },
}));
