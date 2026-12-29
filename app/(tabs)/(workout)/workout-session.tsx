import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { localSessionResponses, mergeLocalSessions, saveGuestRoutine, useGuestCatalog, useGuestData, type RestSetting } from "@/services/guestWorkouts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View, type AlertButton } from "react-native";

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
import EditToggle from "@/components/workout/EditToggle";
import SessionTimerBox from "@/components/workout/SessionTimer";
import WeekdayStrip from "@/components/workout/WeekdayStrip";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { useDaySessions, type DaySessionActions } from "@/hooks/useDaySessions";
import { cacheKeys, fetchExerciseHistory, fetchPlanCatalog, fetchSplits, STALE_MS } from "@/services/cachedResources";
import { isLive, newSessionId, wasResumed, type DaySession, type StoredDaySession } from "@/services/daySessions";
import type { Exercise } from "@/services/exerciseAPI";
import { planAPI, type DayPlanResponse, type WorkoutPlanResponse } from "@/services/planAPI";
import { planWithExercisesOnDay, planWithWorkoutDay, syncChangesPlan, workoutShape } from "@/services/planDays";
import { isSplitLimit } from "@/services/planErrors";
import { addRestTime, continueRest, pauseRest, restLeftMs } from "@/utils/restTimer";
import { continueTimer, pauseTimer, restartTimer, setTimerTime, STOPPED_TIMER, type SessionTimer } from "@/utils/sessionTimer";
import { isRestDay, splitOnDay, type DaySplit } from "@/utils/splitDays";
import { dateFromIso, dayName, dayOfWeekOf, isoDate, weekDates } from "@/utils/weekdays";
import type { SessionResponse, SetDetail } from "@/services/sessionAPI";

import {
  coachQueue, describeTargets, loggerFields as fields, loggerVoiceState, logRow, rowValues, spokenLoggerChange,
  type LoggerCoach, type LoggerExercise as ExerciseBlock, type LoggerRow as Row,
} from "@/services/mattLogger";
import type { MattAction } from "@/services/mattWorkout";

const EXERCISE_NOTE_MAX_LENGTH = 1000;
const createRestColors = (themeColors: AppColors) => ({
  ink: themeColors.forest,
  muted: themeColors.muted,
  green: themeColors.green,
  trackOff: themeColors.line,
  control: themeColors.pale,
  border: themeColors.line,
});

const REST_STEP_SECONDS = 15;
const MAX_REST_SECONDS = 300;
// Every rest timer starts on, at 2 minutes, a good default rest for big lifts,
// so members don't have to switch it on and set it before every workout.
const DEFAULT_REST: RestSetting = { enabled: true, seconds: 120 };
const NO_REST_CHANGES: Record<string, RestSetting> = {};

function restSetting(settings: Record<string, RestSetting>, key: string) {
  return settings[key] ?? DEFAULT_REST;
}

