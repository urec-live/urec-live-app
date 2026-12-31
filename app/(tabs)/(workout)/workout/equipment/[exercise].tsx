import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useAuth } from "@/contexts/AuthContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchFloorPlans, fetchHistory, STALE_MS } from "@/services/cachedResources";
import { machineAPI, MachineDto } from "@/services/machineAPI";
import { patchCachedMachine } from "@/services/resourceCache";
import { confirmAsync } from "@/utils/confirm";
import { emptySessionPrompt, sessionWillBeSaved } from "@/utils/workoutSession";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import MapModal from "@/components/MapModal";
import { LIVE_AVAILABILITY_ENABLED, isOutOfOrder, OUT_OF_ORDER_COLOR, OUT_OF_ORDER_ICON } from "@/constants/machineStatus";

export default function EquipmentAvailability() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { exercise, muscle, exerciseId, loggingMode } = useLocalSearchParams();
  const name = (exercise as string) || "Bench Press";
  const muscleGroup = (muscle as string) || "Chest";
  const router = useRouter();

  const { checkIn, checkOut, currentSession } = useWorkout();
  const { user } = useAuth();

  // Usually saved already by the muscle group screen; live updates keep the statuses current
  const {
    data: machinesData,
    loading,
    refreshing,
    refresh,
  } = useCachedResource<MachineDto[]>(cacheKeys.machinesFor(name), () => machineAPI.getByExercise(name), {
    live: true,
    staleTime: STALE_MS.live,
  });
  const machines = machinesData ?? [];
  // Only for Locate, so it loads on its own and never holds up the list
  const { data: floorsData } = useCachedResource(cacheKeys.floorPlans, fetchFloorPlans, {
    live: true,
    staleTime: STALE_MS.live,
  });
  const floors = floorsData ?? [];

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/workout/library");
  };

  const [selected, setSelected] = useState<MachineDto | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [isResting, setIsResting] = useState(false);

  // History modal state: the History tab's saved sessions, fetched only if the modal opens first
  const [historyVisible, setHistoryVisible] = useState(false);
  const { data: history, loading: historyLoading } = useCachedResource(
    historyVisible && user ? cacheKeys.user(user.username, "history") : null,
    fetchHistory,
    { staleTime: STALE_MS.user },
  );
  const recentSessions = useMemo(
    () => (history ?? []).filter((s) => s.exerciseName?.toLowerCase() === name.toLowerCase()).slice(0, 3),
    [history, name],
  );

  // Map modal state
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [locateTarget, setLocateTarget] = useState<MachineDto | null>(null);

  // Workout details modal state
  const [workoutDetailsVisible, setWorkoutDetailsVisible] = useState(false);
  const [pendingStopCode, setPendingStopCode] = useState<string | null>(null);
  const [setsInput, setSetsInput] = useState("");
  const [repsInput, setRepsInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [currentReps, setCurrentReps] = useState("");
  const [currentWeight, setCurrentWeight] = useState("");
  

  const handleCheckIn = async (code: string) => {
    setBusyCode(code);
    try {
      // The response is the machine, now in use: shown everywhere without refetching the list
      patchCachedMachine(await machineAPI.checkIn(code));
      checkIn(name, code, muscleGroup, exerciseId ? Number(exerciseId) : undefined, loggingMode as import("@/services/exerciseAPI").LoggingMode | undefined);
      setModalVisible(false);
    } finally {
      setBusyCode(null);
    }
  };

  const handleCheckOut = async (code: string, details?: { setDetails?: { reps?: number; weightLbs?: number }[] }) => {
    setBusyCode(code);
    try {
      patchCachedMachine(await machineAPI.checkOut(code));
      await checkOut(details);
      router.back();
    } finally {
      setBusyCode(null);
    }
  };

  // Direct start — bypasses modal (testing convenience)
  const handleStartDirect = async (code: string) => {
    await handleCheckIn(code);
    setIsResting(false);
    setCurrentReps("");
    setCurrentWeight("");
  };

  const toggleRest = () => {
    if (!currentSession) return;
    const newRestState = !isResting;
    setIsResting(newRestState);
  };


   // Open workout details sheet before stopping (Restored to original)
  const handleStopPress = (code: string) => {
    setPendingStopCode(code);
    setSetsInput("");
    setRepsInput("");
    setWeightInput("");
    setWorkoutDetailsVisible(true);
  };

  // Restored handleStopConfirm to use the original set logic
  const handleStopConfirm = async () => {
    if (!pendingStopCode) return;
    const numSets = setsInput ? parseInt(setsInput, 10) : 0;
    const setDetails = numSets > 0
      ? Array.from({ length: numSets }, () => ({
          reps: repsInput ? parseInt(repsInput, 10) : undefined,
          weightLbs: weightInput ? parseFloat(weightInput) : undefined,
        }))
      : undefined;
    // Nothing logged: it won't count as a workout, so check first
    if (
      currentSession &&
      !sessionWillBeSaved(currentSession, Date.now(), setDetails) &&
      !(await confirmAsync(emptySessionPrompt(currentSession)))
    ) {
      return;
    }
    
    // setWorkoutDetailsVisible(false);
    await handleCheckOut(pendingStopCode, setDetails ? { setDetails } : undefined);
    setPendingStopCode(null);
  };

  const openHistory = () => setHistoryVisible(true);

  const openModal = (machine: MachineDto) => {
    const userHoldingOther = currentSession && currentSession.machineCode !== machine.code;
    const statusUpper = machine.status.toUpperCase();
    const lockedByOther = !machine.heldByMe && (statusUpper === "IN_USE" || statusUpper === "IN USE");
    if (lockedByOther || userHoldingOther) return;
    setSelected(machine);
    setModalVisible(true);
  };

  const openLocateModal = (machine: MachineDto) => {
    setLocateTarget(machine);
    setMapModalVisible(true);
  };

  return (
    <LinearGradient colors={themeColors.canvasGradient} style={{ flex: 1 }}>
      <View style={styles.container}>
        <View style={styles.navigationRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.navigationButton}>
            <MaterialCommunityIcons name="arrow-left" size={20} color={themeColors.green} />
            <Text style={styles.navigationText}>Back</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Go to workout library" onPress={() => router.dismissTo("/workout/library")} style={styles.navigationButton}>
            <MaterialCommunityIcons name="view-grid-outline" size={18} color={themeColors.green} />
            <Text style={styles.navigationText}>Workout library</Text>
          </Pressable>
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{name} Machines</Text>
          <TouchableOpacity style={styles.historyButton} onPress={openHistory}>
            <MaterialCommunityIcons name="history" size={18} color={themeColors.green} />
            <Text style={styles.historyButtonText}>History</Text>
          </TouchableOpacity>
        </View>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={themeColors.green} />
            <Text style={styles.loadingText}>Loading machines...</Text>
          </View>
        ) : (
          <FlatList showsHorizontalScrollIndicator={false}
            data={machines}
            keyExtractor={(item) => item.code}
            style={{ flex: 1 }}
            contentContainerStyle={{ margin: 4, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={themeColors.green}
                colors={[themeColors.green, themeColors.green, themeColors.green]}
                progressBackgroundColor={themeColors.paper}
                title="Pull to refresh"
                titleColor={themeColors.green}
              />
            }
            renderItem={({ item }) => {
              const isMyEngagement = currentSession?.machineCode === item.code;
              const userHoldingOther = currentSession && !isMyEngagement;
              const statusUpper = item.status.toUpperCase();
              const outOfOrder = isOutOfOrder(item.status);
              const lockedByOther = !item.heldByMe && (statusUpper === "IN_USE" || statusUpper === "IN USE");
              const isClickable = !lockedByOther && !userHoldingOther && !outOfOrder;
              const shouldBeVisuallyDisabled = outOfOrder || (LIVE_AVAILABILITY_ENABLED && !isClickable);

              const statusLabel = outOfOrder ? "Out of order" : statusUpper === "AVAILABLE" ? "Available" : "In Use";
              const isAvailableForMe = statusUpper === "AVAILABLE" && !currentSession;
              const isMyMachine = item.heldByMe && (statusUpper === "IN_USE" || statusUpper === "IN USE");

              return (
                <TouchableOpacity
                  style={[
                    styles.card,
                    outOfOrder
                      ? styles.outOfOrder
                      : !LIVE_AVAILABILITY_ENABLED
                        ? null
                        : statusUpper === "AVAILABLE"
                          ? styles.available
                          : item.heldByMe
                            ? styles.myMachine
                            : styles.inUse,
                    shouldBeVisuallyDisabled && styles.disabled,
                  ]}
                  onPress={() => {
                    if (LIVE_AVAILABILITY_ENABLED) openModal(item);
                    else router.push({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: String(item.id), ...(exerciseId ? { fromExerciseId: String(exerciseId) } : {}) } });
                  }}
                  disabled={shouldBeVisuallyDisabled}
                >
                  <MaterialCommunityIcons
                    name={outOfOrder ? OUT_OF_ORDER_ICON : "weight-lifter"}
                    size={32}
                    color={
                      outOfOrder
                        ? OUT_OF_ORDER_COLOR
                        : !LIVE_AVAILABILITY_ENABLED
                          ? themeColors.green
                          : item.status === "AVAILABLE"
                            ? themeColors.green
                            : item.heldByMe
                              ? themeColors.green
                              : "#FF5722"
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.machineText}>{item.name}</Text>
                    {(LIVE_AVAILABILITY_ENABLED || outOfOrder) && (
                      <Text style={styles.statusText}>
                        {isMyMachine ? "Your Machine" : statusLabel}
                      </Text>
                    )}
                  </View>

                  {/* Locate on map button */}
                  {floors.some((f) =>
                    f.equipment.some((eq) => (eq.typeId ?? eq.id) === item.id)
                  ) && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Locate ${item.name} on the map`}
                      style={styles.locateBtn}
                      onPress={(e) => {
                        e.stopPropagation();
                        openLocateModal(item);
                      }}
                      hitSlop={6}
                      activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons
                        name="map-marker-radius-outline"
                        size={18}
                        color={themeColors.green}
                      />
                    </TouchableOpacity>
                  )}

                  {/* Manual Start button */}
                  {LIVE_AVAILABILITY_ENABLED && isAvailableForMe && (
                    <TouchableOpacity
                      style={styles.startButton}
                      onPress={() => handleStartDirect(item.code)}
                      disabled={busyCode === item.code}
                    >
                      {busyCode === item.code
                        ? <ActivityIndicator size="small" color={themeColors.onPrimary} />
                        : <Text style={styles.startButtonText}>Start</Text>
                      }
                    </TouchableOpacity>
                  )}

                  {/* Manual Stop button */}
                  {isMyMachine && (
                    <TouchableOpacity
                      style={styles.stopButton}
                      onPress={() => handleStopPress(item.code)}
                      disabled={busyCode === item.code}
                    >
                      {busyCode === item.code
                        ? <ActivityIndicator size="small" color={themeColors.onPrimary} />
                        : <Text style={styles.stopButtonText}>Stop</Text>
                      }
                    </TouchableOpacity>
                  )}

                  {LIVE_AVAILABILITY_ENABLED && lockedByOther && (
                    <MaterialCommunityIcons name="lock" size={24} color="#FF4500" />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        )}

        {/* Check In / Check Out Modal (via card tap) */}
        <Modal visible={LIVE_AVAILABILITY_ENABLED && modalVisible} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>{selected?.id}</Text>
              <Text style={styles.modalSubtitle}>
                Current Status: {selected?.status}
              </Text>

              {selected?.status === "AVAILABLE" && !currentSession && (
                <Pressable
                  style={styles.button}
                  onPress={() => handleCheckIn(selected!.code)}
                  disabled={busyCode === selected?.code}
                >
                  <Text style={styles.buttonText}>Check In</Text>
                </Pressable>
              )}

              {selected?.status === "AVAILABLE" && currentSession && currentSession.machineCode !== selected?.code && (
                <Text style={styles.modalSubtitle}>
                  You are already using equipment.
                </Text>
              )}

              {selected?.status === "IN_USE" && selected?.heldByMe && (
                <Pressable
                  style={styles.button}
                  onPress={() => {
                    setModalVisible(false);
                    handleStopPress(selected!.code);
                  }}
                  disabled={busyCode === selected?.code}
                >
                  <Text style={styles.buttonText}>End Exercise / Check Out</Text>
                </Pressable>
              )}

              <Pressable
                style={[styles.button, styles.cancelButton]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        {/* Workout Details Modal */}
        <Modal visible={workoutDetailsVisible} transparent animationType="slide">
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={{ flex: 1 }}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContainer}>
                <Text style={styles.modalTitle}>Log Workout</Text>
                <Text style={styles.modalSubtitle}>Optional — fill in what you did</Text>

                <ScrollView showsHorizontalScrollIndicator={false} style={{ width: "100%" }} showsVerticalScrollIndicator={false}>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Sets</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      placeholder="e.g. 3"
                      placeholderTextColor={themeColors.muted}
                      value={setsInput}
                      onChangeText={setSetsInput}
                      maxLength={3}
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Reps per set</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      placeholder="e.g. 10"
                      placeholderTextColor={themeColors.muted}
                      value={repsInput}
                      onChangeText={setRepsInput}
                      maxLength={3}
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Weight (lbs)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 45"
                      placeholderTextColor={themeColors.muted}
                      value={weightInput}
                      onChangeText={setWeightInput}
                      maxLength={6}
                    />
                  </View>
                </ScrollView>

                <Pressable style={styles.button} onPress={handleStopConfirm}>
                  <Text style={styles.buttonText}>Save & Stop</Text>
                </Pressable>

                <Pressable
                  style={[styles.button, styles.cancelButton]}
                  onPress={handleStopConfirm}
                >
                  <Text style={styles.cancelText}>Skip & Stop</Text>
                </Pressable>

                <Pressable
                  style={[styles.button, styles.cancelButton]}
                  onPress={() => {
                    setWorkoutDetailsVisible(false);
                    setPendingStopCode(null);
                  }}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* History Modal */}
        <Modal visible={historyVisible} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>Recent Sessions</Text>
              <Text style={styles.modalSubtitle}>{name} — last 3 sessions</Text>

              {historyLoading ? (
                <ActivityIndicator size="large" color={themeColors.green} style={{ marginVertical: 20 }} />
              ) : recentSessions.length === 0 ? (
                <Text style={styles.emptyHistory}>No past sessions for this exercise yet.</Text>
              ) : (
                recentSessions.map((s) => {
                  const date = new Date(s.startedAt);
                  const dateStr = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
                  const timeStr = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
                  const mins = Math.floor(s.durationSeconds / 60);
                  const secs = s.durationSeconds % 60;
                  const durStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
                  const sets = s.setDetails?.length ?? 0;

                  return (
                    <View key={s.id} style={styles.historyCard}>
                      <View style={styles.historyCardRow}>
                        <MaterialCommunityIcons name="calendar" size={16} color={themeColors.green} />
                        <Text style={styles.historyDate}>{dateStr} · {timeStr}</Text>
                      </View>
                      <View style={styles.historyCardRow}>
                        <MaterialCommunityIcons name="clock-outline" size={16} color={themeColors.muted} />
                        <Text style={styles.historyMeta}>{durStr}</Text>
                        {s.machineName ? (
                          <>
                            <Text style={styles.historyDot}>·</Text>
                            <MaterialCommunityIcons name="dumbbell" size={16} color={themeColors.muted} />
                            <Text style={styles.historyMeta}>{s.machineName}</Text>
                          </>
                        ) : null}
                      </View>
                      {sets > 0 && (
                        <View style={{ gap: 2, marginTop: 2 }}>
                          {s.setDetails!.map((d) => (
                            <View key={d.setNumber} style={styles.historyCardRow}>
                              <MaterialCommunityIcons name="repeat" size={16} color={themeColors.muted} />
                              <Text style={styles.historyMeta}>
                                Set {d.setNumber}
                                {d.reps != null ? `: ${d.reps} reps` : ""}
                                {d.weightLbs != null ? ` · ${d.weightLbs} lbs` : ""}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })
              )}

              <Pressable
                style={[styles.button, styles.cancelButton, { marginTop: 16 }]}
                onPress={() => setHistoryVisible(false)}
              >
                <Text style={styles.cancelText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Map Modal */}
        <MapModal
          visible={mapModalVisible}
          onClose={() => {
            setMapModalVisible(false);
            setLocateTarget(null);
          }}
          floors={floors}
          allMachines={machines}
          targetEquipment={locateTarget}
        />
      </View>
    </LinearGradient>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 20 },
  navigationRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  navigationButton: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingHorizontal: 8, paddingVertical: 10 },
  navigationText: { fontSize: 14, fontWeight: "600", color: themeColors.green },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    gap: 10,
  },
  title: {
    fontSize: 26,
    color: themeColors.forest,
    fontWeight: "900",
    textAlign: "center",
    textTransform: "capitalize",
    flexShrink: 1,
  },
  historyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: themeColors.pale,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: themeColors.green,
  },
  historyButtonText: { color: themeColors.green, fontWeight: "700", fontSize: 13 },
  historyCard: {
    width: "100%",
    backgroundColor: themeColors.canvas,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: themeColors.line,
    gap: 6,
  },
  historyCardRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  historyDate: { color: themeColors.forest, fontWeight: "700", fontSize: 13 },
  historyMeta: { color: themeColors.muted, fontSize: 13 },
  historyDot: { color: themeColors.muted, fontSize: 13 },
  emptyHistory: { color: themeColors.muted, fontSize: 15, textAlign: "center", marginVertical: 20 },
  setTable: { backgroundColor: themeColors.canvas, borderRadius: 8, padding: 10, marginBottom: 10 },
  tableHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  tableHeaderText: { fontSize: 12, fontWeight: "bold", color: themeColors.muted, flex: 1, textAlign: "center" },
  tableRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderTopWidth: 1, borderTopColor: themeColors.line },
  tableCell: { fontSize: 14, color: themeColors.forest, flex: 1, textAlign: "center" },
  lastSetText: { color: themeColors.green, fontSize: 16, fontWeight: "700", textAlign: "center", marginBottom: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: themeColors.paper,
    borderRadius: 10,
    padding: 15,
    marginBottom: 12,
    elevation: 3,
    gap: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  available: { borderColor: themeColors.green, borderWidth: 2 },
  inUse: { borderColor: "#FF5722", borderWidth: 2 },
  outOfOrder: { borderColor: OUT_OF_ORDER_COLOR, borderWidth: 2, backgroundColor: themeColors.canvas },
  reserved: { borderColor: themeColors.error, borderWidth: 2 },
  myMachine: { borderColor: themeColors.primary, borderWidth: 3, backgroundColor: themeColors.pale },
  disabled: { opacity: 0.5 },
  machineText: { color: themeColors.green, fontWeight: "700", fontSize: 18 },
  statusText: { color: themeColors.muted, fontSize: 14 },

  // Start / Stop inline buttons
  startButton: {
    backgroundColor: themeColors.primary,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    minWidth: 64,
    alignItems: "center",
  },
  startButtonText: { color: themeColors.onPrimary, fontWeight: "700", fontSize: 14 },
  stopButton: {
    backgroundColor: "#FF5722",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    minWidth: 64,
    alignItems: "center",
  },
  stopButtonText: { color: themeColors.onPrimary, fontWeight: "700", fontSize: 14 },
  locateBtn: {
    backgroundColor: themeColors.pale,
    borderRadius: 12,
    padding: 8,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: themeColors.paper,
    padding: 25,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    alignItems: "center",
    borderTopWidth: 3,
    borderColor: themeColors.green,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  modalTitle: { color: themeColors.green, fontSize: 24, fontWeight: "900", marginBottom: 10 },
  modalSubtitle: { color: themeColors.muted, fontSize: 16, marginBottom: 20 },
  button: {
    backgroundColor: themeColors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 25,
    marginVertical: 6,
    borderWidth: 2,
    borderColor: themeColors.green,
    width: "100%",
    alignItems: "center",
  },
  buttonText: { color: themeColors.onPrimary, fontWeight: "700", fontSize: 16 },
  cancelButton: { backgroundColor: themeColors.paper, borderWidth: 2, borderColor: themeColors.line },
  cancelText: { color: themeColors.muted, fontWeight: "700", fontSize: 16 },
  loadingContainer: {
    justifyContent: "center",
    alignItems: "center",
    minHeight: 200,
  },
  loadingText: {
    color: themeColors.green,
    fontSize: 16,
    marginTop: 10,
  },

  // Workout details inputs
  inputGroup: {
    width: "100%",
    marginBottom: 16,
  },
  inputLabel: {
    color: themeColors.forest,
    fontWeight: "600",
    fontSize: 14,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1.5,
    borderColor: themeColors.line,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: themeColors.forest,
    backgroundColor: themeColors.canvas,
  },
}));
