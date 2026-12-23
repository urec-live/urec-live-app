import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import CallStaffCard from "@/components/CallStaffCard";
import MachineIssueBanner from "@/components/MachineIssueBanner";
import { isOutOfOrder, OUT_OF_ORDER_COLOR, OUT_OF_ORDER_ICON } from "@/constants/machineStatus";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, STALE_MS } from "@/services/cachedResources";
import { issueAPI, MachineIssueStatus } from "@/services/issueAPI";
import { machineAPI, Exercise, MachineDto } from "@/services/machineAPI";
import { patchCachedMachine, peekCached } from "@/services/resourceCache";
import { exerciseCatalogPreviewEnabled, getPreviewEquipment } from "@/utils/exerciseCatalogPreview";
import { exerciseMediaUrl } from "@/utils/exerciseMedia";

/** The machine as the Equipment tab last saw it, so the page shows it before its own fetch returns */
const machineFromList = (id: number) =>
  peekCached<MachineDto[]>(cacheKeys.machines)?.data.find((m) => m.id === id);

export default function MachineDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (exerciseCatalogPreviewEnabled) {
    return id?.startsWith("urec-preview-")
      ? <PreviewMachineDetails id={id} />
      : <ProtectedLiveMachineDetails machineId={Number(id)} />;
  }
  return <LiveMachineDetails machineId={Number(id)} />;
}

function ProtectedLiveMachineDetails({ machineId }: { machineId: number }) {
  const { user } = useAuth();
  return user ? <LiveMachineDetails machineId={machineId} /> : <Redirect href="/login" />;
}

function PreviewMachineDetails({ id }: { id: string }) {
  const router = useRouter();
  const machine = getPreviewEquipment(id);
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ left: 7, right: 7 }}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/workout/library")}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color="#216C50" />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>{machine?.name ?? "Equipment not found"}</Text>
      </View>
      {machine && <>
        <Text style={styles.muscleGroups}>{[`Floor ${machine.floor}`, machine.category, machine.model].filter(Boolean).join(" · ")}</Text>
        <View style={styles.exerciseSection}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Exercises</Text>
          <Text style={styles.muscleGroups}>{machine.exercises.length} supported exercises</Text>
          <ExerciseDemos
            exercises={machine.exercises.map(exercise => ({ id: exercise.id, name: exercise.name, gifUrl: null }))}
            openExercise={id => router.push({ pathname: "/exercise/[id]", params: { id } })}
          />
        </View>
      </>}
    </ScrollView>
  );
}