function formatCountdown(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const EMPTY_HISTORY: SessionResponse[] = [];

// What the weekday strip needs: the day on screen, today, this week's dates ("2026-12-14" … Sunday's),
// how to ask for another day, and the day whose workout is live (its green dot), when it's in this week
type DayNav = { selected: number; today: number; dates: string[]; onSelect: (dayOfWeek: number) => void; live?: number };
// Where Sync writes a day's workout: into `plan`, the current split, or with no current split (plan
// null) into a new one. null: no Sync, on an earlier day that follows another split.
type SyncTarget = { plan: WorkoutPlanResponse | null } | null;

// "Today" for today, otherwise the day's name ("Tuesday"). Mario's choice; it was "Today’s workout".
function workoutTitle(dayOfWeek: number, today: number) {
  return dayOfWeek === today ? "Today" : dayName(dayOfWeek);
}

// "today’s" or "Monday’s", for alerts
function possessive(dayOfWeek: number, today: number) {
  return dayOfWeek === today ? "today’s" : `${dayName(dayOfWeek)}’s`;
}

function equipmentLabel(type?: string | null) {
  const equipment = type?.trim();
  return equipment?.toUpperCase() === "NONE" ? "No equipment"
    : equipment?.toLowerCase().replace(/(^|_)([a-z])/g, (_, prefix, letter) =>
        (prefix ? " " : "") + letter.toUpperCase());
}

// The plan's exercises for a day, ready to log. "Previous" sets come from the last workout on the same
// weekday before `date`, so a day earlier this week doesn't show its own sets as last week's.
function buildBlocks(day: DayPlanResponse, catalog: Exercise[], history: SessionResponse[], date: Date): ExerciseBlock[] {
  const previous = previousWorkoutSets(history, day.dayOfWeek, date);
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
  const owner = user?.username ?? null;
  const { coach } = useLocalSearchParams<{ coach?: string }>();
  const { activePlan, loading } = usePlan();
  const local = useGuestData();
  const publicCatalog = useGuestCatalog(!user);
  const localHistory = useMemo(() => localSessionResponses(local.sessions, owner), [local.sessions, owner]);
  // Every started day's workout, kept on the phone (and for members on the backend too)
  const { state, live, actions, refreshWeek } = useDaySessions(owner);
  // Today comes from the phone's clock (not the server's), so the strip's dates and "today" always agree
  const now = new Date();
  const today = dayOfWeekOf(now);
  const dates = weekDates(now).map(isoDate);

  // Members: pick up workouts started, finished or reset on another phone
  useEffect(() => { void refreshWeek().catch(() => {}); }, [refreshWeek]);

  // The live workout's day, when it's in this week's strip (one from last week, still live after
  // Sunday midnight, isn't)
  const liveDay = live && dates[live.dayOfWeek - 1] === live.date ? live.dayOfWeek : undefined;
  // The day shown first: the live workout's day when it's in this week (so "Resume workout" lands on
  // it), otherwise today. Chosen once, so finishing that workout doesn't move the screen to another day.
  const firstDay = useRef<number | null>(null);
  if (firstDay.current == null && state.ready) {
    firstDay.current = liveDay ?? today;
  }
  // null until the member taps a day in the strip
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const selectedDay = chosenDay ?? firstDay.current ?? today;
  const date = dates[selectedDay - 1];
  const session = state.sessions[date];
  const days: DayNav = { selected: selectedDay, today, dates, onSelect: setChosenDay, live: liveDay };
  // "Start workout with Matt" opens Matt for the first day shown, not again after switching days
  const openMatt = coach === "matt" && chosenDay == null;
  // An inactive plan isn't the member's current week
  const currentPlan = activePlan?.active ? activePlan : null;
  // Members' splits and this week's switches: a day before today follows the split that was current
  // then, so a switch on the Workout Splits page changes today and the days after only
  const splitList = useCachedResource(user ? cacheKeys.user(user.username, "splits") : null, fetchSplits,
    { staleTime: STALE_MS.user });
  const daySplit: DaySplit = user
    ? splitOnDay(date, dates[today - 1], currentPlan?.id ?? null, splitList.data)
    : { kind: "current" };
  const dayPlan = daySplit.kind === "current" ? currentPlan : daySplit.kind === "earlier" ? daySplit.plan : null;
  const day = dayPlan?.days.find((entry) => entry.dayOfWeek === selectedDay);
  // Sync writes into the split this day follows when that's the current one, or starts a split when
  // there's none. An earlier day that follows another split, or a deleted one, has no Sync.
  const syncTo: SyncTarget = daySplit.kind === "current" ? { plan: currentPlan } : null;

  // The workout's id. A day that hasn't started gets one made up here, so the Logger below keeps its
  // key (and Matt, menus and scroll position) when Start creates the workout with it. After a Reset
  // the day gets a new one, and with it a fresh Logger showing the plan.
  const pendingIds = useRef<Record<string, string>>({});
  let sessionId: string;
  if (session) {
    delete pendingIds.current[date];
    sessionId = session.id;
  } else {
    sessionId = pendingIds.current[date] ??= newSessionId();
  }

  const { data: catalog, error, refresh } = useCachedResource(
    user && (session || day?.items.some((item) => item.exerciseId != null))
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

  // A started workout opens from its saved copy; the plan, catalog and previous sets only shape a day
  // that hasn't started, so they don't hold it up
  const emptyDay = { id: -1, dayOfWeek: selectedDay, label: null, items: [] };
  if (!user) {
    if (local.error) return <Message days={days} detail="Could not open workouts on this device." retry={() => router.replace("/workout")} />;
    if (!local.ready || loading || !state.ready) return <Message days={days} detail="Opening your workout…" busy />;
    if (!session && !day?.items.length) return <EmptyDay key={selectedDay} days={days} split={daySplit} />;
    return <Logger key={`guest:${date}:${sessionId}`} days={days} date={date} day={day ?? emptyDay} session={session}
      sessionId={sessionId} live={live} actions={actions} guest catalog={publicCatalog.data ?? []}
      history={localHistory} historyUnavailable={false} openMatt={openMatt} syncTo={syncTo} />;
  }
  // An earlier day waits for the splits list (only the first time: it's saved after that)
  if (loading || (!session && date < dates[today - 1] && splitList.loading)) {
    return <Message days={days} detail="Loading your plan…" busy />;
  }
  if (!state.ready) return <Message days={days} detail="Opening your workout…" busy />;
  if (!session && !day?.items.length) return <EmptyDay key={selectedDay} days={days} split={daySplit} />;
  if (!session && day?.items.some((item) => item.exerciseId != null) && !catalog) {
    if (error) return <Message days={days} detail="Could not load your exercises." retry={() => void refresh()} />;
    return <Message days={days} detail="Loading your exercises…" busy />;
  }
  if (!session && history.loading) return <Message days={days} detail="Loading previous sets…" busy />;
  // Keyed by day and workout, so another day, or a reset, starts from that day's plan
  return <Logger key={`${user.username}:${date}:${sessionId}`} days={days} date={date} day={day ?? emptyDay}
    session={session} sessionId={sessionId} live={live} actions={actions} guest={false} catalog={catalog ?? []}
    openMatt={openMatt} history={localHistory.length ? mergeLocalSessions(history.data ?? EMPTY_HISTORY, localHistory) : history.data ?? EMPTY_HISTORY}
    historyUnavailable={!!history.error && !history.data} syncTo={syncTo} />;
}

function Header({ title, action, label, disabled, extra, busy, splits = true }: {
  title: string; action?: () => void; label?: string; disabled?: boolean;
  // Shown just before the Start/Finish button (the Reset button)
  extra?: ReactNode;
  // Saving: the swap icon waits too, so the page doesn't change halfway
  busy?: boolean;
  // The swap icon. A day's workout shows it only while Edit is on; pages without Edit always show it.
  splits?: boolean;
}) {
  const { user } = useAuth();
  const { dark } = useDisplay();
  const themeColors = useAppColors();
  const s = useThemedStyles(createS);
  return (
    <View style={s.header}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Workout"
        style={s.back} onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}>
        <MaterialCommunityIcons name="chevron-left" size={26} color={themeColors.green} />
      </Pressable>
      {/* "Wednesday" shrinks rather than wrapping next to the buttons, a bit more when all three show */}
      <Text style={s.headerTitle} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{title}</Text>
      {/* Members only: guests keep one plan on the phone, so there's nothing to switch to */}
      {user && splits && (
        <Pressable accessibilityRole="button" accessibilityLabel="Workout splits"
          accessibilityHint="Opens your splits, where you can switch, add or delete one"
          disabled={busy} accessibilityState={{ disabled: !!busy }} onPress={() => router.push("/(tabs)/(workout)/workout-splits")}
          style={({ pressed }) => [s.reset, (pressed || busy) && s.disabled]}>
          <MaterialCommunityIcons name="swap-horizontal" size={24} color={themeColors.green} />
        </Pressable>
      )}
      {extra}
      {action && (
        <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
          style={[s.finish, disabled && s.disabled]} onPress={action}>
          <Text style={s.finishText}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
}

// Loading and error states. The weekday strip stays usable, so a slow or broken day never traps the member.
function Message({ days, detail, busy, retry }: { days: DayNav; detail: string; busy?: boolean; retry?: () => void }) {
  const themeColors = useAppColors();
  const s = useThemedStyles(createS);
  return (
    <View style={s.page}>
      <Header title={workoutTitle(days.selected, days.today)} />
      <WeekdayStrip selected={days.selected} today={days.today} live={days.live} onSelect={days.onSelect} />
      <View style={s.content}>
        <Text style={s.detail}>{detail}</Text>
        {busy ? <ActivityIndicator color={themeColors.green} /> : !!retry && (
          <Pressable accessibilityRole="button" style={s.link} onPress={retry}>
            <Text style={s.linkText}>Try again</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// A day with no exercises planned. Exercises added here are saved into the weekly plan for this
// weekday (Mario's choice), so the day is ready every week without opening the plan editor.
// Once the plan is saved, the screen sees exercises on this day and shows the normal workout instead.
// An earlier day that follows another split than the current one (see splitOnDay) only says why
// it's empty: exercises added here would go to the current split, which that day doesn't show.
function EmptyDay({ days, split }: { days: DayNav; split: DaySplit }) {
  const themeColors = useAppColors();
  const s = useThemedStyles(createS);

  const { user } = useAuth();
  const { activePlan, refreshActivePlan, refreshTodayPlan } = usePlan();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dayOfWeek = days.selected;
  const name = dayName(dayOfWeek);

  async function addToPlan(exercises: Exercise[]) {
    setPickerOpen(false);
    if (!exercises.length) return;
    setSaving(true);
    setError("");
    try {
      // An inactive plan isn't the member's current week, so a new plan is started instead
      const plan = activePlan?.active ? activePlan : null;
      const request = planWithExercisesOnDay(plan, dayOfWeek, exercises);
      if (!user) {
        // Guests keep their plan on the phone; the plan context picks the change up by itself
        await saveGuestRoutine(request);
      } else {
        // With no current split, this starts one, which counts toward the 10
        if (plan) await planAPI.updatePlan(plan.id, request);
        else await planAPI.createPlan(request);
        // Reload the plan everywhere (this screen, the Workout tab's targets, the plan editor)
        await Promise.all([refreshActivePlan(), refreshTodayPlan()]);
      }
    } catch (failure) {
      setError(isSplitLimit(failure)
        ? "You already have 10 splits, so a new one can’t start here. Switch to one with the swap icon, or delete one there."
        : "Couldn’t save these exercises to your plan. Try again.");
    } finally {
      setSaving(false);
    }
  }

  // The split this day follows, when it's still there (a deleted one isn't)
  const followed = split.kind === "earlier" ? split.plan : split.kind === "current" && activePlan?.active ? activePlan : null;
  // A day that split has off, while it has exercises on other days (Push Pull Legs' Sunday)
  const restDay = isRestDay(followed, dayOfWeek);
  // Why an earlier day is empty when it follows another split than the current one
  const earlierDetail = split.kind === "earlier"
    ? `${name} follows ${split.plan.name}, the split you had then. ${restDay ? `It has ${name} off.` : "It has nothing planned that day."}`
    : split.kind === "deleted" ? `${name} followed a split you’ve since deleted.`
    : null;
  const addDetail = user && !activePlan?.active
    ? "You have no current split. Add exercises here to start a new one, or tap the swap icon above to pick one of yours."
    : restDay && followed
      ? `${followed.name} has ${name} off. To train anyway, add exercises here and they’re saved to your weekly plan, so every ${name} starts with them.`
      : `Add exercises here and they’re saved to your weekly plan, so every ${name} starts with them.`;
  return (
    <View style={s.page}>
      <Header title={workoutTitle(dayOfWeek, days.today)} busy={saving} />
      <WeekdayStrip selected={days.selected} today={days.today} live={days.live} onSelect={days.onSelect} disabled={saving} />
      <View style={s.content}>
        <Text style={s.emptyTitle}>{restDay ? "Rest day" : `No exercises planned for ${dayOfWeek === days.today ? "today" : name}`}</Text>
        {earlierDetail ? <Text style={s.detail}>{earlierDetail}</Text> : <>
          <Text style={s.detail}>{addDetail}</Text>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <Pressable accessibilityRole="button" disabled={saving} accessibilityState={{ disabled: saving }}
            style={[s.addExercise, saving && s.disabled]} onPress={() => setPickerOpen(true)}>
            {saving ? <ActivityIndicator accessibilityLabel="Saving to your plan" color={themeColors.green} />
              : <Text style={s.linkText}>+ Add Exercises</Text>}
          </Pressable>
        </>}
      </View>
      {pickerOpen && (
        <PlanExercisePicker dayName={name} addLabel={`Add to ${name}`} existingIds={[]}
          onClose={() => setPickerOpen(false)} onAdd={(exercises) => void addToPlan(exercises)} />
      )}
    </View>
  );
}

// iOS can't show an alert while another one is closing, so a second alert in a row waits this long
const ALERT_GAP_MS = 350;

function Logger({ days, date, day, session, sessionId, live, actions, catalog, history, historyUnavailable, openMatt, guest, syncTo }: {
  days: DayNav;
  // This day's date ("2026-12-16") and its plan, which is what the day shows until Start
  date: string;
  day: DayPlanResponse;
  // This day's workout once it has started, and the id Start gives it
  session?: StoredDaySession;
  sessionId: string;
  // The member's live workout, on whichever day it is
  live?: StoredDaySession;
  actions: DaySessionActions;
  catalog: Exercise[];
  history: SessionResponse[];
  historyUnavailable: boolean;
  openMatt: boolean;
  guest: boolean;
  syncTo: SyncTarget;
}) {
  const themeColors = useAppColors();
  const s = useThemedStyles(createS);
  const { currentSession } = useWorkout();
  const { refreshActivePlan, refreshTodayPlan } = usePlan();
  const { gym } = useGym();
  // Before Start the day is a preview of the plan (with the last same-weekday sets as hints), where
  // nothing can be logged. Edit's tools can still change it: the first change saves it on this phone as
  // the day's workout (EDITING). Start makes it live, and from then on every change is saved as it's made.
  const preview = useMemo(() => buildBlocks(day, catalog, history, dateFromIso(date)), [day, catalog, history, date]);
  const blocks = session?.blocks ?? preview;
  const restSettings = session?.rest ?? NO_REST_CHANGES;
  const activeRest = session?.activeRest ?? null;
  // "Session live": sets can be typed and logged only while it's live. A finished one stays on screen as
  // it was. Edit's tools (exercises, their order, sets) work in every state.
  const editable = session?.status === "LIVE";
  const finishedDay = session?.status === "COMPLETE";
  // Not started: a preview of the plan, or one changed with Edit (EDITING), which Start makes live
  const notStarted = !session || session.status === "EDITING";
  const savingRef = useRef(false);
  // Handlers read the workout as it is now, from the store, rather than as it was last drawn: one tap
  // can change it twice (a logged set also starts a rest timer)
  const latest = () => actions.get(date);
  const latestBlocks = () => latest()?.blocks ?? preview;
  const latestRest = () => latest()?.rest ?? NO_REST_CHANGES;
  const canEdit = () => !savingRef.current && latest()?.status === "LIVE";
  // Edit's tools: before Start, while live and after Finish
  const canChange = () => !savingRef.current;
  // Every change goes straight into the day's saved workout (see services/daySessions.ts)
  const save = (change: (current: DaySession) => Partial<DaySession>) =>
    actions.update(date, (current) => ({ ...current, ...change(current) }));
  const [exerciseMenuKey, setExerciseMenuKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  // Edit, the pencil left of Matt. While it's on, the header shows the swap icon, and the workout shows
  // the tools that change it (`tools`), whether it's live, finished or not started: drag handles, the
  // trash icon in place of the info icon, the minus on each set, Add set and + Add Exercise. Logging
  // sets works either way.
  const [editing, setEditing] = useState(false);
  const tools = editing;
  // What Sync would carry (workoutShape) when Edit was turned on, or at the last Sync. Sync shows only
  // once that changes, so turning Edit off and on again hides it until the next change (Mario's rule).
  const [syncBase, setSyncBase] = useState<string | null>(null);
  const menuBlock = blocks.find((block) => block.key === exerciseMenuKey);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replacementKey, setReplacementKey] = useState<string | null>(null);
  const variations = useMemo(() => new Map(catalog.map((exercise) =>
    [exercise.id, replacementDemos(exercise, catalog)])), [catalog]);
  const replacementBlock = blocks.find((block) => block.key === replacementKey);
  const demos = variations.get(replacementBlock?.exerciseId ?? -1);
  const [coach, setCoach] = useState<LoggerCoach | null>(null);
  const liveCoach = useRef<LoggerCoach | null>(null);
  const nextRevision = useRef(0);
  const [equipmentClaim, setEquipmentClaim] = useState(0);
  // Every exercise has a rest timer under it (the last one too), and none sits above the first: nobody
  // rests before their first exercise. Each timer is keyed by the exercise above it and drawn as part of
  // its card, so it moves with that exercise when cards are dragged, counting down or paused.
  // Only changed timers are stored; the others use DEFAULT_REST.
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = activeRest?.deadline;
  const restPausedAt = activeRest?.pausedAt ?? null;
  const [dragging, setDragging] = useState(false);
  const scrollRef = useAnimatedRef<ComponentRef<typeof Animated.ScrollView>>();
  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const cardLayouts = useSharedValue<Record<number, { y: number; height: number }>>({});
  const listTop = useRef(0);
  const onScroll = useAnimatedScrollHandler((event) => { scrollY.value = event.contentOffset.y; });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const checkedCount = blocks.reduce((total, block) =>
    total + block.rows.filter((row) => row.loggedAt).length, 0);

  // The rest countdown on screen. Its deadline is saved with the workout, so a rest keeps counting
  // while the member is on another day, another page or in another app. A paused rest stands still.
  useEffect(() => {
    if (restDeadline == null) return;
    if (restPausedAt != null) {
      setRestRemaining(Math.max(0, Math.ceil((restDeadline - restPausedAt) / 1000)));
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((restDeadline - Date.now()) / 1000));
      setRestRemaining(remaining);
      if (remaining === 0) clearInterval(interval);
    };
    const interval = setInterval(update, 250);
    update();
    return () => clearInterval(interval);
  }, [restDeadline, restPausedAt]);

  const voice = coach && session && editable ? loggerVoiceState(blocks, coach, session.id, session.startedAt) : null;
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
    if (nextBlocks !== latestBlocks()) {
      // Before Start, the first change made with Edit's tools makes the day's plan its workout on this
      // phone (EDITING), with the change in it
      if (latest()) save(() => ({ blocks: nextBlocks }));
      else actions.edit({ id: sessionId, date, dayOfWeek: day.dayOfWeek, blocks: nextBlocks });
      setError("");
    }
    liveCoach.current = nextCoach;
    setCoach(nextCoach);
  }

  const canStart = !currentSession && blocks.some((block) => block.exerciseId != null);
  // A finished workout can be resumed (it reads Resume instead of Start): it goes live again with its sets
  const canResume = !currentSession && session?.status === "COMPLETE";
  // Another day's live workout, if there is one: this day can't start until it ends
  const otherLive = () => live && live.date !== date && isLive(live, Date.now()) ? live : undefined;

  // Matt coaches a live workout. On a day that hasn't started he starts it first (after asking to end
  // another day's live workout, if there is one); a finished day can't have him.
  function startMatt() {
    if (savingRef.current || finishedDay || (notStarted && !canStart)) return;
    const askConsent = () => confirmMattVoice(() => {
      if (latest()?.status === "LIVE") activateMatt();
      else requestStart(activateMatt);
    }, guest);
    if (notStarted && otherLive()) requestStart(() => setTimeout(askConsent, ALERT_GAP_MS));
    else askConsent();
  }

  function activateMatt() {
    const current = latest();
    if (savingRef.current || current?.status !== "LIVE") return;
    const next: LoggerCoach = { revision: ++nextRevision.current, skipped: [], deferred: [] };
    const first = coachQueue(current.blocks, next)[0];
    if (!first) return;
    Keyboard.dismiss();
    publish(current.blocks, { ...next, current: first.key });
  }

  const autoOpened = useRef(false);
  useEffect(() => {
    if (!openMatt || autoOpened.current || finishedDay || (notStarted && !canStart)) return;
    autoOpened.current = true;
    startMatt();
  });

  function remainingCoach(nextBlocks: ExerciseBlock[], next: LoggerCoach, announcement?: string) {
    const current = coachQueue(nextBlocks, next)[0]?.key;
    return { ...next, current, revision: ++nextRevision.current, announcement };
  }

  // A change to one exercise's sets. Typing and logging (patch) check first that the workout is live.
  function editRows(blockKey: string, edit: (rows: Row[]) => Row[], announcement?: string) {
    if (!canChange()) return;
    const nextBlocks = latestBlocks().map((block) => block.key === blockKey
      ? { ...block, rows: edit(block.rows) }
      : block);
    const next = liveCoach.current;
    const changed = nextBlocks.find((block) => block.key === blockKey)!;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next, announcement ?? `Updated ${describeTargets(changed)}.`));
  }

  function patch(blockKey: string, key: number, change: Partial<Row>, announcement?: string) {
    if (!canEdit()) return;
    editRows(blockKey, (rows) => rows.map((row) => row.key === key ? { ...row, ...change } : row), announcement);
  }

  function addSet(blockKey: string) {
    const key = newRowKey(latestBlocks());
    editRows(blockKey, (rows) => [...rows, { key }]);
  }

  function moveBlock(from: number, to: number) {
    if (!canChange()) return;
    const nextBlocks = reorder(latestBlocks(), from, to);
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next, "Updated your exercise order."));
  }

  // The trash icon (while editing). The exercise leaves this workout only: the split keeps it (unless
  // the day is synced), so this weekday starts with it again next week. One with logged sets asks
  // first, since they go too, and after Finish they leave History as well.
  function confirmRemoveExercise(blockKey: string) {
    const block = latestBlocks().find((item) => item.key === blockKey);
    if (!block || !canChange()) return;
    const logged = block.rows.filter((row) => row.loggedAt != null).length;
    if (!logged) {
      removeExercise(blockKey);
      return;
    }
    const finished = latest()?.status === "COMPLETE";
    const sets = logged === 1 ? "logged set is" : `${logged} logged sets are`;
    Alert.alert(`Remove ${block.name}?`, finished ? `Its ${sets} removed too, from History as well.` : `Its ${sets} removed too.`, [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: finished
        ? () => void changeFinished(latestBlocks().filter((item) => item.key !== blockKey), () => removeExercise(blockKey))
        : () => removeExercise(blockKey) },
    ]);
  }

  function removeExercise(blockKey: string) {
    const current = latestBlocks();
    const block = current.find((item) => item.key === blockKey);
    if (!block || !canChange()) return;
    const nextBlocks = current.filter((item) => item.key !== blockKey);
    // Its rest timer goes with it, and so does a rest counting down (or paused) there
    save((session) => {
      const rest = { ...session.rest };
      delete rest[blockKey];
      return { rest, activeRest: session.activeRest?.key === blockKey ? null : session.activeRest };
    });
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, {
      ...next,
      skipped: next.skipped.filter((key) => key !== blockKey),
      deferred: next.deferred.filter((key) => key !== blockKey),
    }, `Removed ${block.name}.`));
  }

  // Each set's minus (while editing). After Finish a logged set is in History too, so taking one away
  // asks first and takes it out of History as well.
  function confirmRemoveSet(blockKey: string, rowKey: number) {
    const block = latestBlocks().find((item) => item.key === blockKey);
    const row = block?.rows.find((item) => item.key === rowKey);
    if (!block || !row || !canChange()) return;
    const remove = () => editRows(blockKey, (rows) => rows.filter((item) => item.key !== rowKey));
    if (row.loggedAt == null || latest()?.status !== "COMPLETE") {
      remove();
      return;
    }
    Alert.alert(`Remove set ${block.rows.indexOf(row) + 1} of ${block.name}?`, "It’s saved in History, so it’s removed there too.", [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void changeFinished(latestBlocks().map((item) => item.key === blockKey
        ? { ...item, rows: item.rows.filter((entry) => entry.key !== rowKey) }
        : item), remove) },
    ]);
  }

  // After Finish, taking logged sets away changes History too. Its rows for this workout are swapped for
  // what `nextBlocks` leaves first, then `apply` makes the change, so if History can't change, nothing does.
  async function changeFinished(nextBlocks: ExerciseBlock[], apply: () => void) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    let saved = false;
    try {
      saved = await actions.rewriteHistory(date, nextBlocks);
    } catch {
      saved = false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    if (saved) apply();
    else setError("Couldn’t update History. Try again.");
  }

  function claim(block: ExerciseBlock, defer?: string) {
    const next = liveCoach.current;
    if (!next || savingRef.current || !block.rows.some((row) => row.loggedAt == null)) return;
    const deferred = next.deferred.filter((key) => key !== block.key);
    if (defer && defer !== block.key && !deferred.includes(defer)) deferred.push(defer);
    publish(latestBlocks(), remainingCoach(latestBlocks(), {
      ...next, current: block.key, skipped: next.skipped.filter((key) => key !== block.key), deferred,
    }, `Got it. Switching to ${describeTargets(block)}. Do those sets look right?`));
  }

  function skip(block: ExerciseBlock) {
    const next = liveCoach.current;
    if (!next || savingRef.current) return;
    publish(latestBlocks(), remainingCoach(latestBlocks(), {
      ...next, skipped: [...next.skipped, block.key],
    }, `Skipping ${block.name}.`));
  }

  function completeSet(block: ExerciseBlock, row: Row, reported?: SetDetail) {
    if (!canEdit()) return;
    const latestBlock = latestBlocks().find((item) => item.key === block.key);
    const latestRow = latestBlock?.rows.find((item) => item.key === row.key);
    if (!latestBlock || !latestRow || latestRow.loggedAt != null) return;
    patch(block.key, row.key, logRow(latestBlock, latestRow, reported), `Logged ${block.name}, set ${block.rows.indexOf(row) + 1}.`);
    startRestAfter(block.key);
  }

  // After a logged set, the timer under that exercise counts down: the rest after its sets, and between
  // them. No rest once every set of the workout is logged, or when that timer is switched off.
  function startRestAfter(blockKey: string) {
    const current = latestBlocks();
    const timer = current.find((item) => item.key === blockKey);
    const setting = timer && restSetting(latestRest(), timer.key);
    const setsLeft = current.some((item) => item.rows.some((row) => row.loggedAt == null));
    if (!timer || !setting?.enabled || !setsLeft) {
      save(() => ({ activeRest: null }));
      return;
    }
    const now = Date.now();
    setRestRemaining(setting.seconds);
    save(() => ({ activeRest: { key: timer.key, startedAt: now, deadline: now + setting.seconds * 1000 } }));
  }

  function changeRestSetting(key: string, change: (setting: RestSetting) => RestSetting) {
    save((current) => ({ rest: { ...current.rest, [key]: change(restSetting(current.rest, key)) } }));
  }

  function toggleRest(key: string, running: boolean) {
    if (!canEdit()) return;
    const enabled = !restSetting(latestRest(), key).enabled;
    changeRestSetting(key, (setting) => ({ ...setting, enabled }));
    if (!enabled && running) save(() => ({ activeRest: null }));
  }

  // While resting (paused too), ±15s changes this rest; otherwise it changes the timer's length
  function adjustRest(key: string, delta: number, running: boolean) {
    if (!canEdit()) return;
    const now = Date.now();
    const current = latest()?.activeRest;
    if (running && current && restLeftMs(current, now) > 0) {
      const next = addRestTime(current, delta * 1000, now, MAX_REST_SECONDS * 1000);
      setRestRemaining(Math.ceil(restLeftMs(next, now) / 1000));
      save(() => ({ activeRest: next }));
    } else {
      changeRestSetting(key, (setting) => ({
        ...setting, seconds: Math.min(MAX_REST_SECONDS, Math.max(REST_STEP_SECONDS, setting.seconds + delta)),
      }));
      if (running) save(() => ({ activeRest: null }));
    }
  }

  // "End" on a running or paused rest: the rest stops early
  function endRest() {
    if (canEdit()) save(() => ({ activeRest: null }));
  }

  // Pause and Play on the rest that's counting down. They change only that rest. Logging another set
  // starts the next rest as usual, so a paused rest is dropped then.
  function pauseActiveRest() {
    if (canEdit()) save((current) => ({ activeRest: current.activeRest && pauseRest(current.activeRest, Date.now()) }));
  }

  function continueActiveRest() {
    if (canEdit()) save((current) => ({ activeRest: current.activeRest && continueRest(current.activeRest, Date.now()) }));
  }

  // Pause, Continue, Restart and setting the time by hand change only the session timer, never the
  // workout or its sets
  function changeTimer(change: (timer: SessionTimer) => SessionTimer) {
    if (canEdit()) save((current) => ({ timer: change(current.timer) }));
  }

  function voiceResult() {
    const next = liveCoach.current;
    const current = latest();
    if (!next || current?.status !== "LIVE") throw new Error("Matt is off.");
    return loggerVoiceState(current.blocks, next, current.id, current.startedAt);
  }

  function onTranscript(text: string, revision: number) {
    const next = liveCoach.current;
    if (!next || next.revision !== revision || savingRef.current) return;
    const queue = coachQueue(latestBlocks(), next);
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
        let key = newRowKey(latestBlocks());
        while (rows.length < count) rows.push({ key: key++, ...defaults });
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
      if (!latestBlocks().some((block) => block.rows.some((row) => row.loggedAt != null)))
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
      claim(latestBlocks().find((item) => item.key === alternative.instance)!, block.key);
    } else if (action === "equipment_claimed") {
      claim(block);
    } else {
      throw new Error("That action is unavailable in the workout log.");
    }
    return voiceResult().session;
  }

  function addExercises(exercises: Exercise[]) {
    setPickerOpen(false);
    if (!canChange()) return;
    const currentBlocks = latestBlocks();
    let key = newRowKey(currentBlocks);
    const additions: ExerciseBlock[] = [];
    for (const exercise of exercises) {
      if (currentBlocks.some((block) => block.exerciseId === exercise.id)) continue;
      additions.push({
        key: uniqueKey(`added-${exercise.id}`, [...currentBlocks, ...additions]),
        exerciseId: exercise.id,
        name: exercise.name,
        muscle: exercise.muscleGroup,
        equipment: equipmentLabel(exercise.equipmentType),
        instructions: exercise.instructions,
        mode: exercise.loggingMode,
        rows: [{ key: key++ }],
        hasPreviousSets: false,
      });
    }
    if (!additions.length) return;

    const nextBlocks = [...currentBlocks, ...additions];
    const next = liveCoach.current;
    publish(nextBlocks, next && remainingCoach(nextBlocks, next));
  }

  function replaceExercise(exercise: Exercise) {
    const currentBlocks = latestBlocks();
    const block = currentBlocks.find((item) => item.key === replacementKey);
    setReplacementKey(null);
    if (!block || !canEdit()) return;
    const completed = block.rows.filter((row) => row.loggedAt != null);
    const pending = block.rows.filter((row) => row.loggedAt == null);
    if (!pending.length) return;

    let key = newRowKey(currentBlocks);
    const replacement: ExerciseBlock = {
      key: completed.length ? uniqueKey(`${block.key}-replacement`, currentBlocks) : block.key,
      exerciseId: exercise.id,
      name: exercise.name,
      muscle: exercise.muscleGroup,
      equipment: equipmentLabel(exercise.equipmentType),
      instructions: exercise.instructions,
      mode: exercise.loggingMode,
      hasPreviousSets: false,
      rows: pending.map((row) => ({
        key: key++,
        reps: rowValues(block, row).reps,
      })),
    };
    const nextBlocks = currentBlocks.flatMap((item) => item.key !== block.key ? [item]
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
    else router.push({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: block.exerciseId } });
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
    if (canEdit()) {
      const notes = draft.trim() || undefined;
      if (notes !== block.notes) {
        publish(latestBlocks().map((item) => item.key === block.key ? { ...item, notes } : item),
          liveCoach.current);
      }
    }
    closeExerciseMenu();
  }

  // Start (and Play), which read Resume on a finished day. One workout can be live at a time, so with
  // another day live an Alert offers to end that one (its sets are saved to History, as with Finish)
  // and start or resume this one, or to dismiss.
  function requestStart(then?: () => void) {
    const current = latest();
    const resuming = current?.status === "COMPLETE";
    // A day changed with Edit before Start (EDITING) starts like an untouched one, with its changes
    const started = !!current && current.status !== "EDITING";
    if (savingRef.current || (resuming ? !!currentSession : started || !canStart)) return;
    const other = otherLive();
    if (!other) {
      startHere();
      then?.();
      return;
    }
    Alert.alert(`End ${possessive(other.dayOfWeek, days.today)} workout?`,
      `Only one workout can be live at a time. Ending it saves its logged sets to History, then this one ${resuming ? "resumes" : "starts"}.`, [
        { text: "Dismiss", style: "cancel" },
        { text: "End session", onPress: () => void endOtherAndStart(other, then) },
      ]);
  }

  // The workout is created with the exercises on screen; its session timer starts with it. On a
  // finished day the same workout goes live again instead (Resume), sets and all, and its timer goes
  // on from where Finish stopped it. History keeps the first Finish's sets until it's finished again.
  function startHere() {
    Keyboard.dismiss();
    if (latest()?.status === "COMPLETE") {
      if (!actions.resume(date)) setError("Couldn’t resume this workout. Try again.");
    } else if (!actions.start({ id: sessionId, date, dayOfWeek: day.dayOfWeek, blocks: latestBlocks() })) {
      setError("Couldn’t start this workout. Try again.");
    }
  }

  async function endOtherAndStart(other: DaySession, then?: () => void) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    let ended = false;
    try {
      await actions.finish(other.date);
      ended = !isLive(actions.get(other.date), Date.now());
    } catch {
      ended = false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    if (!ended) {
      setError(`Couldn’t end ${possessive(other.dayOfWeek, days.today)} workout. Try again.`);
      return;
    }
    startHere();
    then?.();
  }

  // Finish: the sets go to History, the timer stops, and the workout stays on screen as it was
  async function finish() {
    if (latest()?.status !== "LIVE" || savingRef.current) return false;
    Keyboard.dismiss();
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const finished = await actions.finish(date);
      // Matt stops with the workout
      if (finished) publish(latestBlocks(), null);
      return finished;
    } catch {
      setError("Could not save your workout. Try again.");
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // Reset asks first, since it can't be undone
  function confirmReset() {
    const current = latest();
    if (!current || savingRef.current) return;
    // A resumed workout already has sets in History from its first Finish
    Alert.alert(`Reset ${possessive(day.dayOfWeek, days.today)} workout?`, current.status === "EDITING"
      ? "This throws away the changes you made with Edit. The day goes back to your plan."
      : current.status === "LIVE" && !wasResumed(current)
        ? "This clears the timer, every set and change you made, and any exercises you added. The day goes back to your plan."
        : "This removes the workout and its sets from History. The day goes back to your plan.", [
      { text: "No", style: "cancel" },
      { text: "Yes, reset", style: "destructive", onPress: () => void reset() },
    ]);
  }

  // Once the workout is gone, the screen shows this day's plan again (a fresh Logger) and Reset hides
  async function reset() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      if (!(await actions.reset(date))) setError("Couldn’t reset this workout. Try again.");
    } catch {
      setError("Couldn’t reset this workout. Try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // Turning Edit on notes what Sync would carry right now, so Sync shows only for changes made from here
  function toggleEdit() {
    if (!editing) setSyncBase(workoutShape(latestBlocks()));
    setEditing((on) => !on);
  }

  // Sync: this weekday in the split takes the workout's exercises, their order and how many sets each
  // has (not reps, weights, rest timers or notes). The other days don't change. It asks first.
  function confirmSync() {
    if (savingRef.current || !syncTo) return;
    const name = dayName(day.dayOfWeek);
    const buttons: AlertButton[] = [
      { text: "Dismiss", style: "cancel" },
      { text: "Confirm", onPress: () => void syncToSplit() },
    ];
    if (!syncTo.plan) {
      Alert.alert("Start a new split?", `You have no current split, so this starts Custom Split with ${name}’s exercises, their order and how many sets each has. Its other days start empty.`, buttons);
    } else {
      Alert.alert(`Update ${syncTo.plan.name}?`, latestBlocks().length
        ? `${name} in this split will match this workout: its exercises, their order and how many sets each has. Your other days don’t change.`
        : `This workout has no exercises, so ${name} becomes a day off in this split. Your other days don’t change.`, buttons);
    }
  }

  async function syncToSplit() {
    if (savingRef.current || !syncTo) return;
    const synced = latestBlocks();
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      if (guest) {
        // A guest's split is the routine kept on this phone; the plan context picks the change up by itself
        await saveGuestRoutine(planWithWorkoutDay(syncTo.plan, day.dayOfWeek, synced));
      } else if (syncTo.plan) {
        // The split as the server has it now, so days changed on another phone are kept as they are there
        const fresh = await planAPI.getMyPlan();
        if (fresh?.id !== syncTo.plan.id || !fresh.active) {
          setError("Your current split changed on another phone. Check it, then sync again.");
          await refreshActivePlan();
          return;
        }
        await planAPI.updatePlan(fresh.id, planWithWorkoutDay(fresh, day.dayOfWeek, synced));
      } else {
        // With no current split this starts one, which becomes the current one and counts toward the 10
        await planAPI.createPlan(planWithWorkoutDay(null, day.dayOfWeek, synced));
      }
      // Hidden until the next change
      setSyncBase(workoutShape(synced));
      // Reload the split everywhere (this screen, the Workout tab's targets, the plan editor)
      if (!guest) await Promise.all([refreshActivePlan(), refreshTodayPlan()]);
    } catch (failure) {
      setError(isSplitLimit(failure)
        ? "You already have 10 splits, so a new one can’t start here. Switch to one with the swap icon, or delete one there."
        : `Couldn’t sync ${dayName(day.dayOfWeek)} to your split. Try again.`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const title = workoutTitle(day.dayOfWeek, days.today);
  const strip = <WeekdayStrip selected={days.selected} today={days.today} live={days.live} onSelect={days.onSelect} disabled={saving} />;
  // The timer showing the current rest: the one under the exercise it's keyed by, wherever that is now
  const restGap = activeRest && blocks.some((block) => block.key === activeRest.key) ? activeRest.key : undefined;
  const restTotal = activeRest ? Math.ceil((activeRest.deadline - activeRest.startedAt) / 1000) : 0;
  const restFraction = restTotal > 0 ? Math.min(1, restRemaining / restTotal) : 0;
  // Cards can be dragged only while editing
  const sortable = { scrollRef, scrollY, contentHeight, onDragging: setDragging, disabled: saving || !tools };
  // One short line where sets can't be logged, saying why
  const hint = notStarted
    ? canStart ? "Press Start to log this workout." : blocks.length ? null : "No exercises yet. Add some with Edit to start this workout."
    : finishedDay
      ? `${checkedCount ? "Saved to History." : "Finished with no sets logged."} Press Resume to log more.`
      : null;
  // Sync, left of Edit: while editing, once something Sync carries (the exercises, their order, how many
  // sets each has) has changed since Edit was turned on or since the last Sync, if it would change the split
  const syncShown = editing && !!syncTo && syncBase != null && workoutShape(blocks) !== syncBase &&
    syncChangesPlan(syncTo.plan, day.dayOfWeek, blocks);

  return (
    <GestureHandlerRootView style={s.page}>
      <KeyboardAvoidingView style={s.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Header title={title} busy={saving} splits={editing}
          extra={session && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Reset ${possessive(day.dayOfWeek, days.today)} workout`}
              accessibilityHint="Asks first, then clears this day's workout and its sets in History"
              disabled={saving} accessibilityState={{ disabled: saving }} onPress={confirmReset}
              style={({ pressed }) => [s.reset, (pressed || saving) && s.disabled]}>
              <MaterialCommunityIcons name="autorenew" size={24} color={themeColors.green} />
            </Pressable>
          )}
          label={editable ? "Finish" : session?.status === "COMPLETE" ? "Resume" : "Start"}
          action={editable ? () => void finish() : () => requestStart()}
          disabled={saving || (!editable && !(finishedDay ? canResume : canStart))} />
        {strip}
        <View style={s.planHeading}>
          <SessionTimerBox timer={session?.timer ?? STOPPED_TIMER} live={editable}
            canPlay={finishedDay ? canResume : canStart} resumes={finishedDay}
            disabled={saving} onPlay={() => requestStart()}
            onPause={() => changeTimer((timer) => pauseTimer(timer, Date.now()))}
            onContinue={() => changeTimer((timer) => continueTimer(timer, Date.now()))}
            onRestart={() => changeTimer(restartTimer)}
            onSetTime={(ms) => changeTimer((timer) => setTimerTime(timer, ms, Date.now()))} />
          <View style={s.headingEnd}>
            {syncShown && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Sync ${dayName(day.dayOfWeek)} to ${syncTo?.plan?.name ?? "a new split"}`}
                accessibilityHint="Asks first, then makes this day of your split match this workout"
                disabled={saving} accessibilityState={{ disabled: saving }} onPress={confirmSync}
                style={({ pressed }) => [s.sync, (pressed || saving) && s.disabled]}>
                <MaterialCommunityIcons name="calendar-sync" size={22} color={themeColors.green} />
              </Pressable>
            )}
            <EditToggle on={editing} onToggle={toggleEdit} disabled={saving} />
            <Pressable accessibilityRole="button" accessibilityLabel={coach ? "Stop Matt" : "Start Matt"}
              disabled={!coach && (saving || finishedDay || (notStarted && !canStart) || !blocks.some((block) =>
                block.exerciseId != null && block.rows.some((row) => row.loggedAt == null)))}
              onPress={coach ? () => publish(latestBlocks(), null) : startMatt}
              style={({ pressed }) => [s.mattButton, coach && s.mattRunning, pressed && s.disabled]}>
              {!coach && <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><MattAvatar size={30} /></View>}
              <Text style={[s.linkText, coach && s.mattActionText]}>{coach ? "Stop Matt" : "Matt"}</Text>
            </Pressable>
          </View>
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
          {currentSession && (notStarted || finishedDay) && (
            <Text style={s.detail}>Finish the active exercise before {finishedDay ? "resuming" : "starting"} this workout.</Text>
          )}
          {!!hint && <Text style={s.detail}>{hint}</Text>}
          {notStarted && historyUnavailable && <Text style={s.detail}>Previous sets are unavailable right now.</Text>}
          {!!session?.refusal && <Text style={s.detail}>{session.refusal}</Text>}
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {/* At the top while editing. What it adds goes to the bottom of the list, like a stack. */}
          {tools && (
            <Pressable accessibilityRole="button" disabled={saving}
              style={[s.addExercise, saving && s.disabled]} onPress={() => {
                Keyboard.dismiss();
                setPickerOpen(true);
              }}>
              <Text style={s.linkText}>+ Add Exercise</Text>
            </Pressable>
          )}
          <View style={s.list} onLayout={({ nativeEvent }) => { listTop.current = nativeEvent.layout.y; }}>
            {blocks.map((block, index) => (
              <SortablePlanExercise key={block.key} index={index} count={blocks.length} name={block.name}
                rows={cardLayouts} onMove={moveBlock} {...sortable}>
                {(handle) => <View style={s.exerciseUnit}>
                {/* The card and the rest timer under it are one piece, so a dragged card takes its timer along */}
                <View style={[s.card, activeKey === block.key && s.activeCard]}>
                  <View style={s.exerciseHeading}>
                    {handle || <View style={s.icon}><MaterialCommunityIcons name="dumbbell" size={22} color={themeColors.green} /></View>}
                    <View style={s.exerciseInfo}>
                      <Text accessibilityRole="header" style={s.exercise}>{block.name}</Text>
                      <Text style={s.detail}>{[block.muscle, block.equipment].filter(Boolean).join(" · ")}</Text>
                      {activeKey === block.key && <Text style={s.linkText} accessibilityLiveRegion="polite">Coaching now</Text>}
                      {coach?.skipped.includes(block.key) && <Text style={s.detail}>Skipped</Text>}
                    </View>
                    {editable && block.exerciseId != null && !!variations.get(block.exerciseId)?.length &&
                      block.rows.some((row) => row.loggedAt == null) && (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Replace ${block.name}`}
                          disabled={saving} style={s.info} onPress={() => {
                            Keyboard.dismiss();
                            setReplacementKey(block.key);
                          }}>
                          <MaterialCommunityIcons name="swap-horizontal" size={23} color={themeColors.green} />
                        </Pressable>
                      )}
                    {/* While editing, the trash icon takes the info icon's place */}
                    {tools && (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${block.name} from this workout`}
                        disabled={saving} style={s.info} onPress={() => {
                          Keyboard.dismiss();
                          confirmRemoveExercise(block.key);
                        }}>
                        <MaterialCommunityIcons name="trash-can-outline" size={23} color={themeColors.green} />
                      </Pressable>
                    )}
                    {!tools && <Pressable accessibilityRole="button" accessibilityLabel={`About ${block.name}`}
                      disabled={saving} style={s.info} onPress={() => {
                        Keyboard.dismiss();
                        setExerciseMenuKey(block.key);
                      }}>
                      <MaterialCommunityIcons name="information-outline" size={23} color={themeColors.green} />
                    </Pressable>}
                  </View>
                  {!!block.notes && <Text style={s.detail}>{block.notes}</Text>}
                  {block.exerciseId == null ? (
                    <Pressable accessibilityRole="button" style={s.link}
                      onPress={() => router.push({ pathname: "/workout/library", params: { muscle: block.muscle } })}>
                      <Text style={s.linkText}>Browse exercises</Text>
                    </Pressable>
                  ) : (
                    <>
                      <SetTable block={block} editable={editable} tools={tools} saving={saving}
                        onAdd={() => addSet(block.key)}
                        onRemove={(key) => confirmRemoveSet(block.key, key)}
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
                </View>
                <RestGap exercise={block.name} setting={restSetting(restSettings, block.key)}
                  running={restGap === block.key} paused={restGap === block.key && restPausedAt != null}
                  remaining={restRemaining} fraction={restFraction} disabled={saving || !editable}
                  onToggle={(running) => toggleRest(block.key, running)}
                  onAdjust={(delta, running) => adjustRest(block.key, delta, running)}
                  onPause={pauseActiveRest} onContinue={continueActiveRest} onEnd={endRest} />
                </View>}
              </SortablePlanExercise>
            ))}
          </View>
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
                        router.push("/(tabs)/(workout)/settings/gym");
                      }
                    }} />
                  {/* Notes are part of the workout, so they can be added while it's live */}
                  <WorkoutSheetButton label={menuBlock.notes ? "Edit note" : "Add note"}
                    disabled={menuBlock.exerciseId == null || !editable} onPress={() => setNoteDraft(menuBlock.notes ?? "")} />
                </>
              ) : (
                <>
                  <Text style={s.detail}>Log at least one set to save this note in History.</Text>
                  <TextInput accessibilityLabel="Exercise note" multiline maxLength={EXERCISE_NOTE_MAX_LENGTH}
                    style={s.noteInput} value={noteDraft} onChangeText={setNoteDraft}
                    placeholder="e.g. Use seat position 4" placeholderTextColor={themeColors.muted} />
                  <WorkoutSheetButton label="Save note" disabled={saving}
                    onPress={() => saveNote(menuBlock, noteDraft)} />
                </>
              )}
            </View>
          </WorkoutSheet>
        )}
        {pickerOpen && (
          <PlanExercisePicker dayName={days.selected === days.today ? "Today’s workout" : `${dayName(days.selected)}’s workout`}
            addLabel="Add to workout"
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

// A key for a new set row, above every key in the workout, so two rows never share one
// (a resumed workout already has rows added earlier)
function newRowKey(blocks: ExerciseBlock[]) {
  return Math.max(999, ...blocks.flatMap((block) => block.rows.map((row) => row.key))) + 1;
}

// `base`, or `base-2`, `base-3`… if an exercise card already has that key. Keys name each card's
// History row and rest timer, so they must stay unique within a workout.
function uniqueKey(base: string, blocks: ExerciseBlock[]) {
  const taken = new Set(blocks.map((block) => block.key));
  if (!taken.has(base)) return base;
  let number = 2;
  while (taken.has(`${base}-${number}`)) number++;
  return `${base}-${number}`;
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
  const s = useThemedStyles(createS);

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

// The rest timer under an exercise: on/off, its length, and the countdown while resting after one of its
// sets, with Pause and Play right after it. Its controls only work while the workout is live.
function RestGap({ exercise, setting, running, paused, remaining, fraction, disabled, onToggle, onAdjust, onPause, onContinue, onEnd }: {
  // The exercise above it, which it belongs to
  exercise: string;
  setting: RestSetting;
  running: boolean;
  paused: boolean;
  remaining: number;
  fraction: number;
  disabled: boolean;
  onToggle: (running: boolean) => void;
  onAdjust: (delta: number, running: boolean) => void;
  onPause: () => void;
  onContinue: () => void;
  onEnd: () => void;
}) {
  const s = useThemedStyles(createS);
  const restColors = useThemedStyles(createRestColors);
  const resting = running && remaining > 0;
  const adjustable = resting ? remaining : setting.seconds;
  return (
    <View style={[s.restGap, resting && s.restGapActive]}>
      <View style={s.restRow}>
        <View style={s.restHeading}>
          <MaterialCommunityIcons name="timer-outline" size={18} color={restColors.green} />
          {resting ? (
            <>
              <Text accessibilityLabel={paused ? `${formatCountdown(remaining)}, paused` : undefined}
                style={[s.restGapCountdown, paused && s.restPausedText]}>{formatCountdown(remaining)}</Text>
              {/* No fading here, unlike the session timer's Continue: the grey countdown and bar show it's paused */}
              <Pressable accessibilityRole="button" accessibilityLabel={`${paused ? "Continue" : "Pause"} rest after ${exercise}`}
                disabled={disabled} hitSlop={5} onPress={paused ? onContinue : onPause}
                style={({ pressed }) => [s.restPlay, (pressed || disabled) && s.disabled]}>
                <MaterialCommunityIcons name={paused ? "play" : "pause"} size={22} color={restColors.green} />
              </Pressable>
            </>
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
            const off = disabled || (subtracting
              ? !resting && adjustable <= REST_STEP_SECONDS
              : adjustable >= MAX_REST_SECONDS);
            return (
              <Pressable key={delta} accessibilityRole="button" hitSlop={{ top: 4, bottom: 4 }}
                accessibilityLabel={`${subtracting ? "Subtract 15 seconds from" : "Add 15 seconds to"} rest after ${exercise}`}
                disabled={off}
                style={({ pressed }) => [s.restButton, (pressed || off) && s.disabled]}
                onPress={() => onAdjust(delta, running)}>
                <Text style={s.restButtonText}>{subtracting ? "−15s" : "+15s"}</Text>
              </Pressable>
            );
          })}
          {/* Ends this rest early (it was called "Skip") */}
          {resting && (
            <Pressable accessibilityRole="button" accessibilityLabel={`End rest after ${exercise}`}
              disabled={disabled} hitSlop={{ top: 4, bottom: 4 }}
              style={({ pressed }) => [s.restButton, s.restEnd, (pressed || disabled) && s.disabled]}
              onPress={onEnd}>
              <Text style={s.restEndText}>End</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="switch" accessibilityLabel={`Rest timer after ${exercise}`}
            accessibilityState={{ checked: setting.enabled, disabled }} disabled={disabled}
            style={({ pressed }) => [s.restToggle, (pressed || disabled) && s.disabled]}
            onPress={() => onToggle(running)}>
            <View style={[s.restToggleTrack, setting.enabled && s.restToggleOn]}>
              <View style={s.restToggleThumb} />
            </View>
          </Pressable>
        </View>
      </View>
      {resting && (
        <View accessible={false} style={s.restTrack}>
          <View style={[s.restFill, paused && s.restFillPaused, { width: `${fraction * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

// The sets of one exercise. Values can be typed and sets logged only while the workout is live;
// before Start and after Finish the table shows them without letting them change.
function SetTable({ block, editable, tools, saving, onAdd, onRemove, onPatch, onComplete }: {
  block: ExerciseBlock;
  editable: boolean;
  // Editing: each set gets its minus, and the table gets Add set
  tools: boolean;
  saving: boolean;
  onAdd: () => void;
  onRemove: (key: number) => void;
  onPatch: (key: number, change: Partial<Row>) => void;
  onComplete: (row: Row) => void;
}) {
  const themeColors = useAppColors();
  const s = useThemedStyles(createS);

  const columns = fields[block.mode];
  const locked = saving || !editable;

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
        <View style={[s.rowActions, tools && s.rowActionsEditing]} />
      </View>
      <View style={s.setList}>
        {block.rows.map((row, index) => (
          <View key={row.key} style={[s.setRow, row.loggedAt != null && s.checkedRow]}>
            <Text style={[s.setNumber, s.number]}>{index + 1}</Text>
            {columns.map((field) => (
              <View key={field.key} style={s.field} pointerEvents={locked ? "none" : "auto"}>
                <TargetInput label={`${block.name}, set ${index + 1}, ${field.label}`} editable={!locked}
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
            <View style={[s.rowActions, tools && s.rowActionsEditing]}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`Log ${block.name} set ${index + 1}`}
                accessibilityState={{ checked: row.loggedAt != null, disabled: locked }}
                disabled={locked} style={[s.check, row.loggedAt != null && s.checkSelected, !editable && s.disabled]}
                onPress={() => toggle(row)}>
                <MaterialCommunityIcons name="check" size={21} color={row.loggedAt != null ? themeColors.onPrimary : themeColors.green} />
              </Pressable>
              {tools && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${block.name} set ${index + 1}`}
                  disabled={saving} style={s.info} onPress={() => onRemove(row.key)}>
                  <MaterialCommunityIcons name="minus-circle-outline" size={20} color={themeColors.muted} />
                </Pressable>
              )}
            </View>
          </View>
        ))}
      </View>
      {tools && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Add set to ${block.name}`}
          disabled={saving || block.rows.length >= 100} onPress={onAdd}
          style={[s.add, block.rows.length >= 100 && s.disabled]}>
          <MaterialCommunityIcons name="plus" size={20} color={themeColors.green} />
          <Text style={s.linkText}>Add set</Text>
        </Pressable>
      )}
    </>
  );
}

const createS = (themeColors: AppColors) => {
  const restColors = createRestColors(themeColors);
  return StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  header: { backgroundColor: "transparent", paddingHorizontal: 20, paddingTop: 18, alignItems: "center", flexDirection: "row", gap: 12 },
  back: { minWidth: 30, minHeight: 44, justifyContent: "center", alignItems: "flex-start" },
  headerTitle: { flex: 1, color: themeColors.forest, fontSize: 29, fontWeight: "800" },
  finish: { paddingHorizontal: 16, minHeight: 44, justifyContent: "center", borderRadius: 13, backgroundColor: themeColors.primary },
  reset: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: themeColors.pale },
  finishText: { color: themeColors.onPrimary, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  content: { padding: 20, gap: 12, paddingBottom: 36 },
  detail: { color: themeColors.muted, fontSize: 14 },
  emptyTitle: { color: themeColors.forest, fontSize: 20, fontWeight: "800" },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  addExercise: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: themeColors.pale },
  linkText: { color: themeColors.green, fontWeight: "700" },
  // The timer on the left; Sync (when it shows), the Edit toggle and Matt on the right. On a narrow phone,
  // or with Sync beside a paused timer, the right side drops below the timer instead of squeezing it.
  planHeading: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
    rowGap: 8, columnGap: 8, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4,
  },
  headingEnd: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: "auto" },
  mattButton: { minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, backgroundColor: themeColors.pale },
  mattRunning: { backgroundColor: themeColors.green },
  // Sync, left of Edit: a pale 44-point square like it
  sync: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: themeColors.pale },
  restGap: {
    marginHorizontal: 12, paddingHorizontal: 10, paddingVertical: 2,
    borderRadius: 12, borderWidth: 1, borderColor: restColors.border, backgroundColor: themeColors.paper,
  },
  restGapActive: { paddingBottom: 8, borderColor: restColors.green },
  restGapCountdown: { color: restColors.ink, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  restPausedText: { color: restColors.muted },
  // Round, right after the countdown. 34 across (44 to tap, with hitSlop) keeps the whole row on one
  // line on 375-wide phones such as the iPhone SE
  restPlay: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: restColors.control },
  restRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", minHeight: 44, columnGap: 6 },
  restHeading: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  restToggle: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  restToggleTrack: { width: 44, height: 28, borderRadius: 14, padding: 3, backgroundColor: restColors.trackOff },
  restToggleOn: { alignItems: "flex-end", backgroundColor: restColors.green },
  restToggleThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: themeColors.paper },
  restStatus: { color: restColors.muted, fontSize: 14, fontWeight: "500" },
  restDuration: { color: restColors.ink, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  restActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  restButton: {
    minHeight: 36, minWidth: 50, paddingHorizontal: 8, paddingVertical: 6,
    alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: restColors.control,
  },
  restButtonText: { color: restColors.green, fontSize: 14, fontWeight: "700" },
  restEnd: { backgroundColor: themeColors.primary },
  restEndText: { color: themeColors.onPrimary, fontSize: 14, fontWeight: "700" },
  restTrack: { height: 4, marginTop: 8, backgroundColor: restColors.control, borderRadius: 2, overflow: "hidden" },
  restFill: { height: "100%", backgroundColor: restColors.green },
  restFillPaused: { backgroundColor: restColors.muted },
  exerciseMenu: { marginTop: 12, gap: 10 },
  noteInput: {
    minHeight: 100, borderWidth: 1, borderColor: themeColors.line, borderRadius: 12, padding: 12,
    color: themeColors.forest, fontSize: 16, textAlignVertical: "top",
  },
  voicePanel: { padding: 12, backgroundColor: themeColors.pale, borderRadius: 12 },
  activeCard: { borderWidth: 2, borderColor: themeColors.green },
  mattActions: { gap: 6, marginTop: 4 },
  mattAction: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: themeColors.pale },
  mattActionPrimary: { backgroundColor: themeColors.primary },
  mattActionText: { color: themeColors.onPrimary },
  card: { backgroundColor: themeColors.paper, borderColor: themeColors.line, borderWidth: 1, borderRadius: 20, padding: 14, gap: 8 },
  exerciseHeading: { flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 4 },
  exerciseInfo: { flex: 1, gap: 3 },
  icon: { backgroundColor: themeColors.pale, borderRadius: 12, width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  exercise: { color: themeColors.forest, fontSize: 18, fontWeight: "800" },
  setRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10 },
  checkedRow: { backgroundColor: themeColors.pale },
  column: { color: themeColors.muted, fontSize: 12, textAlign: "center", fontWeight: "700" },
  setNumber: { width: 32, textAlign: "center" },
  number: { color: themeColors.forest, fontWeight: "700" },
  field: { flex: 1, minWidth: 0 },
  // The tick, and while editing the minus beside it
  rowActions: { width: 44, flexDirection: "row", alignItems: "center" },
  rowActionsEditing: { width: 88 },
  info: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  previous: { color: themeColors.muted, fontSize: 12 },
  list: { gap: 12 },
  // One exercise in the list: its card, then its rest timer
  exerciseUnit: { gap: 12 },
  setList: { gap: 6 },
  add: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: themeColors.canvas, borderRadius: 10 },
  check: { width: 44, height: 44, borderRadius: 10, backgroundColor: themeColors.canvas, justifyContent: "center", alignItems: "center" },
  checkSelected: { backgroundColor: themeColors.primary },
  error: { color: themeColors.error },
});
};
