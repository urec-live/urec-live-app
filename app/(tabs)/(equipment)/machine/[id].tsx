import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useMachineActionPathnames, useMachineExercisePathname } from "@/components/navigation/exercise-navigation-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import CallStaffCard from "@/components/CallStaffCard";
import ExerciseDemoViews from "@/components/exercise/ExerciseDemoViews";
import MapModal from "@/components/MapModal";

import MachineIssueBanner from "@/components/MachineIssueBanner";
import { isOutOfOrder, OUT_OF_ORDER_COLOR, OUT_OF_ORDER_ICON } from "@/constants/machineStatus";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchFloorPlans, STALE_MS } from "@/services/cachedResources";
import type { ExerciseDemo as Demo3d } from "@/services/exerciseAPI";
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

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const exercisePathname = useMachineExercisePathname();
  const machine = getPreviewEquipment(id);
  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ left: 7, right: 7 }}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/workout/library")}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color={themeColors.green} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>{machine?.name ?? "Equipment not found"}</Text>
      </View>
      {machine && <>
        <Text style={styles.muscleGroups}>{[`Floor ${machine.floor}`, machine.category, machine.model].filter(Boolean).join(" · ")}</Text>
        <View style={styles.exerciseSection}>
          <LinkedExercisesHeading count={machine.exercises.length} />
          <ExerciseDemos
            exercises={machine.exercises.map(exercise => ({ id: exercise.id, name: exercise.name, gifUrl: null }))}
            openExercise={exerciseId => router.push({ pathname: exercisePathname, params: { id: exerciseId, fromMachineId: id } })}
          />
        </View>
      </>}
    </ScrollView>
  );
}