function LiveMachineDetails({ machineId }: { machineId: number }) {
  const router = useRouter();
  const [updating, setUpdating] = useState(false);
  const [issue, setIssue] = useState<MachineIssueStatus | null>(null);

  const { data: machine, loading: machineLoading, error } = useCachedResource<MachineDto>(
    cacheKeys.machine(machineId),
    () => machineAPI.getMachineById(machineId),
    { live: true, staleTime: STALE_MS.live, initialData: machineFromList(machineId) },
  );
  // The summary contains names only; fetch the linked exercises for their stable detail IDs.
  const needsExercises = !!machine;
  const { data: fetchedExercises, loading: exercisesLoading, error: exercisesError, refresh: refreshExercises } = useCachedResource<Exercise[]>(
    needsExercises ? cacheKeys.machineExercises(machineId) : null,
    () => machineAPI.getExercisesByEquipmentId(machineId),
    { staleTime: STALE_MS.catalog },
  );
  const exerciseNames = machine?.exerciseNames ?? fetchedExercises?.map((e) => e.name) ?? [];
  const muscleGroups = machine?.muscleGroups ?? [...new Set((fetchedExercises ?? []).map((e) => e.muscleGroup))];
  // Wait for the exercises too, so Call staff knows the exercise when the machine has just one
  const loading = machineLoading || (machine?.exerciseNames === undefined && exercisesLoading);

  useFocusEffect(useCallback(() => {
    const entry = StatusBar.pushStackEntry({ barStyle: "dark-content" });
    return () => StatusBar.popStackEntry(entry);
  }, []));

  // Refetch on focus so the banner shows up right after the member files a report
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      issueAPI
        .getMachineIssueStatus(machineId)
        .then((status) => {
          if (!cancelled) setIssue(status);
        })
        .catch(() => {
          // Non-critical: the page still works without the banner
        });
      return () => {
        cancelled = true;
      };
    }, [machineId])
  );

  useEffect(() => {
    if (error && !machine) {
      console.error("Error loading machine:", error);
      Alert.alert("Error", "Failed to load machine details");
      router.back();
    }
  }, [error, machine, router]);

  const endSession = async () => {
    if (!machine) return;

    const newStatus = "Available";
    try {
      setUpdating(true);
      // Updates this page and every saved list that shows the machine
      patchCachedMachine(await machineAPI.updateMachineStatus(machine.id, newStatus));
      Alert.alert("Success", `Machine status updated to ${newStatus}`);
    } catch (error) {
      console.error("Error updating machine:", error);
      Alert.alert("Error", "Failed to update machine status");
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#216C50" />
        <Text style={styles.loadingText}>Loading machine details...</Text>
      </View>
    );
  }

  if (!machine) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Machine not found</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.back()}>
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const exercises = fetchedExercises ?? [];
  const status = machine.status;
  const statusLower = status.toLowerCase();

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ left: 7, right: 7 }}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color="#216C50" />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>{machine.name}</Text>
      </View>

      {issue && <MachineIssueBanner issue={issue} />}

      {isOutOfOrder(status) && (
        <View style={styles.outOfOrderNotice}>
          <MaterialCommunityIcons name={OUT_OF_ORDER_ICON} size={18} color={OUT_OF_ORDER_COLOR} />
          <Text style={styles.outOfOrderText}>Staff have taken this machine out of service.</Text>
        </View>
      )}

      <View style={styles.exerciseSection}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Exercises</Text>
        {muscleGroups.length > 0 && (
          <Text style={styles.muscleGroups}>{muscleGroups.join(" · ")}</Text>
        )}
        {exercises.length > 1 && <Text style={styles.muscleGroups}>Swipe to browse exercises</Text>}
        {!!exercises.length && (
          <ExerciseDemos
            key={machine.id}
            exercises={exercises}
            openExercise={(id) => router.push({ pathname: "/exercise/[id]", params: { id } })}
          />
        )}
        {exercisesLoading && !exercises.length && (
          <ActivityIndicator accessibilityLabel="Loading exercises" color="#216C50" />
        )}
        {!!exercisesError && (
          <TouchableOpacity accessibilityRole="button" onPress={() => void refreshExercises()}>
            <Text style={styles.retryText}>Couldn’t load exercises. Tap to retry.</Text>
          </TouchableOpacity>
        )}
        {!!exercisesError && !exercises.length && exerciseNames.length > 0 && (
          <Text style={styles.muscleGroups}>{exerciseNames.join(" · ")}</Text>
        )}
        {!exercisesLoading && !exercisesError && !exercises.length && (
          <Text style={styles.muscleGroups}>No exercises are linked to this equipment yet.</Text>
        )}
      </View>

      {machine.heldByMe && (statusLower === "in use" || statusLower === "in_use") && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="End session"
          style={[styles.button, updating && styles.buttonDisabled]}
          onPress={endSession}
          disabled={updating}
        >
          {updating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>End session</Text>
          )}
        </TouchableOpacity>
      )}

      <View style={styles.supportActions}>
        <CallStaffCard
          equipmentId={machine.id}
          exerciseName={exerciseNames.length === 1 ? exerciseNames[0] : undefined}
        />
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.reportButton}
          onPress={() =>
            router.push({ pathname: "/report-issue", params: { id: String(machine.id) } })
          }
        >
          <MaterialCommunityIcons name="alert-circle-outline" size={17} color="#216C50" />
          <Text style={styles.reportButtonText}>Report a problem</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function ExerciseDemos<Id extends number | string>({ exercises, openExercise }: {
  exercises: ({ id: Id; name: string; gifUrl: string | null })[];
  openExercise: (id: Id) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const pageWidth = measuredWidth || Math.max(1, windowWidth - 36);

  return (
    <View onLayout={(event) => setMeasuredWidth(event.nativeEvent.layout.width)}>
      <FlatList
        horizontal
        pagingEnabled
        data={exercises}
        keyExtractor={(exercise) => String(exercise.id)}
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Exercise demonstrations"
        renderItem={({ item, index }) => (
          <View style={{ width: pageWidth }}>
            <ExerciseDemo
              exercise={item}
              position={exercises.length > 1 ? `${index + 1} / ${exercises.length}` : undefined}
              onPress={() => openExercise(item.id)}
            />
          </View>
        )}
      />
    </View>
  );
}

function ExerciseDemo({ exercise, position, onPress }: {
  exercise: { name: string; gifUrl: string | null };
  position?: string;
  onPress: () => void;
}) {
  const mediaUrl = exerciseMediaUrl(exercise.gifUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <View style={styles.demoCard}>
      <View style={styles.demoMedia}>
        {mediaUrl && failedUrl !== mediaUrl ? (
          <Image
            source={{ uri: mediaUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessibilityLabel={`${exercise.name} demonstration`}
            onError={() => setFailedUrl(mediaUrl)}
          />
        ) : mediaUrl ? (
          <TouchableOpacity accessibilityRole="button" onPress={() => setFailedUrl(null)}>
            <Text style={styles.retryText}>Retry demonstration</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.muscleGroups}>No demonstration available yet.</Text>
        )}
        {position && <Text style={styles.position}>{position}</Text>}
      </View>
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel={`View ${exercise.name}`}
        style={styles.exerciseLink}
        onPress={onPress}
      >
        <Text style={styles.exerciseName}>{exercise.name}</Text>
        <MaterialCommunityIcons name="chevron-right" size={22} color="#216C50" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAFCFA",
    padding: 18,
  },
  scroll: {
    flex: 1,
    backgroundColor: "#FAFCFA",
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backButton: {
    minHeight: 44,
    minWidth: 30,
    justifyContent: "center",
  },
  title: {
    flex: 1,
    color: "#1D3828",
    fontSize: 26,
    fontWeight: "800",
  },
  button: {
    backgroundColor: "#216C50",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    color: "#216C50",
    fontSize: 16,
    marginTop: 10,
  },
  errorText: {
    color: "#FF3B30",
    fontSize: 18,
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  exerciseSection: { gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#1D3828" },
  muscleGroups: { fontSize: 14, color: "#526A5C" },
  demoCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D4E2D8",
    overflow: "hidden",
  },
  demoMedia: {
    aspectRatio: 1.35,
    backgroundColor: "#F0F5EF",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  position: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "#FFF",
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    color: "#216C50",
    fontSize: 12,
    fontWeight: "700",
  },
  exerciseLink: {
    minHeight: 52,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  exerciseName: { flex: 1, color: "#1D3828", fontSize: 16, fontWeight: "700" },
  retryText: { color: "#216C50", fontSize: 14, fontWeight: "600", paddingVertical: 8 },
  outOfOrderNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#eeeeee",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  outOfOrderText: {
    flex: 1,
    color: "#424242",
    fontSize: 14,
    fontWeight: "600",
  },
  supportActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 8,
  },
  reportButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#E7EFE4",
    maxWidth: "100%",
  },
  reportButtonText: {
    flexShrink: 1,
    color: "#216C50",
    fontWeight: "600",
    fontSize: 13,
  },
});
