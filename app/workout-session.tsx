import { finishGuestWorkout, localSessionResponses, mergeLocalSessions, saveGuestDraft, useGuestCatalog, useGuestData, type ActiveRest, type GuestDraft, type RestSetting } from "@/services/guestWorkouts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { usePreventRemove } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { Fragment, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";

import { ExerciseReplacementSheet, replacementDemos } from "@/components/exercise/equipment-demo-gallery";
import PlanExercisePicker from "@/components/PlanExercisePicker";
import { MattAvatar } from "@/components/matt/MattAvatar";
import { MattVoice } from "@/components/matt/MattVoice";
import { confirmMattVoice } from "@/services/aiConsent";
import { SortablePlanExercise } from "@/components/matt/SortablePlanExercise";
import { useGym } from "@/contexts/GymContext";
import { previousWorkoutSets } from "@/utils/previousWorkoutSets";
import { plannedSetTargets, TargetInput } from "@/components/matt/TargetFields";
import { WorkoutSheet, WorkoutSheetButton } from "@/components/workout/WorkoutSheet";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchExerciseHistory, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";
import type { Exercise } from "@/services/exerciseAPI";
import type { DayPlanResponse } from "@/services/planAPI";
import type { CreateSessionRequest, SessionResponse, SetDetail } from "@/services/sessionAPI";

import {
  coachQueue, describeTargets, loggerFields as fields, loggerVoiceState, logRow, rowValues, spokenLoggerChange,
  type LoggerCoach, type LoggerExercise as ExerciseBlock, type LoggerRow as Row,
} from "@/services/mattLogger";
import type { MattAction } from "@/services/mattWorkout";

const EXERCISE_NOTE_MAX_LENGTH = 1000;
const restColors = {
  ink: "#153F35",
  muted: "#597269",
  green: "#007D5A",
  trackOff: "#DCE5E0",
  control: "#EEF6F1",
  border: "#D9E6DE",
};

const REST_STEP_SECONDS = 15;
const MAX_REST_SECONDS = 300;
// Every rest timer starts on, at 2 minutes, a good default rest for big lifts,
// so members don't have to switch it on and set it before every workout.
const DEFAULT_REST: RestSetting = { enabled: true, seconds: 120 };

function restSetting(settings: Record<string, RestSetting>, key: string) {
  return settings[key] ?? DEFAULT_REST;
}

