import { useAuth } from "@/contexts/AuthContext";
import { saveGuestRoutine, useGuestData } from "@/services/guestWorkouts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused, useNavigation, usePreventRemove, type NavigationAction } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { usePlan } from "@/contexts/PlanContext";
import { planAPI, DayPlanItemDto, WorkoutPlanRequest, WorkoutPlanResponse } from "@/services/planAPI";
import { isSplitLimit } from "@/services/planErrors";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { SortablePlanExercise } from "@/components/matt/SortablePlanExercise";
import PlanExercisePicker from "@/components/PlanExercisePicker";
import { exerciseAPI, type Exercise } from "@/services/exerciseAPI";
import { WorkoutSheet, WorkoutSheetButton } from "@/components/workout/WorkoutSheet";
import { useAppColors, useDisplay, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";

const AUTOSAVE_DELAY_MS = 450;

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface DayConfig {
  label: string;
  items: (DayPlanItemDto & { id?: number })[];
  restSeconds?: number | null;
}

type WeekPlan = Record<number, DayConfig>; // 1-7

function toPlanRequest(planName: string, weekPlan: WeekPlan): WorkoutPlanRequest {
  const days = Object.entries(weekPlan).filter(([, config]) => config.items.length > 0 || config.label.trim()).map(([dow, config]) => ({
    dayOfWeek: parseInt(dow),
    label: config.label || undefined,
    ...(config.restSeconds != null && { restSeconds: config.restSeconds }),
    items: config.items.map((item, idx) => ({
      exerciseId: item.exerciseId,
      muscleGroup: item.muscleGroup,
      targetCount: item.targetCount,
      sortOrder: idx,
      ...(item.plannedSets != null && { plannedSets: item.plannedSets }),
      ...(item.plannedReps != null && { plannedReps: item.plannedReps }),
      ...(item.restSeconds != null && { restSeconds: item.restSeconds }),
      ...(item.weightLbs != null && { weightLbs: item.weightLbs }),
      ...(item.setTargets != null && { setTargets: item.setTargets }),
    })),
  }));
  return { name: planName.trim(), days };
}

export default function PlanEditor({ draftSetup, savedSplit, onSaved }: {
  // makeCurrent: whether Finalize switches to the new split (onboarding) or only adds it to the
  // Workout Splits list. The backend makes it current anyway when the member has none.
  draftSetup?: { plan: WorkoutPlanRequest; onFinalized: () => void; makeCurrent?: boolean };
  // One saved split to edit, current or not (the Workout Splits page's list icon). Without it, the
  // editor opens the current split.
  savedSplit?: WorkoutPlanResponse;
  // Gets the server's copy after each save of an existing split
  onSaved?: (split: WorkoutPlanResponse) => void;
} = {}) {
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  const { dark } = useDisplay();
  const router = useRouter();
  const initialDraft = draftSetup?.plan;
  const onFinalized = draftSetup?.onFinalized;
  const makeCurrent = draftSetup?.makeCurrent ?? true;
  const { user } = useAuth();
  const guest = useGuestData(!user);
  const { addExerciseId } = useLocalSearchParams<{ addExerciseId?: string }>();
  const exerciseId = Number(addExerciseId);
  const [choosingDay, setChoosingDay] = useState(!initialDraft && Number.isSafeInteger(exerciseId) && exerciseId > 0);
  const [pendingExercise, setPendingExercise] = useState<Exercise | null>(null);
  const [exerciseLoadFailed, setExerciseLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const cachedExercise = !user ? guest.catalog?.find(exercise => exercise.id === exerciseId) : undefined;
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { activePlan, loading: planLoading, refreshActivePlan, refreshTodayPlan } = usePlan();
  const [planName, setPlanName] = useState("My Plan");
  const [weekPlan, setWeekPlan] = useState<WeekPlan>({});
  const [pickerDay, setPickerDay] = useState<number | null>(null);
  const planId = useRef<number | null>(null);
  const pendingNavigation = useRef<NavigationAction | null>(null);
  const [savedDraft, setSavedDraft] = useState("");
  const [failedDraft, setFailedDraft] = useState<string | null>(null);
  // The last save was refused because the member already has 10 splits
  const [atSplitLimit, setAtSplitLimit] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const initialized = useRef(false);
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [finalized, setFinalized] = useState(false);
  const finalizing = useRef(false);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const scrollRef = useAnimatedRef<React.ComponentRef<typeof Animated.ScrollView>>();
  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const rows = useSharedValue<Record<number, { y: number; height: number }>>({});
  const onScroll = useAnimatedScrollHandler((event) => { scrollY.value = event.contentOffset.y; });
  const [planPublic, setPlanPublic] = useState(false);

  useEffect(() => {
    if (initialized.current || (!initialDraft && !savedSplit && planLoading)) return;
    initialized.current = true;
    const saved = savedSplit ?? activePlan;
    const initialName = initialDraft?.name ?? saved?.name ?? "My Plan";
    const initialWeek = Object.fromEntries((initialDraft?.days ?? saved?.days ?? []).map(day => [
      day.dayOfWeek, {
        label: day.label || "",
        restSeconds: day.restSeconds ?? day.items.find(item => item.restSeconds != null)?.restSeconds,
        items: day.items.map(item => ({ ...item })),
      },
    ]));
    planId.current = initialDraft ? null : saved?.id ?? null;
    setPlanName(initialName);
    setPlanPublic(saved?.visibility === "PUBLIC");
    setWeekPlan(initialWeek);
    setSavedDraft(JSON.stringify(toPlanRequest(initialName, initialWeek)));
    setLoading(false);
  }, [activePlan, planLoading, initialDraft, savedSplit]);

  useEffect(() => {
    if (!choosingDay || !Number.isSafeInteger(exerciseId) || exerciseId <= 0) return;
    let cancelled = false;
    setExerciseLoadFailed(false);
    (cachedExercise ? Promise.resolve(cachedExercise) : exerciseAPI.get(exerciseId)).then(
      exercise => { if (!cancelled) setPendingExercise(exercise); },
      () => { if (!cancelled) setExerciseLoadFailed(true); },
    );
    return () => { cancelled = true; };
  }, [choosingDay, exerciseId, loadAttempt, cachedExercise]);

  const addExercises = (dayOfWeek: number, exercises: Exercise[]) => {
    setWeekPlan(prev => {
      const day = prev[dayOfWeek] || { label: "", items: [] };
      const additions = exercises.filter(e => !day.items.some(i => i.exerciseId === e.id));
      return { ...prev, [dayOfWeek]: { ...day, items: [...day.items, ...additions.map(e => ({
        exerciseId: e.id, exerciseName: e.name, equipmentType: e.equipmentType,
        muscleGroup: e.muscleGroup, targetCount: 1,
      }))] } };
    });
  };

  const toggleDay = (dow: number) => {
    setExpandedDay(expandedDay === dow ? null : dow);
  };

  const removeItem = (dow: number, index: number) => {
    setWeekPlan(prev => ({ ...prev, [dow]: { ...prev[dow], items: prev[dow].items.filter((_, i) => i !== index) } }));
  };

  const moveItem = (dow: number, index: number, destination: number) => {
    setWeekPlan(prev => {
      const items = [...prev[dow].items];
      if (destination < 0 || destination >= items.length) return prev;
      const [item] = items.splice(index, 1);
      items.splice(destination, 0, item);
      return { ...prev, [dow]: { ...prev[dow], items } };
    });
  };

  const updateDayLabel = (dow: number, label: string) => {
    setWeekPlan((prev) => {
      const day = prev[dow] || { label: "", items: [] };
      return { ...prev, [dow]: { ...day, label } };
    });
  };

  const request = useMemo(() => toPlanRequest(planName, weekPlan), [planName, weekPlan]);
  const draft = JSON.stringify(request);
  const signedIn = !!user;
  const dirty = !loading && draft !== savedDraft;
  const saveFailed = failedDraft === draft;
  const needsName = dirty && !request.name;

  useEffect(() => {
    if (initialDraft || !dirty || needsName || saving || sharing || saveFailed) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        const id = planId.current;
        if (!signedIn) {
          await saveGuestRoutine(request);
        } else if (id == null) {
          const created = await planAPI.createPlan(request);
          planId.current = created.id;
        } else {
          // Two steps on purpose: onSaved?.(await …) wouldn't save at all when there's no onSaved
          const saved = await planAPI.updatePlan(id, request);
          onSaved?.(saved);
        }
        setFailedDraft(null);
        await Promise.all([refreshActivePlan(), refreshTodayPlan()]);
        setSavedDraft(draft);
      } catch (error) {
        pendingNavigation.current = null;
        setAtSplitLimit(isSplitLimit(error));
        setFailedDraft(draft);
      } finally {
        setSaving(false);
      }
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dirty, needsName, saving, sharing, saveFailed, request, draft, refreshActivePlan, refreshTodayPlan, signedIn, initialDraft, onSaved]);

  const canFinalize = signedIn && request.name.length > 0 && request.days.some(day => day.items.length > 0);
  const finalize = async () => {
    if (!canFinalize || finalizing.current || finalized) return;
    finalizing.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setFailedDraft(null);
    try {
      await planAPI.createPlan(request, { makeCurrent });
    } catch (error) {
      // At 10 splits (reached on another phone while this draft was open) the draft stays on screen
      setAtSplitLimit(isSplitLimit(error));
      setFailedDraft(draft);
      setSaving(false);
      finalizing.current = false;
      return;
    }
    await Promise.allSettled([refreshActivePlan(), refreshTodayPlan()]);
    setFinalized(true);
    setSaving(false);
  };

  useEffect(() => {
    if (finalized) onFinalized?.();
  }, [finalized, onFinalized]);

  usePreventRemove(!finalized && (dirty || saving), ({ data }) => {
    if (initialDraft) {
      if (finalizing.current) return;
      Alert.alert("Discard draft changes?", "Going back will reset your edits to this weekly draft.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard changes", style: "destructive", onPress: () => navigation.dispatch(data.action) },
      ]);
      return;
    }
    if (!needsName && !saveFailed) {
      pendingNavigation.current = data.action;
      return;
    }
    Alert.alert(
      "Leave without saving?",
      needsName ? "Enter a plan name to save your changes." : "Your latest changes haven’t synced.",
      [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard changes", style: "destructive", onPress: () => navigation.dispatch(data.action) },
      ],
    );
  });

  useEffect(() => {
    if (dirty || saving || !pendingNavigation.current) return;
    const action = pendingNavigation.current;
    pendingNavigation.current = null;
    navigation.dispatch(action);
  }, [dirty, saving, navigation]);

  const changeVisibility = async (value: boolean) => {
    const id = planId.current;
    if (id == null || dirty || saving || sharing) return;
    setShareError(false);
    setSharing(true);
    setPlanPublic(value);
    try {
      await planAPI.updateVisibility(id, value ? "PUBLIC" : "PRIVATE");
    } catch {
      setPlanPublic(!value);
      setShareError(true);
    } finally {
      setSharing(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
            <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>Workout Plan</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={c.green} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={initialDraft && Platform.OS === "ios" ? "padding" : undefined}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={!!initialDraft && saving} onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={styles.title}>{initialDraft ? "Your weekly draft" : "Workout Plan"}</Text>
        </View>
      </View>
      <View style={styles.headerStatus}>
        {initialDraft ? (
          <Text style={styles.subtitle}>Tap a day to edit its exercises before you finalize.</Text>
        ) : saveFailed ? (
          <Pressable accessibilityRole="button" onPress={() => setFailedDraft(null)}>
            <Text style={styles.saveError}>Couldn’t save · Tap to retry</Text>
          </Pressable>
        ) : (
          <Text accessibilityLiveRegion="polite" style={styles.saveStatus}>
            {needsName ? "Enter a plan name to save." : dirty || saving ? "Saving changes…" : "Changes save automatically"}
          </Text>
        )}
      </View>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16}
        onContentSizeChange={(_, height) => { contentHeight.value = height; }}
        scrollEnabled={!dragging} pointerEvents={initialDraft && saving ? "none" : "auto"} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
        {/* Plan Name */}
        <View style={styles.nameSection}>
          <Text style={styles.label}>Plan Name</Text>
          <TextInput
            accessibilityLabel="Plan name"
            style={styles.nameInput}
            maxLength={100}
            value={planName}
            onChangeText={setPlanName}
            placeholder="e.g., PPL Split, Bro Split"
            placeholderTextColor={c.muted}
          />
          {user && planId.current != null && (
            <View style={styles.visibilityRow}>
              <View style={styles.visibilityLeft}>
                <MaterialCommunityIcons name="earth" size={20} color={c.green} />
                <View>
                  <Text style={styles.visibilityLabel}>Share Plan</Text>
                  <Text style={styles.visibilityDesc}>Let others view and copy this plan</Text>
                </View>
              </View>
              <Switch
                accessibilityLabel="Share plan"
                value={planPublic}
                disabled={dirty || saving || sharing}
                onValueChange={changeVisibility}
                trackColor={{ false: c.line, true: c.green }}
                thumbColor={c.paper}
              />
            </View>
          )}
          {shareError && <Text accessibilityRole="alert" style={styles.saveError}>Couldn’t update plan sharing. Try again.</Text>}
        </View>

        {/* Week Grid */}
        <Text style={styles.sectionLabel}>Weekly Schedule</Text>
        {DAY_NAMES.map((dayName, idx) => {
          const dow = idx + 1;
          const dayConfig = weekPlan[dow];
          const isExpanded = expandedDay === dow;
          const hasItems = dayConfig && dayConfig.items.length > 0;

          return (
            <View key={dow} style={[styles.dayCard, isExpanded && styles.dayCardExpanded]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isExpanded }} style={styles.dayHeader} onPress={() => toggleDay(dow)}>
                <View style={styles.dayHeaderLeft}>
                  <MaterialCommunityIcons
                    name={hasItems ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
                    size={22}
                    color={hasItems ? c.green : c.muted}
                  />
                  <View style={styles.dayCopy}>
                    <Text style={[styles.dayName, !hasItems && styles.dayNameInactive]}>{dayName}</Text>
                    {initialDraft && <Text style={styles.saveStatus}>{dayConfig?.label?.trim() || (hasItems ? "Workout" : "Rest day")}</Text>}
                  </View>
                </View>
                {hasItems && (
                  <Text style={styles.dayBadge}>
                    {dayConfig.items.length} item{dayConfig.items.length !== 1 ? "s" : ""}
                  </Text>
                )}
                <MaterialCommunityIcons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={22}
                  color={c.muted}
                />
              </Pressable>

              {isExpanded && (
                <View style={styles.dayExpanded}>
                  {/* Day label */}
                  <TextInput
                    maxLength={100}
                    accessibilityLabel={`${dayName} label`}
                    style={styles.dayLabelInput}
                    value={dayConfig?.label || ""}
                    onChangeText={(text) => updateDayLabel(dow, text)}
                    placeholder="Day label (e.g., Push Day)"
                    placeholderTextColor={c.muted}
                  />

                  <View>
                    {dayConfig?.items.map((item, index) => {
                      const name = item.exerciseName || item.muscleGroup;
                      return (
                        <SortablePlanExercise key={item.exerciseId ? `exercise-${item.exerciseId}` : `legacy-${item.id}`}
                          index={index} count={dayConfig.items.length} name={name}
                          rows={rows} scrollRef={scrollRef} scrollY={scrollY} contentHeight={contentHeight}
                          onDragging={setDragging} onMove={(from, to) => moveItem(dow, from, to)}>
                          {(handle) => (
                            <>
                              <View style={styles.itemRow}>
                                {handle}
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.itemMuscle}>{name}</Text>
                                  <Text style={styles.itemMetadata}>{item.exerciseId ? `${item.muscleGroup} · ${item.equipmentType?.toLowerCase().replace(/_/g, " ")}` : `Muscle goal · ${item.targetCount} exercises`}</Text>
                                </View>
                                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`}
                                  style={{ padding: 11 }} onPress={() => removeItem(dow, index)}>
                                  <MaterialCommunityIcons name="close-circle-outline" size={22} color={c.error} />
                                </Pressable>
                              </View>
                            </>
                          )}
                        </SortablePlanExercise>
                      );
                    })}
                  </View>
                  {!dayConfig?.items.length && <Text style={styles.addLabel}>Build this day with exercises from the full catalog.</Text>}
                  <Pressable accessibilityRole="button" style={styles.chip} onPress={() => setPickerDay(dow)}>
                    <Text style={styles.chipText}>+ Add Exercises</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}

        {!initialDraft && saveFailed && <Text accessibilityRole="alert" style={styles.saveError}>{atSplitLimit
          ? "You already have 10 splits, so this can’t be saved as a new one. Delete one on the Workout Splits page, then use Retry at the top."
          : "Your changes are still here. Use Retry at the top to save them."}</Text>}
      </Animated.ScrollView>
      </GestureHandlerRootView>
      {initialDraft && (
        <View style={styles.finalizeFooter}>
          {saveFailed && <Text accessibilityRole="alert" style={styles.saveError}>{atSplitLimit
            ? "You already have 10 splits, so this draft can’t be saved. Your draft is still here. Delete a split on the Workout Splits page first."
            : "Couldn’t save your plan. Your draft is still here. Try again."}</Text>}
          {!canFinalize && (
            <Text style={styles.saveStatus}>{!request.name ? "Enter a plan name to continue." : "Add an exercise to at least one day to continue."}</Text>
          )}
          <Pressable accessibilityRole="button" disabled={!canFinalize || saving || finalized}
            onPress={() => void finalize()} style={[styles.finalizeButton, (!canFinalize || saving || finalized) && styles.finalizeDisabled]}>
            <Text style={styles.finalizeText}>{saving ? "Saving plan…" : "Finalize plan"}</Text>
          </Pressable>
        </View>
      )}
      {pickerDay !== null && <PlanExercisePicker
        dayName={DAY_NAMES[pickerDay - 1]}
        existingIds={(weekPlan[pickerDay]?.items || []).flatMap(i => i.exerciseId ? [i.exerciseId] : [])}
        onClose={() => setPickerDay(null)} onAdd={exercises => {
          addExercises(pickerDay, exercises);
          setPickerDay(null);
        }}
      />}
      {choosingDay && <WorkoutSheet title="Add to Plan" subtitle={pendingExercise?.name ?? "Choose a workout day"} close={() => setChoosingDay(false)}>
        <View style={styles.addDays}>
          {exerciseLoadFailed ? (
            <WorkoutSheetButton label="Couldn’t load exercise · Retry" onPress={() => setLoadAttempt(attempt => attempt + 1)} />
          ) : !pendingExercise ? (
            <ActivityIndicator accessibilityLabel="Loading exercise" color={c.green} />
          ) : DAY_NAMES.map((name, index) => {
            const dayOfWeek = index + 1;
            const alreadyAdded = weekPlan[dayOfWeek]?.items.some(item => item.exerciseId === pendingExercise.id);
            return <WorkoutSheetButton key={name}
              label={alreadyAdded ? `${name} · Already in plan` : name}
              disabled={alreadyAdded}
              onPress={() => {
                addExercises(dayOfWeek, [pendingExercise]);
                setExpandedDay(dayOfWeek);
                setChoosingDay(false);
              }}
            />;
          })}
        </View>
      </WorkoutSheet>}
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  dayCopy: { flex: 1, gap: 2 },
  finalizeFooter: { paddingHorizontal: 20, paddingVertical: 12, gap: 8, borderTopWidth: 1, borderColor: c.line },
  finalizeButton: { minHeight: 48, justifyContent: "center", alignItems: "center", padding: 10, borderRadius: 14, backgroundColor: c.primary },
  finalizeDisabled: { opacity: 0.4 },
  finalizeText: { fontSize: 14, fontWeight: "700", color: c.onPrimary },
  addDays: { gap: 8, marginTop: 16 },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    backgroundColor: "transparent",
  },
  backButton: {
    minWidth: 30,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  title: {
    fontSize: 29,
    fontWeight: "800",
    color: c.forest,
  },
  nameSection: {
    marginBottom: 22,
    padding: 16,
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 21,
  },
  visibilityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: c.pale,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  visibilityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  visibilityLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: c.forest,
  },
  visibilityDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: c.muted,
    marginTop: 1,
  },
  label: {
    fontSize: 11,
    textTransform: "uppercase",
    fontWeight: "700",
    color: c.muted,
    marginBottom: 10,
  },
  nameInput: {
    backgroundColor: c.canvas,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.line,
    padding: 14,
    fontSize: 16,
    fontWeight: "600",
    color: c.forest,
  },
  dayCard: {
    backgroundColor: c.paper,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: c.line,
    marginBottom: 12,
    overflow: "hidden",
  },
  dayCardExpanded: { borderColor: c.green },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    paddingVertical: 12,
    minHeight: 64,
  },
  dayHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  dayName: {
    fontSize: 16,
    fontWeight: "700",
    color: c.forest,
  },
  dayNameInactive: {
    color: c.muted,
  },
  dayBadge: {
    fontSize: 12,
    fontWeight: "600",
    color: c.green,
    backgroundColor: c.pale,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 8,
  },
  dayExpanded: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  dayLabelInput: {
    backgroundColor: c.canvas,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: c.forest,
    marginTop: 10,
    marginBottom: 10,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  itemMuscle: {
    fontSize: 16,
    fontWeight: "600",
    color: c.forest,
    flex: 1,
  },
  itemMetadata: { color: c.muted, fontSize: 13, marginTop: 4, textTransform: "capitalize" },
  addLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: c.muted,
    marginTop: 10,
    marginBottom: 6,
  },
  chip: {
    backgroundColor: c.pale,
    borderRadius: 12,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: c.green,
  },
  sectionLabel: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", color: c.muted, marginBottom: 10 },
  headerStatus: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8 },
  subtitle: { color: c.muted, fontSize: 15, lineHeight: 21 },
  headerCopy: { flex: 1 },
  saveStatus: { color: c.muted, fontSize: 13, lineHeight: 19 },
  saveError: { color: c.error, fontSize: 13, fontWeight: "600" },
});
