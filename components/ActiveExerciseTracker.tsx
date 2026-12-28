import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import StandaloneExerciseTracker from "./StandaloneExerciseTracker";
import { HELP_STATUS_DISPLAY } from "@/constants/helpRequests";
import { useHelpRequest } from "@/contexts/HelpRequestContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { machineAPI } from "@/services/machineAPI";
import { patchCachedMachine } from "@/services/resourceCache";
import { confirmAsync } from "@/utils/confirm";
import { toHelpRequestError } from "@/utils/helpRequestErrors";
import { emptySessionPrompt, sessionWillBeSaved } from "@/utils/workoutSession";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

interface SetRow {
  reps: string;
  weightLbs: string;
}

export default function ActiveExerciseTracker() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { currentSession, exerciseStartTime, restStartTime, startRest, endRest, checkOut } =
    useWorkout();
  const router = useRouter();
  const pathname = usePathname();
  const { activeRequest, callStaff } = useHelpRequest();
  const [callingStaff, setCallingStaff] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);

  // --- Restored State ---
  const [exerciseElapsed, setExerciseElapsed] = useState(0);
  const [restElapsed, setRestElapsed] = useState(0);
  const [setRows, setSetRows] = useState<SetRow[]>([{ reps: "", weightLbs: "" }]);
  const scrollRef = useRef<ScrollView>(null);

  // --- Logic: Self-Correcting Anchor Timers ---
  useEffect(() => {
    if (!exerciseStartTime) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setExerciseElapsed(Math.floor((now - exerciseStartTime) / 1000));
      setRestElapsed(restStartTime ? Math.floor((now - restStartTime) / 1000) : 0);
    }, 200);
    return () => clearInterval(interval);
  }, [exerciseStartTime, restStartTime]);

  // --- Logic: Set Management ---
  const updateRow = (index: number, field: keyof SetRow, value: string) => {
    setSetRows(prev => prev.map((row, i) => i === index ? { ...row, [field]: value } : row));
  };

  const addSet = () => {
    setSetRows(prev => [...prev, { reps: "", weightLbs: "" }]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };

  // --- Logic: Checkout & End Workout ---
  // The rows with reps or a weight entered; blank rows aren't sets
  const loggedSets = () =>
    setRows
      .map(r => ({
        reps: r.reps.trim() ? parseInt(r.reps, 10) : undefined,
        weightLbs: r.weightLbs.trim() ? parseFloat(r.weightLbs) : undefined,
      }))
      .filter(s => s.reps !== undefined || s.weightLbs !== undefined);

  const doEnd = async () => {
    if (!currentSession) return;

    const setDetails = loggedSets();

    try {
      // Every saved list shows the machine free right away, without waiting for the live update
      if (currentSession.machineCode) patchCachedMachine(await machineAPI.checkOut(currentSession.machineCode));
    } catch (e) {
      console.log("Checkout network error, continuing local flow");
    }

    const targetMuscleGroup = currentSession.muscleGroup;
    try {
      await checkOut(setDetails.length > 0 ? { setDetails } : undefined);
    } catch {
      setHelpError("Could not save on this device. Keep the workout open and retry.");
      return;
    }
    setSetRows([{ reps: "", weightLbs: "" }]);
    
    setTimeout(() => {
      router.replace(`/workout/exercises/${targetMuscleGroup}`);
    }, 0);
  };

  // An empty session isn't saved as a workout, so say so before ending it
  const handleEndPress = async () => {
    if (!currentSession) return;
    const willSave = sessionWillBeSaved(currentSession, Date.now(), loggedSets());
    const confirmed = await confirmAsync(
      willSave
        ? { title: "End Workout", message: "Are you sure?", confirmText: "End" }
        : emptySessionPrompt(currentSession),
    );
    if (confirmed) doEnd();
  };

  const handleToggleRest = () => {
    if (!currentSession) return;
    const now = Date.now();
    if (!restStartTime) {
      startRest(now);
    } else {
      endRest();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (!currentSession) return null;
  // Stays mounted (so entered sets survive) but out of the way on the screens it would cover:
  // the report form, the help request and the demo player
  if (pathname === "/report-issue" || pathname === "/help-request" || pathname === "/demo-player") return null;
  if (!currentSession.machineCode || currentSession.loggingMode) return <StandaloneExerciseTracker key={currentSession.clientSessionId} />;


  const handleHelp = async () => {
    if (activeRequest) {
      router.push("/help-request");
      return;
    }
    setCallingStaff(true);
    setHelpError(null);
    try {
      // machineId holds the QR code; the server ignores an exercise name that is really the code
      await callStaff({ equipmentCode: currentSession.machineCode || "", exerciseName: currentSession.exerciseName });
      router.push("/help-request");
    } catch (e) {
      const { message, alreadyOpen } = toHelpRequestError(e, "call");
      if (alreadyOpen) router.push("/help-request");
      else setHelpError(message);
    } finally {
      setCallingStaff(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="dumbbell" size={20} color={themeColors.green} />
        <Text style={styles.exerciseName} numberOfLines={1}>
          {currentSession.exerciseName}
        </Text>
        <TouchableOpacity
          style={styles.helpPill}
          onPress={handleHelp}
          disabled={callingStaff}
          accessibilityRole="button"
          accessibilityLabel={activeRequest ? "View your help request" : "Call staff for help"}
        >
          <MaterialCommunityIcons name="face-agent" size={14} color={themeColors.onPrimary} />
          <Text style={styles.helpPillText}>
            {activeRequest ? `Help: ${HELP_STATUS_DISPLAY[activeRequest.status].label}` : "Call staff"}
          </Text>
        </TouchableOpacity>
        {/* currentSession.machineCode holds the machine's QR code */}
        <TouchableOpacity
          style={styles.reportButton}
          onPress={() =>
            router.push({ pathname: "/report-issue", params: { code: currentSession.machineCode } })
          }
          accessibilityLabel="Report a problem with this machine"
        >
          <MaterialCommunityIcons name="alert-circle-outline" size={15} color={themeColors.error} />
          <Text style={styles.reportButtonText}>Report</Text>
        </TouchableOpacity>
      </View>
      {helpError && <Text style={styles.helpError}>{helpError}</Text>}

      <View style={styles.timers}>
        <View style={styles.timerSection}>
          <Text style={styles.timerLabel}>Exercise Time</Text>
          <Text style={styles.timerValue}>{formatTime(exerciseElapsed)}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.timerSection}>
          <Text style={styles.timerLabel}>Rest Time</Text>
          <Text style={styles.timerValue}>{formatTime(restElapsed)}</Text>
        </View>
      </View>

      {/* Restored: Set Input Table */}
      <View style={styles.setsContainer}>
        <View style={styles.setHeaderRow}>
          <Text style={[styles.colHeader, styles.colSet]} />
          <Text style={[styles.colHeader, styles.colReps]}>Reps</Text>
          <Text style={[styles.colHeader, styles.colWeight]}>Weight (lbs)</Text>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.setScroll}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
        >
          {setRows.map((row, index) => (
            <View key={index} style={styles.setRow}>
              <Text style={styles.setLabel}>Set {index + 1}</Text>
              <TextInput
                style={[styles.setInput, styles.colReps]}
                value={row.reps}
                onChangeText={v => updateRow(index, "reps", v)}
                keyboardType="numeric"
                placeholder="—"
                placeholderTextColor={themeColors.muted}
              />
              <TextInput
                style={[styles.setInput, styles.colWeight]}
                value={row.weightLbs}
                onChangeText={v => updateRow(index, "weightLbs", v)}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={themeColors.muted}
              />
            </View>
          ))}
        </ScrollView>

        <TouchableOpacity style={styles.addSetButton} onPress={addSet}>
          <MaterialCommunityIcons name="plus" size={16} color={themeColors.green} />
          <Text style={styles.addSetText}>Add Set</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.buttons}>
        <TouchableOpacity 
          style={!restStartTime ? styles.restButton : styles.resumeButton} 
          onPress={handleToggleRest}
        >
          <MaterialCommunityIcons name={!restStartTime ? "pause" : "play"} size={16} color={themeColors.onPrimary} />
          <Text style={styles.buttonText}>{!restStartTime ? "Start Rest" : "End Rest"}</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.endButton} onPress={handleEndPress}>
          <MaterialCommunityIcons name="stop" size={16} color={themeColors.onError} />
          <Text style={styles.endButtonText}>End Workout</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: themeColors.hero, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 15, borderTopWidth: 3, borderColor: themeColors.primary, elevation: 8,
  },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 12, gap: 8 },
  exerciseName: { flex: 1, fontSize: 18, fontWeight: "700", color: themeColors.green },
  reportButton: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: "auto", paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: themeColors.error },
  reportButtonText: { color: themeColors.error, fontSize: 12, fontWeight: "800" },
  helpPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: themeColors.primary, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 10 },
  helpPillText: { color: themeColors.onPrimary, fontWeight: "800", fontSize: 12 },
  helpError: { color: themeColors.error, fontSize: 12, marginTop: -6, marginBottom: 8 },
  timers: { flexDirection: "row", justifyContent: "space-around", marginBottom: 12 },
  timerSection: { alignItems: "center", flex: 1 },
  timerLabel: { fontSize: 12, color: themeColors.muted },
  timerValue: { fontSize: 24, fontWeight: "900", color: themeColors.green },
  divider: { width: 1, backgroundColor: themeColors.hero, marginHorizontal: 10 },
  setsContainer: {
    backgroundColor: themeColors.hero, borderRadius: 12, borderWidth: 1, borderColor: themeColors.hero,
    marginBottom: 12, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4,
  },
  setHeaderRow: { flexDirection: "row", marginBottom: 4 },
  colHeader: { fontSize: 10, color: themeColors.muted, fontWeight: "600", textAlign: "center" },
  setScroll: { maxHeight: 140 },
  setRow: { flexDirection: "row", alignItems: "center", paddingVertical: 5, borderTopWidth: 1, borderTopColor: themeColors.hero },
  setLabel: { color: themeColors.muted, fontSize: 12, width: 44 },
  setInput: { color: themeColors.green, fontSize: 16, fontWeight: "700", textAlign: "center", flex: 1 },
  colSet: { width: 44 }, colReps: { flex: 1 }, colWeight: { flex: 1.5 },
  addSetButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: themeColors.hero },
  addSetText: { color: themeColors.green, fontSize: 13, fontWeight: "700" },
  buttons: { flexDirection: "row", justifyContent: "center", gap: 10 },
  restButton: { flexDirection: "row", backgroundColor: themeColors.primary, padding: 10, borderRadius: 10, alignItems: "center", gap: 6 },
  resumeButton: { flexDirection: "row", backgroundColor: themeColors.primary, padding: 10, borderRadius: 10, alignItems: "center", gap: 6 },
  buttonText: { color: themeColors.onPrimary, fontWeight: "900" },
  endButton: { flexDirection: "row", backgroundColor: themeColors.error, padding: 10, borderRadius: 10, alignItems: "center", gap: 6 },
  endButtonText: { color: themeColors.onError, fontWeight: "900" },
}));