function formatCountdown(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const EMPTY_HISTORY: SessionResponse[] = [];

function equipmentLabel(type?: string | null) {
  const equipment = type?.trim();
  return equipment?.toUpperCase() === "NONE" ? "No equipment"
    : equipment?.toLowerCase().replace(/(^|_)([a-z])/g, (_, prefix, letter) =>
        (prefix ? " " : "") + letter.toUpperCase());
}

function buildBlocks(day: DayPlanResponse, catalog: Exercise[], history: SessionResponse[]): ExerciseBlock[] {
  const previous = previousWorkoutSets(history, day.dayOfWeek, new Date());
  const exercises = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  return [...day.items].sort((a, b) => a.sortOrder - b.sortOrder).map((item) => {
    const exercise = item.exerciseId == null ? undefined : exercises.get(item.exerciseId);
    const mode = exercise?.loggingMode ?? (item.muscleGroup.toLowerCase() === "cardio" ? "DURATION" : "WEIGHT_REPS");
    const past = item.exerciseId == null ? undefined : previous.get(item.exerciseId);
    const pastSets = [...(past?.setDetails ?? [])].sort((a, b) => a.setNumber - b.setNumber);
    const planned = mode === "DURATION" || mode === "DISTANCE_DURATION" ? [{}] : plannedSetTargets(item);
    const rows: Row[] = pastSets.length
      ? pastSets.map((set, key) => ({ key, previous: set }))
      : planned.map(({ reps, weightLbs }, key) => ({ key, reps: reps ?? undefined, weightLbs: weightLbs ?? undefined }));
    return {
      key: String(item.id),
      exerciseId: item.exerciseId ?? undefined,
      name: exercise?.name ?? item.exerciseName ?? item.muscleGroup,
      muscle: item.muscleGroup,
      equipment: equipmentLabel(exercise?.equipmentType || item.equipmentType),
      instructions: exercise?.instructions,
      mode,
      rows,
      hasPreviousSets: pastSets.length > 0,
    };
  });
}

export default function WorkoutSessionScreen() {
  const { user } = useAuth();
  const { coach } = useLocalSearchParams<{ coach?: string }>();
  const { activePlan, todayPlan, loading } = usePlan();
  const local = useGuestData();
  const publicCatalog = useGuestCatalog(!user);
  const localHistory = useMemo(() => localSessionResponses(local.sessions, user?.username ?? null),
    [local.sessions, user?.username]);
  const day = activePlan?.active
    ? activePlan.days.find((entry) => entry.dayOfWeek === (todayPlan?.dayOfWeek ?? (new Date().getDay() || 7)))
    : undefined;
  const { data: catalog, error, refresh } = useCachedResource(
    user && day?.items.some((item) => item.exerciseId != null)
      ? cacheKeys.planCatalog(user.username)
      : null,
    fetchPlanCatalog,
    { staleTime: STALE_MS.user },
  );

  const history = useCachedResource(
    user && day?.items.length ? cacheKeys.exerciseHistory(user.username) : null,
    fetchExerciseHistory,
    { staleTime: STALE_MS.user },
  );

  if (!user) {
    if (local.error) return <Message detail="Could not open workouts on this device." retry={() => router.replace("/workout")} />;
    if (!local.ready || loading) return <Message detail="Opening your workout…" busy />;
    const guestDay = day ?? { id: -1, dayOfWeek: new Date().getDay() || 7, label: null, items: [] };
    return <Logger key="guest" guestDraft={local.draft} day={guestDay} planName={day ? activePlan?.name ?? "" : ""}
      catalog={publicCatalog.data ?? []} history={localHistory} historyUnavailable={false} openMatt={coach === "matt"} />;
  }
  if (loading) return <Message detail="Loading your plan…" busy />;
  if (!day?.items.length) return <Message detail="You have no exercises scheduled today." />;
  if (day.items.some((item) => item.exerciseId != null) && !catalog) {
    if (error) return <Message detail="Could not load your exercises." retry={() => void refresh()} />;
    return <Message detail="Loading your exercises…" busy />;
  }
  if (history.loading) return <Message detail="Loading previous sets…" busy />;
  return <Logger key={user.username} day={day} planName={activePlan?.name ?? ""} catalog={catalog ?? []}
    openMatt={coach === "matt"} history={localHistory.length ? mergeLocalSessions(history.data ?? EMPTY_HISTORY, localHistory) : history.data ?? EMPTY_HISTORY} historyUnavailable={!!history.error && !history.data} />;
}

function Header({ action, label, disabled }: { action?: () => void; label?: string; disabled?: boolean }) {
  return (
    <View style={s.header}>
      <StatusBar style="dark" />
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Workout"
        style={s.back} onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}>
        <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
      </Pressable>
      <Text style={s.headerTitle} accessibilityRole="header">Today’s workout</Text>
      {action && (
        <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
          style={[s.finish, disabled && s.disabled]} onPress={action}>
          <Text style={s.finishText}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Message({ detail, busy, retry }: { detail: string; busy?: boolean; retry?: () => void }) {
  return (
    <View style={s.page}>
      <Header />
      <View style={s.content}>
        <Text style={s.detail}>{detail}</Text>
        {busy ? <ActivityIndicator color={c.green} /> : (
          <Pressable accessibilityRole="button" style={s.link}
            onPress={retry ?? (() => router.replace("/settings/plan"))}>
            <Text style={s.linkText}>{retry ? "Try again" : "Edit weekly plan"}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Logger({ day, planName, catalog, history, historyUnavailable, openMatt, guestDraft }: {
  guestDraft?: GuestDraft | null;
  openMatt: boolean; day: DayPlanResponse; planName: string; catalog: Exercise[]; history: SessionResponse[]; historyUnavailable: boolean;
}) {
  const navigation = useNavigation();
  const guest = guestDraft !== undefined;
  const { currentSession, saveWorkoutSessions } = useWorkout();
  const { gym } = useGym();
  const [blocks, setBlocks] = useState(() => guestDraft?.blocks ?? buildBlocks(day, catalog, history));
  const liveBlocks = useRef(blocks);
  const [exerciseMenuKey, setExerciseMenuKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const menuBlock = blocks.find((block) => block.key === exerciseMenuKey);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replacementKey, setReplacementKey] = useState<string | null>(null);
  const nextReplacement = useRef(0);
  const variations = useMemo(() => new Map(catalog.map((exercise) =>
    [exercise.id, replacementDemos(exercise, catalog)])), [catalog]);
  const replacementBlock = blocks.find((block) => block.key === replacementKey);
  const demos = variations.get(replacementBlock?.exerciseId ?? -1);
  const [coach, setCoach] = useState<LoggerCoach | null>(null);
  const liveCoach = useRef<LoggerCoach | null>(null);
  const nextRevision = useRef(0);
  const [equipmentClaim, setEquipmentClaim] = useState(0);
  const appliedHistory = useRef(history);
  const [startedAt, setStartedAt] = useState<number | null>(guestDraft?.startedAt ?? null);
  const [sessionId] = useState(() => guestDraft?.id ?? `plan-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [elapsed, setElapsed] = useState(0);
  // Rest timers sit between exercises, with none above the first: nobody rests before their first exercise.
  // Each timer is keyed by the exercise above it, so a changed timer moves with that exercise when cards
  // are reordered. Only changed timers are stored; the others use DEFAULT_REST.
  const [restSettings, setRestSettings] = useState<Record<string, RestSetting>>(guestDraft?.rest ?? {});
  const liveRestSettings = useRef(restSettings);
  const [activeRest, setActiveRest] = useState<ActiveRest | null>(guestDraft?.activeRest ?? null);
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = activeRest?.deadline;
  const nextRowKey = useRef(Math.max(1000, ...(guestDraft?.blocks.flatMap(block => block.rows.map(row => row.key)) ?? [])));
  const [dragging, setDragging] = useState(false);
  const scrollRef = useAnimatedRef<ComponentRef<typeof Animated.ScrollView>>();
  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const cardLayouts = useSharedValue<Record<number, { y: number; height: number }>>({});
  const listTop = useRef(0);
  const onScroll = useAnimatedScrollHandler((event) => { scrollY.value = event.contentOffset.y; });
  const [dirty, setDirty] = useState(guestDraft != null);
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  const checkedCount = blocks.reduce((total, block) =>
    total + block.rows.filter((row) => row.loggedAt).length, 0);

  useEffect(() => {
    if (appliedHistory.current === history || dirty || startedAt != null) return;
    appliedHistory.current = history;
    const updated = buildBlocks(day, catalog, history);
    liveBlocks.current = updated;
    setBlocks(updated);
  }, [catalog, day, dirty, history, startedAt]);

  useEffect(() => {
    if (startedAt == null || finished) return;
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [startedAt, finished]);

  useEffect(() => {
    if (restDeadline == null || finished) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((restDeadline - Date.now()) / 1000));
      setRestRemaining(remaining);
      if (remaining === 0) clearInterval(interval);
    };
    const interval = setInterval(update, 250);
    update();
    return () => clearInterval(interval);
  }, [restDeadline, finished]);

  useEffect(() => {
    if (!guest || finished || savingRef.current || (!dirty && startedAt == null)) return;
    void saveGuestDraft({ id: sessionId, blocks, startedAt, rest: restSettings, activeRest })
      .catch(() => setError("Could not save the draft on this device."));
  }, [guest, finished, dirty, blocks, startedAt, sessionId, restSettings, activeRest]);

  usePreventRemove((dirty || startedAt != null) && !finished, ({ data }) => {
    if (savingRef.current) return;
    if (guest) {
      Alert.alert("Leave workout?", "You can resume this workout later.", [
        { text: "Keep logging", style: "cancel" },
        { text: "Save and leave", onPress: () => {
          void saveGuestDraft({ id: sessionId, blocks, startedAt, rest: restSettings, activeRest })
            .then(() => navigation.dispatch(data.action), () => setError("Could not save this workout draft."));
        } },
        { text: "Discard", style: "destructive", onPress: () => {
          void saveGuestDraft(null).then(() => navigation.dispatch(data.action), () => setError("Could not discard this workout."));
        } },
      ]);
      return;
    }
    Alert.alert("Discard this workout?", "Sets entered in this workout will be lost.", [
      { text: "Keep logging", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const voice = coach && startedAt != null ? loggerVoiceState(blocks, coach, sessionId, startedAt) : null;
  const activeKey = voice?.current?.key;
  const activeIndex = blocks.findIndex((block) => block.key === activeKey);
  useEffect(() => {
    if (!activeKey) return;
    const frame = requestAnimationFrame(() => {
      const y = cardLayouts.value[activeIndex]?.y;
      if (y != null && (activeIndex > 0 || scrollY.value > listTop.current + y))
        scrollRef.current?.scrollTo({ y: listTop.current + y, animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeKey, activeIndex, cardLayouts, scrollRef, scrollY]);

  function publish(nextBlocks: ExerciseBlock[], nextCoach: LoggerCoach | null) {
    if (nextBlocks !== liveBlocks.current) {
      liveBlocks.current = nextBlocks;
      setBlocks(nextBlocks);
      setDirty(true);
      setError("");
    }
    liveCoach.current = nextCoach;
    setCoach(nextCoach);
  }

  const canStart = !currentSession && blocks.some((block) => block.exerciseId != null);
  function startMatt() {
    if (savingRef.current || (!canStart && startedAt == null)) return;
    confirmMattVoice(activateMatt, guest);
  }

  function activateMatt() {
    if (savingRef.current || (!canStart && startedAt == null)) return;
    const next: LoggerCoach = { revision: ++nextRevision.current, skipped: [], deferred: [] };
    const first = coachQueue(liveBlocks.current, next)[0];
    if (!first) return;
    Keyboard.dismiss();
    if (startedAt == null) setStartedAt(Date.now());
    publish(liveBlocks.current, { ...next, current: first.key });
  }

  const autoOpened = useRef(false);
  useEffect(() => {
    if (!openMatt || !canStart || autoOpened.current) return;
    autoOpened.current = true;
    startMatt();
  });

  function remainingCoach(nextBlocks: ExerciseBlock[], next: LoggerCoach, announcement?: string) {
    const current = coachQueue(nextBlocks, next)[0]?.key;
    return { ...next, current, revision: ++nextRevision.current, announcement };
  }

  function editRows(blockKey: string, edit: (rows: Row[]) => Row[], announcement?: string) {
    if (savingRef.current) return;
    const nextBlocks = liveBlocks.current.map((block) => block.key === blockKey
      ? { ...block, rows: edit(block.rows) }
      : block);
    const next = liveCoach.current;
    const changed = nextBlocks.find((block) => block.key === blockKey)!;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next, announcement ?? `Updated ${describeTargets(changed)}.`));
  }

  function patch(blockKey: string, key: number, change: Partial<Row>, announcement?: string) {
    editRows(blockKey, (rows) => rows.map((row) => row.key === key ? { ...row, ...change } : row), announcement);
  }

  function addSet(blockKey: string) {
    const key = nextRowKey.current++;
    editRows(blockKey, (rows) => [...rows, { key }]);
  }

  function moveBlock(from: number, to: number) {
    if (savingRef.current) return;
    const nextBlocks = reorder(liveBlocks.current, from, to);
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next, "Updated your exercise order."));
  }

  function claim(block: ExerciseBlock, defer?: string) {
    const next = liveCoach.current;
    if (!next || savingRef.current || !block.rows.some((row) => row.loggedAt == null)) return;
    const deferred = next.deferred.filter((key) => key !== block.key);
    if (defer && defer !== block.key && !deferred.includes(defer)) deferred.push(defer);
    publish(liveBlocks.current, remainingCoach(liveBlocks.current, {
      ...next, current: block.key, skipped: next.skipped.filter((key) => key !== block.key), deferred,
    }, `Got it. Switching to ${describeTargets(block)}. Do those sets look right?`));
  }

  function skip(block: ExerciseBlock) {
    const next = liveCoach.current;
    if (!next || savingRef.current) return;
    publish(liveBlocks.current, remainingCoach(liveBlocks.current, {
      ...next, skipped: [...next.skipped, block.key],
    }, `Skipping ${block.name}.`));
  }

  function completeSet(block: ExerciseBlock, row: Row, reported?: SetDetail) {
    if (savingRef.current || startedAt == null) return;
    const latestBlock = liveBlocks.current.find((item) => item.key === block.key);
    const latestRow = latestBlock?.rows.find((item) => item.key === row.key);
    if (!latestBlock || !latestRow || latestRow.loggedAt != null) return;
    patch(block.key, row.key, logRow(latestBlock, latestRow, reported), `Logged ${block.name}, set ${block.rows.indexOf(row) + 1}.`);
    startRestAfter(block.key);
  }

  // After a logged set, the timer below that exercise counts down. It's the rest after that exercise's sets,
  // so the first exercise still gets rest between its own sets. The last exercise has no timer below it,
  // so it uses the one above. No rest once every set is logged, or when that timer is switched off.
  function startRestAfter(blockKey: string) {
    const current = liveBlocks.current;
    const index = current.findIndex((item) => item.key === blockKey);
    const timer = index < 0 ? undefined : current[index < current.length - 1 ? index : index - 1];
    const setting = timer && restSetting(liveRestSettings.current, timer.key);
    const setsLeft = current.some((item) => item.rows.some((row) => row.loggedAt == null));
    if (!timer || !setting?.enabled || !setsLeft) {
      setActiveRest(null);
      return;
    }
    const now = Date.now();
    setRestRemaining(setting.seconds);
    setActiveRest({ key: timer.key, startedAt: now, deadline: now + setting.seconds * 1000 });
  }

  function changeRestSetting(key: string, change: (setting: RestSetting) => RestSetting) {
    const next = { ...liveRestSettings.current, [key]: change(restSetting(liveRestSettings.current, key)) };
    liveRestSettings.current = next;
    setRestSettings(next);
  }

  function toggleRest(key: string, running: boolean) {
    const enabled = !restSetting(liveRestSettings.current, key).enabled;
    changeRestSetting(key, (setting) => ({ ...setting, enabled }));
    if (!enabled && running) setActiveRest(null);
  }

  // While resting, ±15s changes this rest; otherwise it changes the timer's length
  function adjustRest(key: string, delta: number, running: boolean) {
    const now = Date.now();
    if (running && activeRest && activeRest.deadline > now) {
      const remainingMs = Math.min(MAX_REST_SECONDS * 1000, Math.max(0, activeRest.deadline - now + delta * 1000));
      setRestRemaining(Math.ceil(remainingMs / 1000));
      setActiveRest({ ...activeRest, deadline: now + remainingMs });
    } else {
      changeRestSetting(key, (setting) => ({
        ...setting, seconds: Math.min(MAX_REST_SECONDS, Math.max(REST_STEP_SECONDS, setting.seconds + delta)),
      }));
      if (running) setActiveRest(null);
    }
  }

  function voiceResult() {
    const next = liveCoach.current;
    if (!next || startedAt == null) throw new Error("Matt is off.");
    return loggerVoiceState(liveBlocks.current, next, sessionId, startedAt);
  }

  function onTranscript(text: string, revision: number) {
    const next = liveCoach.current;
    if (!next || next.revision !== revision || savingRef.current) return;
    const queue = coachQueue(liveBlocks.current, next);
    const change = spokenLoggerChange(text, queue);
    const block = change && queue.find((candidate) => candidate.key === change.key);
    if (!change || !block) return;
    if (change.type === "claim") {
      claim(block, change.defer);
    } else {
      const { reps, weight, index, all } = change;
      const count = change.adjustment == null ? change.count : block.rows.length + change.adjustment;
      const allowed = fields[block.mode].map(({ key }) => String(key));
      if ((reps != null && (!allowed.includes("reps") || !Number.isInteger(reps) || reps < 1 || reps > 1000)) ||
        (weight != null && (!allowed.includes("weightLbs") || weight < 0 || weight > 5000)))
        throw new Error("That target is out of range or does not apply to this exercise.");
      const rows = [...block.rows];
      if (count != null) {
        if (!Number.isInteger(count) || count < 1 || count > 100 || rows.slice(count).some((row) => row.loggedAt != null))
          throw new Error("Choose 1 to 100 sets and keep the sets you’ve already logged.");
        const defaults = rowValues(block, rows.find((row) => row.loggedAt == null) ?? rows[0]);
        rows.length = Math.min(rows.length, count);
        while (rows.length < count) rows.push({ key: nextRowKey.current++, ...defaults });
      }
      const target = index ?? rows.findIndex((row) => row.loggedAt == null);
      const updateTarget = (reps != null || weight != null);
      if (updateTarget && !all && (!rows[target] || rows[target].loggedAt != null))
        throw new Error("Choose a set that has not been logged yet.");
      const updated = rows.map((row, i) => updateTarget && row.loggedAt == null && (all || i === target)
        ? { ...row, ...(reps != null ? { reps } : {}), ...(weight != null ? { weightLbs: weight } : {}) }
        : row);
      editRows(block.key, () => updated);
    }
    return voiceResult();
  }

  async function act(action: MattAction, revision: number, values?: { reps?: number; weight?: number }) {
    const current = voiceResult();
    if (current.session.revision !== revision || savingRef.current) throw new Error("The workout has changed.");
    if (action === "end_session") {
      if (!liveBlocks.current.some((block) => block.rows.some((row) => row.loggedAt != null)))
        throw new Error("Log a set before finishing the workout.");
      if (!(await finish())) throw new Error("Could not save the workout. Try again.");
      return null;
    }
    const block = current.current;
    if (!block) throw new Error("There are no remaining sets.");
    const row = block.rows.find((item) => item.loggedAt == null)!;
    if (action === "set_completed") {
      completeSet(block, row, {
        ...(values?.reps != null ? { reps: values.reps } : {}),
        ...(block.mode === "WEIGHT_REPS" && values?.weight != null ? { weightLbs: values.weight } : {}),
      });
    } else if (action === "skip_exercise") {
      skip(block);
    } else if (action === "weight_updated") {
      const weight = values?.weight;
      if (block.mode !== "WEIGHT_REPS" || weight == null || !Number.isFinite(weight) || weight < 0 || weight > 5000)
        throw new Error("Give a valid load in pounds.");
      patch(block.key, row.key, { weightLbs: weight });
    } else if (action === "equipment_taken") {
      const alternative = current.session.queue[1];
      if (!alternative) throw new Error("There is no other exercise to switch to.");
      claim(liveBlocks.current.find((item) => item.key === alternative.instance)!, block.key);
    } else if (action === "equipment_claimed") {
      claim(block);
    } else {
      throw new Error("That action is unavailable in the workout log.");
    }
    return voiceResult().session;
  }

  function addExercises(exercises: Exercise[]) {
    if (savingRef.current) return;
    setPickerOpen(false);
    const currentBlocks = liveBlocks.current;
    const additions: ExerciseBlock[] = exercises
      .filter((exercise) => !currentBlocks.some((block) => block.exerciseId === exercise.id))
      .map((exercise) => ({
        key: `added-${exercise.id}`,
        exerciseId: exercise.id,
        name: exercise.name,
        muscle: exercise.muscleGroup,
        equipment: equipmentLabel(exercise.equipmentType),
        instructions: exercise.instructions,
        mode: exercise.loggingMode,
        rows: [{ key: nextRowKey.current++ }],
        hasPreviousSets: false,
      }));
    if (!additions.length) return;

    const nextBlocks = [...currentBlocks, ...additions];
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next));
  }

  function replaceExercise(exercise: Exercise) {
    if (savingRef.current) return;
    const block = liveBlocks.current.find((item) => item.key === replacementKey);
    if (!block) return;
    const completed = block.rows.filter((row) => row.loggedAt != null);
    const pending = block.rows.filter((row) => row.loggedAt == null);
    setReplacementKey(null);
    if (!pending.length) return;

    const replacement: ExerciseBlock = {
      key: completed.length ? `${block.key}-replacement-${++nextReplacement.current}` : block.key,
      exerciseId: exercise.id,
      name: exercise.name,
      muscle: exercise.muscleGroup,
      equipment: equipmentLabel(exercise.equipmentType),
      instructions: exercise.instructions,
      mode: exercise.loggingMode,
      hasPreviousSets: false,
      rows: pending.map((row) => ({
        key: nextRowKey.current++,
        reps: rowValues(block, row).reps,
      })),
    };
    const nextBlocks = liveBlocks.current.flatMap((item) => item.key !== block.key ? [item]
      : completed.length ? [{ ...block, rows: completed }, replacement] : [replacement]);
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, {
      ...next,
      current: replacement.key,
      skipped: next.skipped.filter((key) => key !== block.key),
      deferred: next.deferred.filter((key) => key !== block.key),
    }, `Switching to ${describeTargets(replacement)}. Do those sets look right?`));
  }

  function closeExerciseMenu() {
    Keyboard.dismiss();
    setExerciseMenuKey(null);
    setNoteDraft(null);
  }

  function openWorkout(block: ExerciseBlock) {
    closeExerciseMenu();
    if (block.exerciseId == null) router.push({ pathname: "/workout/library", params: { muscle: block.muscle } });
    else router.push({ pathname: "/exercise/[id]", params: { id: block.exerciseId } });
  }

  function openEquipment(block: ExerciseBlock) {
    closeExerciseMenu();
    if (block.exerciseId == null) {
      router.push("/equipment");
      return;
    }
    router.push({
      pathname: "/workout/equipment/[exercise]",
      params: { exercise: block.name, exerciseId: block.exerciseId, loggingMode: block.mode, muscle: block.muscle },
    });
  }

  function saveNote(block: ExerciseBlock, draft: string) {
    if (savingRef.current) return;
    const notes = draft.trim() || undefined;
    if (notes !== block.notes) {
      publish(liveBlocks.current.map((item) => item.key === block.key ? { ...item, notes } : item),
        liveCoach.current);
    }
    closeExerciseMenu();
  }

  async function finish() {
    const blocksToSave = liveBlocks.current;
    if (startedAt == null || savingRef.current || finished) return false;
    Keyboard.dismiss();
    savingRef.current = true;
    setSaving(true);
    setError("");
    const loggedRows = blocksToSave.flatMap((block) => block.rows)
      .filter((row) => row.loggedAt != null)
      .sort((a, b) => a.loggedAt! - b.loggedAt!);
    const finishedAt = Date.now();
    const lastRow = loggedRows[loggedRows.length - 1];
    const intervalStarts = new Map(loggedRows.map((row, index) =>
      [row, loggedRows[index - 1]?.loggedAt ?? startedAt]));

    const requests: CreateSessionRequest[] = blocksToSave.flatMap((block) => {
      if (block.exerciseId == null) return [];
      const logged = block.rows.filter((row) => row.loggedAt != null);
      if (!logged.length) return [];
      const setDetails = logged.map((row) =>
        Object.fromEntries(fields[block.mode].map(({ key }) => [key, row[key]])) as SetDetail);
      const starts = logged.map((row) => intervalStarts.get(row) ?? startedAt);
      const ends = logged.map((row) => row === lastRow ? finishedAt : row.loggedAt!);
      const secondsSinceStart = (time: number) => Math.max(0, Math.floor((time - startedAt) / 1000));
      const duration = ends.reduce((total, end, index) =>
        total + Math.max(0, secondsSinceStart(end) - secondsSinceStart(starts[index])), 0);
      return [{
        clientSessionId: `${sessionId}-${block.key}`,
        exerciseId: block.exerciseId,
        exerciseName: block.name,
        muscleGroup: block.muscle,
        startTime: Math.min(...starts),
        endTime: Math.max(...ends),
        durationSeconds: duration,
        notes: block.notes,
        setDetails,
      }];
    });
    try {
      if (guest) await finishGuestWorkout(requests);
      else if (requests.length) await saveWorkoutSessions(requests);
      publish(liveBlocks.current, null);
      setFinished(true);
      return true;
    } catch {
      setError("Could not save your workout. Try again.");
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (finished) return (
    <View style={s.page}>
      <Header />
      <View style={s.content}>
        <Text style={s.title}>{checkedCount ? "Workout saved" : "Workout ended"}</Text>
        {checkedCount ? (
          <>
            <Text style={s.detail}>{checkedCount} {checkedCount === 1 ? "set" : "sets"} logged. {guest ? "Saved on this device." : "History syncs when connected."}</Text>
            <Pressable accessibilityRole="button" style={s.link} onPress={() => router.replace("/history")}>
              <Text style={s.linkText}>View history</Text>
            </Pressable>
          </>
        ) : <Text style={s.detail}>No sets logged.</Text>}
      </View>
    </View>
  );

  const started = startedAt != null;
  const elapsedLabel = formatCountdown(elapsed);
  // The timer showing the current rest: its own, or the last one if its exercise was moved to the end
  const gapKeys = blocks.slice(0, -1).map((block) => block.key);
  const restGap = activeRest && (gapKeys.includes(activeRest.key) ? activeRest.key : gapKeys[gapKeys.length - 1]);
  const restTotal = activeRest ? Math.ceil((activeRest.deadline - activeRest.startedAt) / 1000) : 0;
  const restFraction = restTotal > 0 ? Math.min(1, restRemaining / restTotal) : 0;
  const sortable = { scrollRef, scrollY, contentHeight, onDragging: setDragging, disabled: saving };

  return (
    <GestureHandlerRootView style={s.page}>
      <KeyboardAvoidingView style={s.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Header label={started ? "Finish" : "Start"}
          action={started ? () => void finish() : () => setStartedAt(Date.now())}
          disabled={saving || (!started && !canStart)} />
        <View style={s.planHeading}>
          <View style={s.exerciseInfo}>
            {!!(day.label || planName) && <Text style={s.planTitle}>{day.label || planName}</Text>}
            <View style={s.progress}>
              {started && <Text accessibilityLabel={`Elapsed time ${elapsedLabel}`} style={s.timer}>{elapsedLabel}</Text>}
              <Text style={s.detail}>{saving ? "Saving…" : `${checkedCount} ${checkedCount === 1 ? "set" : "sets"} logged`}</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={coach ? "Stop Matt" : "Start Matt"}
            disabled={!coach && (saving || !canStart || !blocks.some((block) =>
              block.exerciseId != null && block.rows.some((row) => row.loggedAt == null)))}
            onPress={coach ? () => publish(liveBlocks.current, null) : startMatt}
            style={({ pressed }) => [s.mattButton, coach && s.mattRunning, pressed && s.disabled]}>
            {!coach && <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><MattAvatar size={30} /></View>}
            <Text style={[s.linkText, coach && s.mattActionText]}>{coach ? "Stop Matt" : "Matt"}</Text>
          </Pressable>
        </View>
        <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16}
          onContentSizeChange={(_, height) => { contentHeight.value = height; }} scrollEnabled={!dragging}
          contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {voice && (
            <View style={s.voicePanel}>
              <MattVoice compact guest={guest} onPreviewEnd={guest ? () => router.push("/login") : undefined} gym={guest ? null : gym} session={voice.session}
                opening={voice.opening} cueLine={voice.line} equipmentClaim={equipmentClaim} onTranscript={onTranscript} act={act} />
            </View>
          )}
          {!started && currentSession && <Text style={s.detail}>Finish the active exercise before starting this workout.</Text>}
          {historyUnavailable && <Text style={s.detail}>Previous sets are unavailable right now.</Text>}
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <View style={s.list} onLayout={({ nativeEvent }) => { listTop.current = nativeEvent.layout.y; }}>
            {blocks.map((block, index) => (
              <Fragment key={block.key}>
              <SortablePlanExercise index={index} count={blocks.length} name={block.name}
                rows={cardLayouts} onMove={moveBlock} {...sortable}>
                {(handle) => <View style={[s.card, activeKey === block.key && s.activeCard]}>
                  <View style={s.exerciseHeading}>
                    {handle || <View style={s.icon}><MaterialCommunityIcons name="dumbbell" size={22} color={c.green} /></View>}
                    <View style={s.exerciseInfo}>
                      <Text accessibilityRole="header" style={s.exercise}>{block.name}</Text>
                      <Text style={s.detail}>{[block.muscle, block.equipment].filter(Boolean).join(" · ")}</Text>
                      {activeKey === block.key && <Text style={s.linkText} accessibilityLiveRegion="polite">Coaching now</Text>}
                      {coach?.skipped.includes(block.key) && <Text style={s.detail}>Skipped</Text>}
                    </View>
                    {block.exerciseId != null && !!variations.get(block.exerciseId)?.length &&
                      block.rows.some((row) => row.loggedAt == null) && (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Replace ${block.name}`}
                          disabled={saving} style={s.info} onPress={() => {
                            Keyboard.dismiss();
                            setReplacementKey(block.key);
                          }}>
                          <MaterialCommunityIcons name="swap-horizontal" size={23} color={c.green} />
                        </Pressable>
                      )}
                    <Pressable accessibilityRole="button" accessibilityLabel={`About ${block.name}`}
                      disabled={saving} style={s.info} onPress={() => {
                        Keyboard.dismiss();
                        setExerciseMenuKey(block.key);
                      }}>
                      <MaterialCommunityIcons name="information-outline" size={23} color={c.green} />
                    </Pressable>
                  </View>
                  {!!block.notes && <Text style={s.detail}>{block.notes}</Text>}
                  {block.exerciseId == null ? (
                    <Pressable accessibilityRole="button" style={s.link}
                      onPress={() => router.push({ pathname: "/workout/library", params: { muscle: block.muscle } })}>
                      <Text style={s.linkText}>Browse exercises</Text>
                    </Pressable>
                  ) : (
                    <>
                      <SetTable block={block} started={started} saving={saving}
                        onAdd={() => addSet(block.key)}
                        onRemove={(key) => editRows(block.key, (rows) => rows.filter((row) => row.key !== key))}
                        onComplete={(row) => completeSet(block, row)}
                        onPatch={(key, change) => patch(block.key, key, change)} />
                      {coach && (() => {
                        const next = block.rows.find((row) => row.loggedAt == null);
                        const skipped = coach.skipped.includes(block.key);
                        return (
                          <View style={s.mattActions}>
                            <CoachButton label="Set done" block={block} primary disabled={saving || !next || skipped}
                              onPress={() => next && withSetAlert(() => completeSet(block, next))} />
                            <CoachButton label="I got the Equipment/I'm ready" block={block} disabled={saving || !next} onPress={() => {
                              setEquipmentClaim((previous) => previous + 1);
                              claim(block);
                            }} />
                            <CoachButton label="Skip exercise" block={block} disabled={saving || !next || skipped} onPress={() => skip(block)} />
                            <CoachButton label="End workout" block={block} disabled={saving || !checkedCount} onPress={() => {
                              Alert.alert("Finish this workout?", "Your completed sets will be saved.", [
                                { text: "Keep going", style: "cancel" },
                                { text: "Finish", onPress: () => void finish() },
                              ]);
                            }} />
                          </View>
                        );
                      })()}
                    </>
                  )}
                </View>}
              </SortablePlanExercise>
              {index < blocks.length - 1 && (
                <RestGap label={`${block.name} and ${blocks[index + 1].name}`} setting={restSetting(restSettings, block.key)}
                  running={restGap === block.key} remaining={restRemaining} fraction={restFraction} saving={saving}
                  onToggle={(running) => toggleRest(block.key, running)}
                  onAdjust={(delta, running) => adjustRest(block.key, delta, running)}
                  onSkip={() => setActiveRest(null)} />
              )}
              </Fragment>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={saving}
            style={[s.addExercise, saving && s.disabled]} onPress={() => {
              Keyboard.dismiss();
              setPickerOpen(true);
            }}>
            <Text style={s.linkText}>+ Add Exercise</Text>
          </Pressable>
        </Animated.ScrollView>
        {menuBlock && (
          <WorkoutSheet title={noteDraft == null ? "Exercise options" : "Exercise note"} subtitle={menuBlock.name}
            close={closeExerciseMenu}>
            <View style={s.exerciseMenu}>
              {noteDraft == null ? (
                <>
                  <WorkoutSheetButton label="Open Workout" onPress={() => openWorkout(menuBlock)} />
                  <WorkoutSheetButton label={gym ? "Open Equipment" : "Connect a gym"}
                    onPress={() => {
                      if (gym) openEquipment(menuBlock);
                      else {
                        closeExerciseMenu();
                        router.push("/settings/gym");
                      }
                    }} />
                  <WorkoutSheetButton label={menuBlock.notes ? "Edit note" : "Add note"}
                    disabled={menuBlock.exerciseId == null} onPress={() => setNoteDraft(menuBlock.notes ?? "")} />
                </>
              ) : (
                <>
                  <Text style={s.detail}>Log at least one set to save this note in History.</Text>
                  <TextInput accessibilityLabel="Exercise note" multiline maxLength={EXERCISE_NOTE_MAX_LENGTH}
                    style={s.noteInput} value={noteDraft} onChangeText={setNoteDraft}
                    placeholder="e.g. Use seat position 4" placeholderTextColor={c.muted} />
                  <WorkoutSheetButton label="Save note" disabled={saving}
                    onPress={() => saveNote(menuBlock, noteDraft)} />
                </>
              )}
            </View>
          </WorkoutSheet>
        )}
        {pickerOpen && (
          <PlanExercisePicker dayName="Today’s workout" addLabel="Add to workout"
            existingIds={blocks.flatMap((block) => block.exerciseId == null ? [] : [block.exerciseId])}
            onClose={() => setPickerOpen(false)} onAdd={addExercises} />
        )}
        {replacementBlock && !!demos?.length && (
          <ExerciseReplacementSheet name={replacementBlock.name} demos={demos}
            close={() => setReplacementKey(null)} replace={replaceExercise} />
        )}
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}

function reorder<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function CoachButton({ label, block, primary, disabled, onPress }: {
  label: string; block: ExerciseBlock; primary?: boolean; disabled: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${block.name}`}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [
        s.mattAction, primary && s.mattActionPrimary, (pressed || disabled) && s.disabled,
      ]}>
      <Text style={[s.linkText, primary && s.mattActionText]}>{label}</Text>
    </Pressable>
  );
}

function withSetAlert(action: () => void) {
  try {
    action();
  } catch (error) {
    Alert.alert("Set needs a value", error instanceof Error ? error.message : "Check the values for this set.");
  }
}

// A rest timer between two exercises: on/off, its length, and the countdown while resting after a set
function RestGap({ label, setting, running, remaining, fraction, saving, onToggle, onAdjust, onSkip }: {
  label: string;
  setting: RestSetting;
  running: boolean;
  remaining: number;
  fraction: number;
  saving: boolean;
  onToggle: (running: boolean) => void;
  onAdjust: (delta: number, running: boolean) => void;
  onSkip: () => void;
}) {
  const resting = running && remaining > 0;
  const adjustable = resting ? remaining : setting.seconds;
  return (
    <View style={[s.restGap, resting && s.restGapActive]}>
      <View style={s.restRow}>
        <View style={s.restHeading}>
          <MaterialCommunityIcons name="timer-outline" size={18} color={restColors.green} />
          {resting ? (
            <Text style={s.restGapCountdown}>{formatCountdown(remaining)}</Text>
          ) : (
            <Text accessibilityLiveRegion="polite" style={s.restStatus}>
              {!setting.enabled ? "Rest off" : running ? "Rest complete" : (
                <>Rest <Text style={s.restDuration}>{formatCountdown(setting.seconds)}</Text></>
              )}
            </Text>
          )}
        </View>
        <View style={s.restActions}>
          {setting.enabled && [-REST_STEP_SECONDS, REST_STEP_SECONDS].map((delta) => {
            const subtracting = delta < 0;
            const disabled = saving || (subtracting
              ? !resting && adjustable <= REST_STEP_SECONDS
              : adjustable >= MAX_REST_SECONDS);
            return (
              <Pressable key={delta} accessibilityRole="button" hitSlop={{ top: 4, bottom: 4 }}
                accessibilityLabel={`${subtracting ? "Subtract 15 seconds from" : "Add 15 seconds to"} rest between ${label}`}
                disabled={disabled}
                style={({ pressed }) => [s.restButton, (pressed || disabled) && s.disabled]}
                onPress={() => onAdjust(delta, running)}>
                <Text style={s.restButtonText}>{subtracting ? "−15s" : "+15s"}</Text>
              </Pressable>
            );
          })}
          {resting && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Skip rest between ${label}`}
              disabled={saving} hitSlop={{ top: 4, bottom: 4 }}
              style={({ pressed }) => [s.restButton, s.restSkip, (pressed || saving) && s.disabled]}
              onPress={onSkip}>
              <Text style={s.restSkipText}>Skip</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="switch" accessibilityLabel={`Rest timer between ${label}`}
            accessibilityState={{ checked: setting.enabled, disabled: saving }} disabled={saving}
            style={({ pressed }) => [s.restToggle, (pressed || saving) && s.disabled]}
            onPress={() => onToggle(running)}>
            <View style={[s.restToggleTrack, setting.enabled && s.restToggleOn]}>
              <View style={s.restToggleThumb} />
            </View>
          </Pressable>
        </View>
      </View>
      {resting && (
        <View accessible={false} style={s.restTrack}>
          <View style={[s.restFill, { width: `${fraction * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

function SetTable({ block, started, saving, onAdd, onRemove, onPatch, onComplete }: {
  block: ExerciseBlock;
  started: boolean;
  saving: boolean;
  onAdd: () => void;
  onRemove: (key: number) => void;
  onPatch: (key: number, change: Partial<Row>) => void;
  onComplete: (row: Row) => void;
}) {
  const columns = fields[block.mode];

  function toggle(row: Row) {
    if (row.loggedAt != null) {
      onPatch(row.key, { loggedAt: undefined });
      return;
    }
    withSetAlert(() => onComplete(row));
  }

  return (
    <>
      {block.hasPreviousSets && <Text style={s.previous}>Previous sets from this weekday</Text>}
      <View style={s.setRow}>
        <Text style={[s.column, s.setNumber]}>Set</Text>
        {columns.map(({ key, label }) => <Text key={key} style={[s.column, s.field]}>{label}</Text>)}
        <View style={s.rowActions} />
      </View>
      <View style={s.setList}>
        {block.rows.map((row, index) => (
          <View key={row.key} style={[s.setRow, row.loggedAt != null && s.checkedRow]}>
            <Text style={[s.setNumber, s.number]}>{index + 1}</Text>
            {columns.map((field) => (
              <View key={field.key} style={s.field} pointerEvents={saving ? "none" : "auto"}>
                <TargetInput label={`${block.name}, set ${index + 1}, ${field.label}`}
                  value={row[field.key]} placeholder={row.previous?.[field.key]?.toString()}
                  min={"min" in field ? field.min : undefined} max={field.max} decimal={field.decimal}
                  onChange={(value) => onPatch(row.key, { [field.key]: value ?? undefined, loggedAt: undefined })} />
                {row.previous?.[field.key] != null && row[field.key] != null && (
                  <Text style={s.previous} accessibilityLabel={`Previous ${field.label}: ${row.previous[field.key]}`}>
                    Prev {row.previous[field.key]}
                  </Text>
                )}
              </View>
            ))}
            <View style={s.rowActions}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`Log ${block.name} set ${index + 1}`}
                accessibilityState={{ checked: row.loggedAt != null, disabled: saving || !started }}
                disabled={saving || !started} style={[s.check, row.loggedAt != null && s.checkSelected, !started && s.disabled]}
                onPress={() => toggle(row)}>
                <MaterialCommunityIcons name="check" size={21} color={row.loggedAt != null ? c.paper : c.green} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${block.name} set ${index + 1}`}
                disabled={saving} style={s.info} onPress={() => onRemove(row.key)}>
                <MaterialCommunityIcons name="minus-circle-outline" size={20} color={c.muted} />
              </Pressable>
            </View>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Add set to ${block.name}`}
        disabled={saving || block.rows.length >= 100} onPress={onAdd}
        style={[s.add, block.rows.length >= 100 && s.disabled]}>
        <MaterialCommunityIcons name="plus" size={20} color={c.green} />
        <Text style={s.linkText}>Add set</Text>
      </Pressable>
    </>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  header: { backgroundColor: c.canvas, paddingHorizontal: 20, paddingTop: 18, alignItems: "center", flexDirection: "row", gap: 12 },
  back: { minWidth: 30, minHeight: 44, justifyContent: "center", alignItems: "flex-start" },
  headerTitle: { flex: 1, color: c.forest, fontSize: 29, fontWeight: "800" },
  finish: { paddingHorizontal: 16, minHeight: 44, justifyContent: "center", borderRadius: 13, backgroundColor: c.lime },
  finishText: { color: c.forest, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  content: { padding: 20, gap: 12, paddingBottom: 36 },
  title: { color: c.forest, fontSize: 30, fontWeight: "800", letterSpacing: -0.6 },
  planTitle: { color: c.forest, fontSize: 17, fontWeight: "700" },
  detail: { color: c.muted, fontSize: 14 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  addExercise: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: c.pale },
  linkText: { color: c.green, fontWeight: "700" },
  planHeading: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  mattButton: { minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, backgroundColor: c.pale },
  mattRunning: { backgroundColor: c.green },
  restGap: {
    marginHorizontal: 12, paddingHorizontal: 10, paddingVertical: 2,
    borderRadius: 12, borderWidth: 1, borderColor: restColors.border, backgroundColor: c.paper,
  },
  restGapActive: { paddingBottom: 8, borderColor: restColors.green },
  restGapCountdown: { color: restColors.ink, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  restRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", minHeight: 44, columnGap: 8 },
  restHeading: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  restToggle: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  restToggleTrack: { width: 44, height: 28, borderRadius: 14, padding: 3, backgroundColor: restColors.trackOff },
  restToggleOn: { alignItems: "flex-end", backgroundColor: restColors.green },
  restToggleThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.paper },
  restStatus: { color: restColors.muted, fontSize: 14, fontWeight: "500" },
  restDuration: { color: restColors.ink, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  restActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  restButton: {
    minHeight: 36, minWidth: 50, paddingHorizontal: 8, paddingVertical: 6,
    alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: restColors.control,
  },
  restButtonText: { color: restColors.green, fontSize: 14, fontWeight: "700" },
  restSkip: { backgroundColor: restColors.green },
  restSkipText: { color: c.paper, fontSize: 14, fontWeight: "700" },
  restTrack: { height: 4, marginTop: 8, backgroundColor: restColors.control, borderRadius: 2, overflow: "hidden" },
  restFill: { height: "100%", backgroundColor: restColors.green },
  exerciseMenu: { marginTop: 12, gap: 10 },
  noteInput: {
    minHeight: 100, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12,
    color: c.forest, fontSize: 16, textAlignVertical: "top",
  },
  voicePanel: { padding: 12, backgroundColor: c.pale, borderRadius: 12 },
  activeCard: { borderWidth: 2, borderColor: c.green },
  mattActions: { gap: 6, marginTop: 4 },
  mattAction: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: c.pale },
  mattActionPrimary: { backgroundColor: c.green },
  mattActionText: { color: c.paper },
  card: { backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderRadius: 20, padding: 14, gap: 8 },
  exerciseHeading: { flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 4 },
  exerciseInfo: { flex: 1, gap: 3 },
  icon: { backgroundColor: c.pale, borderRadius: 12, width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  exercise: { color: c.green, fontSize: 18, fontWeight: "800" },
  setRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10 },
  checkedRow: { backgroundColor: c.pale },
  column: { color: c.muted, fontSize: 12, textAlign: "center", fontWeight: "700" },
  setNumber: { width: 32, textAlign: "center" },
  number: { color: c.forest, fontWeight: "700" },
  field: { flex: 1, minWidth: 0 },
  rowActions: { width: 88, flexDirection: "row", alignItems: "center" },
  info: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  progress: { flexDirection: "row", alignItems: "center", gap: 12 },
  timer: { color: c.forest, fontSize: 19, fontWeight: "700", fontVariant: ["tabular-nums"] },
  previous: { color: "#66736C", fontSize: 12 },
  list: { gap: 12 },
  setList: { gap: 6 },
  add: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: c.canvas, borderRadius: 10 },
  check: { width: 44, height: 44, borderRadius: 10, backgroundColor: c.canvas, justifyContent: "center", alignItems: "center" },
  checkSelected: { backgroundColor: c.green },
  error: { color: "#922C2C" },
});