function LiveMachineDetails({ machineId }: { machineId: number }) {
  const { dark } = useDisplay();
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const actionPaths = useMachineActionPathnames();
  const exercisePathname = useMachineExercisePathname();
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
    const entry = StatusBar.pushStackEntry({ barStyle: dark ? "light-content" : "dark-content" });
    return () => StatusBar.popStackEntry(entry);
  }, [dark]));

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
        <ActivityIndicator size="large" color={themeColors.green} />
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
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ left: 7, right: 7 }}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color={themeColors.green} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>{machine.name}</Text>
        <LocateMachine machine={machine} />
      </View>

      {issue && <MachineIssueBanner issue={issue} />}

      {isOutOfOrder(status) && (
        <View style={styles.outOfOrderNotice}>
          <MaterialCommunityIcons name={OUT_OF_ORDER_ICON} size={18} color={OUT_OF_ORDER_COLOR} />
          <Text style={styles.outOfOrderText}>Staff have taken this machine out of service.</Text>
        </View>
      )}

      <View style={styles.exerciseSection}>
        {muscleGroups.length > 0 && (
          <View style={styles.muscleSection}>
            <Text style={styles.muscleLabel}>Muscle groups</Text>
            <View style={styles.muscleTags}>
              {muscleGroups.map(muscle => (
                <View key={muscle} style={styles.muscleTag}>
                  <Text style={styles.muscleTagText}>{muscle}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
        <LinkedExercisesHeading count={exercises.length} />
        {!!exercises.length && (
          <ExerciseDemos
            key={machine.id}
            exercises={exercises}
            openExercise={(id) => router.push({ pathname: exercisePathname, params: { id, fromMachineId: String(machineId) } })}
          />
        )}
        {exercisesLoading && !exercises.length && (
          <ActivityIndicator accessibilityLabel="Loading exercises" color={themeColors.green} />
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
            <ActivityIndicator color={themeColors.onPrimary} />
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
            router.push({ pathname: actionPaths.report, params: { id: String(machine.id) } })
          }
        >
          <MaterialCommunityIcons name="alert-circle-outline" size={17} color={themeColors.green} />
          <Text style={styles.reportButtonText}>Report a problem</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function LocateMachine({ machine }: { machine: MachineDto }) {

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [open, setOpen] = useState(false);
  const floors = useCachedResource(open ? cacheKeys.floorPlans : null, fetchFloorPlans, {
    live: true,
    staleTime: STALE_MS.live,
  });

  return <>
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Locate ${machine.name}`}
      onPress={() => setOpen(true)}
      style={styles.locateButton}
    >
      <MaterialCommunityIcons name="map-marker-outline" size={22} color={themeColors.onPrimary} />
    </TouchableOpacity>
    {open && <MapModal visible onClose={() => setOpen(false)} floors={floors.data ?? []} allMachines={[machine]} targetEquipment={machine} />}
  </>;
}

function LinkedExercisesHeading({ count }: { count: number }) {

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.exercisesHeading}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>Linked exercises</Text>
      {count > 1 && (
        <View style={styles.swipeHint}>
          <MaterialCommunityIcons name="gesture-swipe-horizontal" size={16} color={themeColors.muted} />
          <Text style={styles.swipeHintText}>Swipe to explore</Text>
        </View>
      )}
    </View>
  );
}

function ExerciseDemos<Id extends number | string>({ exercises, openExercise }: {
  exercises: ({ id: Id; name: string; gifUrl: string | null; demo?: Demo3d | null })[];
  openExercise: (id: Id) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { fromExerciseId } = useLocalSearchParams<{ fromExerciseId?: string }>();

  // The exercise the member came from, then those with a demo
  const orderedExercises = [...exercises].sort((a, b) =>
    Number(String(b.id) === fromExerciseId) - Number(String(a.id) === fromExerciseId) || Number(!!b.demo) - Number(!!a.demo),
  );

  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const pageWidth = measuredWidth || Math.max(1, windowWidth - 36);
  const [activePage, setActivePage] = useState(0);
  // 3D demos are square; give the exercises beside them the same space
  const square = exercises.some(({ demo }) => demo);

  return (
    <View style={styles.demoCarousel}>
      <ScrollView showsVerticalScrollIndicator={false}
        onLayout={(event) => setMeasuredWidth(event.nativeEvent.layout.width)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Exercise demonstrations"
        scrollEventThrottle={32}
        onScroll={event => setActivePage(Math.round(event.nativeEvent.contentOffset.x / pageWidth))}
      >
        {orderedExercises.map((exercise, index) => (
          <View key={exercise.id} style={{ width: pageWidth }}>
            <ExerciseDemo
              exercise={exercise}
              disabled={String(exercise.id) === fromExerciseId}
              position={exercises.length > 1 ? `${index + 1} / ${exercises.length}` : undefined}
              slidesAway={Math.abs(index - activePage)}
              square={square}
              onPress={() => openExercise(exercise.id)}
            />
          </View>
        ))}
      </ScrollView>

    </View>
  );
}

function ExerciseDemo({ exercise, position, slidesAway, square, onPress, disabled }: {
  exercise: { name: string; gifUrl: string | null; demo?: Demo3d | null };
  position?: string;
  slidesAway: number;
  square: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const mediaUrl = exerciseMediaUrl(exercise.gifUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const link = {
    accessibilityRole: "link" as const,
    accessibilityLabel: `View ${exercise.name}`,
    accessibilityHint: disabled ? "Use Back to return to this exercise" : "Opens exercise instructions and details",
    accessibilityState: { disabled: !!disabled },
    disabled,
    activeOpacity: 0.9,
    onPress,
  };
  const heading = (
    <View style={styles.demoHeadingRow}>
      <View style={styles.demoHeader}>
        <Text style={styles.exerciseName}>{exercise.name}</Text>
        {!disabled && <MaterialCommunityIcons name="chevron-right" size={18} color={themeColors.green} />}
      </View>
      {position && (
        <View pointerEvents="none" style={styles.demoPosition} accessible accessibilityLabel={`Demo ${position.replace(" / ", " of ")}`}>
          <Text style={styles.position}>{position}</Text>
        </View>
      )}
    </View>
  );

  // Only the heading is the link here: screen readers can't reach buttons inside one
  if (exercise.demo) {
    return (
      <View style={styles.demoCard}>
        <TouchableOpacity {...link}>{heading}</TouchableOpacity>
        <ExerciseDemoViews demo={exercise.demo} name={exercise.name} slidesAway={slidesAway} />
      </View>
    );
  }

  return (
    <TouchableOpacity {...link} style={styles.demoCard}>
      {heading}
      <View style={[styles.demoMedia, square && styles.squareMedia]}>
        {mediaUrl && failedUrl !== mediaUrl ? (
          <Image
            source={{ uri: mediaUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessibilityLabel={`${exercise.name} demonstration`}
            onError={() => setFailedUrl(mediaUrl)}
          />
        ) : mediaUrl ? (
          <TouchableOpacity accessibilityRole="button" onPress={(event) => {
            event.stopPropagation();
            setFailedUrl(null);
          }}>
            <Text style={styles.demoNote}>Retry demonstration</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.gifLabel}>GIF</Text>
            <Text style={styles.demoNote}>No demonstration available yet.</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
    padding: 18,
  },
  scroll: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  locateButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: themeColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  backButton: {
    minHeight: 44,
    minWidth: 30,
    justifyContent: "center",
  },
  title: {
    flex: 1,
    color: themeColors.forest,
    fontSize: 26,
    fontWeight: "800",
  },
  button: {
    backgroundColor: themeColors.primary,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonText: {
    color: themeColors.onPrimary,
    fontWeight: "700",
    fontSize: 15,
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    color: themeColors.green,
    fontSize: 16,
    marginTop: 10,
  },
  errorText: {
    color: themeColors.error,
    fontSize: 18,
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  exerciseSection: { gap: 14 },
  muscleSection: { gap: 10, paddingBottom: 18, marginBottom: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: themeColors.line },
  muscleLabel: { color: themeColors.muted, fontSize: 13, fontWeight: "600" },
  muscleTags: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  muscleTag: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: themeColors.pale },
  muscleTagText: { color: themeColors.green, fontSize: 13, fontWeight: "600" },
  exercisesHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  swipeHint: { flexDirection: "row", alignItems: "center", gap: 5 },
  swipeHintText: { fontSize: 12, color: themeColors.muted },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: themeColors.forest },
  muscleGroups: { fontSize: 14, color: themeColors.muted },
  demoCarousel: { borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.hero, borderRadius: 22, borderCurve: "continuous", overflow: "hidden" },
  demoHeadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  demoPosition: { height: 32, borderRadius: 16, paddingHorizontal: 9, backgroundColor: themeColors.primary, alignItems: "center", justifyContent: "center" },
  demoCard: {
    padding: 16,
    gap: 12,
  },
  demoHeader: { flex: 1, minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, zIndex: 1 },
  demoMedia: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: themeColors.hero,
    alignItems: "center",
    justifyContent: "center",
  },
  squareMedia: { aspectRatio: 1 },
  placeholder: { alignItems: "center", gap: 6 },
  gifLabel: { fontSize: 26, fontWeight: "800", letterSpacing: 2, color: themeColors.green },
  demoNote: { fontSize: 12, color: themeColors.heroMuted },
  position: {
    color: themeColors.onPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  exerciseName: { flexShrink: 1, color: themeColors.onHero, fontSize: 16, fontWeight: "700" },
  retryText: { color: themeColors.green, fontSize: 14, fontWeight: "600", paddingVertical: 8 },
  outOfOrderNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: themeColors.line,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  outOfOrderText: {
    flex: 1,
    color: themeColors.forest,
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
    backgroundColor: themeColors.pale,
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: `${themeColors.green}40`,
  },
  reportButtonText: {
    flexShrink: 1,
    color: themeColors.green,
    fontWeight: "600",
    fontSize: 13,
  },
}));
