import { router, useLocalSearchParams } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useMattSession } from "@/hooks/useMattSession";
import { MattAvatar } from "@/components/matt/MattAvatar";
import { MattVoice } from "@/components/matt/MattVoice";
import { plannedSetTargets, TargetFields, TargetInput } from "@/components/matt/TargetFields";
import { fetchPlanCatalog } from "@/services/cachedResources";
import type { Exercise } from "@/services/exerciseAPI";
import { MattGreeting } from "@/components/matt/MattGreeting";
import {
  cue,
  type MattExercise,
  type MattAction,
} from "@/services/mattWorkout";
import {
  planAPI,
  type DayPlanItemResponse,
  type WorkoutPlanResponse,
} from "@/services/planAPI";

function Button({
  title,
  onPress,
  primary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        primary && styles.primary,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, primary && { color: "white" }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export default function MattScreen() {
  const { user } = useAuth();
  return user ? <Workout key={user.username} username={user.username} /> : null;
}

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
function Workout({ username }: { username: string }) {
  const { review } = useLocalSearchParams<{ review?: string }>();
  const openedReview = useRef(false);
  const model = useMattSession(username);
  const { currentSession } = useWorkout();
  const { gym } = useGym();
  const [plan, setPlan] = useState<WorkoutPlanResponse | null>(null);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [draft, setDraft] = useState<MattExercise[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [preview, setPreview] = useState(false);
  const greeted = useRef(false);
  const s = model.session;
  const dow = new Date().getDay() || 7;
  const today = plan?.days.find(
    (day) => day.dayOfWeek === dow && day.items.length,
  );
  const nextDay = plan?.days
    .filter((d) => d.items.length)
    .sort(
      (a, b) => ((a.dayOfWeek - dow + 7) % 7) - ((b.dayOfWeek - dow + 7) % 7),
    )[0];
  const fetchPlan = useCallback(() => {
    let active = true;
    setLoading(true);
    setDraft(null);
    planAPI
      .getMyPlan()
      .then(async (p) => {
        const exercises = p ? await fetchPlanCatalog() : [];
        if (active) {
          setPlan(p?.active ? p : null);
          setCatalog(exercises);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) return fetchPlan();
  }, [focused, fetchPlan, reload]);
  const [greeting, setGreeting] = useState<string | null>(null);
  useEffect(() => {
    if (!focused) {
      setGreeting(null);
      return;
    }
    if (!model.ready || loading || loadError || greeted.current || s) return;
    greeted.current = true;
    const line = !plan
      ? "Let's put together a workout plan."
      : today
        ? "Ready to get moving?"
        : "It's a rest day. Want to take a look at what's coming up?";
    setGreeting("Hey, good to see you! It's Matt. " + line);
  }, [focused, loading, loadError, model.ready, plan, s, today]);

  const exercise = useCallback(function exercise(
    item: DayPlanItemResponse,
    id: string,
    choice?: Exercise,
  ): MattExercise {
    const timed =
      choice?.loggingMode === "DURATION" ||
      choice?.loggingMode === "DISTANCE_DURATION" ||
      item.muscleGroup.toLowerCase() === "cardio";
    return {
      instance: id,
      id: choice?.id ?? 0,
      name: choice?.name || item.muscleGroup,
      muscle: item.muscleGroup,
      instructions: choice?.instructions,
      timed,
      sets: [],
      plannedSets: timed ? 1 : item.plannedSets,
      plannedReps: item.plannedReps,
      restSeconds: today?.restSeconds ?? today?.items.find((entry) => entry.restSeconds != null)?.restSeconds ?? 60,
      setTargets: timed ? undefined : item.setTargets,
      weightLbs: item.weightLbs,
    };
  }, [today]);
  const prepare = useCallback(() => {
    if (!today) return;
    setDraft(
      today.items.flatMap((item) =>
        Array.from({ length: item.exerciseId ? 1 : item.targetCount }, (_, i) =>
          exercise(
            item,
            String(item.id) + "-" + i,
            catalog.find((x) => x.id === item.exerciseId),
          ),
        ),
      ),
    );
  }, [catalog, exercise, today]);

  useEffect(() => {
    if (review !== "today" || openedReview.current || !focused ||
      !model.ready || s || loading || loadError || !today) return;
    openedReview.current = true;
    prepare();
  }, [review, focused, model.ready, s, loading, loadError, today, prepare]);

  function patch(index: number, value: Partial<MattExercise>) {
    setDraft(
      (items) =>
        items?.map((item, i) => (i === index ? { ...item, ...value } : item)) ??
        null,
    );
  }
  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/ai");
  }
  async function start() {
    if (!draft?.length || busy) return;
    setBusy(true);
    try {
      if (currentSession)
        throw new Error(
          "Finish your active exercise before starting a guided workout.",
        );
      if (
        draft.some(
          (e) =>
            !e.id ||
            (!e.timed &&
              plannedSetTargets(e).some((target) => !target.reps)),
        )
      )
        throw new Error(
          "Choose an exercise and enter reps for every strength set.",
        );
      const now = Date.now();
      const queue = draft.map((e, i) => ({
        ...e,
        startedAt: i === 0 ? now : undefined,
      }));
      await model.update((existing) => {
        if (existing) throw new Error("A guided workout already exists.");
        return {
          id: "matt-" + now.toString(36),
          queue,
          completed: [],
          setStartedAt: now,
          restUntil: null,
          pending: [],
          ended: false,
          revision: 1,
        };
      });
      setGreeting(null);
      setDraft(null);
    } catch (err) {
      Alert.alert(
        "Start workout",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function action(type: MattAction) {
    if (s)
      model
        .act(type, s.revision)
        .catch((err) => Alert.alert("Matt", err.message));
  }
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.row}>
        <Text style={styles.title}>Matt</Text>
        <Pressable
          accessibilityRole="button"
          onPress={leave}
          style={styles.button}
        >
          <Text>{s && !s.ended ? "Save & leave" : "Not now"}</Text>
        </Pressable>
      </View>
      {!!model.error && (
        <View style={styles.card}>
          <Text>{model.error}</Text>
          {!!s?.pending.length && (
            <Button title="Retry History sync" onPress={model.retry} />
          )}
        </View>
      )}
      {!model.ready ? (
        <ActivityIndicator />
      ) : s ? (
        s.ended ? (
          <View style={styles.card}>
            <MattAvatar size={125} celebrating />
            <Text style={styles.heading}>Workout finished</Text>
            {s.completed.map((e) => (
              <Text key={e.instance}>
                {e.name} · {e.sets.length} {e.timed ? "timed interval" : "sets"}
              </Text>
            ))}
            <Text>
              {s.pending.length
                ? "Syncing with History…"
                : "History is up to date."}
            </Text>
            <Button
              title="Done"
              primary
              disabled={!!s.pending.length}
              onPress={() => {
                void model.update(() => null).then(leave);
              }}
            />
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Button title={voiceEnabled ? "Stop Matt" : "Start Matt"} onPress={() => setVoiceEnabled(!voiceEnabled)} />
              {voiceEnabled && <MattVoice
                key={gym?.id ?? "independent"}
                gym={gym}
                username={username}
                session={s}
                act={model.act}
              />}
            </View>
            <View style={styles.card}>
              <Text style={styles.eyebrow}>
                {s.restUntil ? "REST" : "CURRENT EXERCISE"}
              </Text>
              <Text style={styles.heading}>{s.queue[0]?.name}</Text>
              <Text>{cue(s)}</Text>
              {s.restUntil ? (
                <Button
                  title="Finish rest"
                  primary
                  onPress={() => action("rest_finished")}
                />
              ) : (
                <>
                  <Button
                    title={
                      s.queue[0]?.timed ? "Finish timed exercise" : "Set done"
                    }
                    primary
                    onPress={() => action("set_completed")}
                  />
                  <Button
                    title="I got the Equipment/I'm ready"
                    onPress={() => action("equipment_claimed")}
                  />
                  <Button
                    title="Skip exercise"
                    onPress={() => action("skip_exercise")}
                  />
                </>
              )}
              <Button
                title="End workout"
                onPress={() =>
                  Alert.alert(
                    "Finish this workout?",
                    "Your completed sets will be saved.",
                    [
                      { text: "Keep going" },
                      { text: "Finish", onPress: () => action("end_session") },
                    ],
                  )
                }
              />
            </View>
          </>
        )
      ) : loading ? (
        <ActivityIndicator />
      ) : loadError ? (
        <View style={styles.card}>
          <Text>Couldn’t load your plan.</Text>
          <Button title="Retry" onPress={() => setReload((n) => n + 1)} />
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <MattAvatar size={126} />
            {focused && greeting && <MattGreeting line={greeting} />}
            <Text style={styles.heading}>Hey {username}!</Text>
            <Text style={styles.sub}>
              {!plan
                ? "Let’s create your workout plan so I can guide you through it."
                : today
                  ? "I’m here to guide you through your workout."
                  : "Today is a rest day."}
            </Text>
          </View>
          {!plan ? (
            <Button
              title="Create a plan"
              primary
              onPress={() => router.push("/settings/plan")}
            />
          ) : !today ? (
            <View style={styles.card}>
              {nextDay && (
                <>
                  <Text style={styles.heading}>
                    Up next · {days[nextDay.dayOfWeek - 1]}
                  </Text>
                  <Button
                    title={preview ? "Hide preview" : "Preview workout"}
                    onPress={() => setPreview(!preview)}
                  />
                  {preview &&
                    nextDay.items.map((i) => (
                      <Text key={i.id}>{i.exerciseName || i.muscleGroup}</Text>
                    ))}
                </>
              )}
              <Button
                title="Edit plan"
                onPress={() => router.push("/settings/plan")}
              />
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.eyebrow}>{days[dow - 1].toUpperCase()}</Text>
              <Text style={styles.heading}>{today.label || plan.name}</Text>
              {!draft ? (
                <>
                  {today.items.map((i) => (
                    <Text key={i.id}>{i.exerciseName || i.muscleGroup}</Text>
                  ))}
                  <Button title="Review workout" primary onPress={prepare} />
                </>
              ) : (
                <>
                  <Text style={styles.item}>Rest between sets (sec)</Text>
                  <TargetInput label="Rest between sets in seconds" max={3600}
                    value={draft[0]?.restSeconds}
                    onChange={(restSeconds) => setDraft((items) =>
                      items?.map((item) => ({ ...item, restSeconds: restSeconds ?? 60 })) ?? null
                    )} />
                  {draft.map((e, i) => (
                    <View key={e.instance} style={{ gap: 6 }}>
                      <Text style={styles.item}>{e.name}</Text>
                      {!e.id ? (
                        <>
                          <Text>Choose an exercise for this goal</Text>
                          {catalog
                            .filter(
                              (c) =>
                                c.muscleGroup.toLowerCase() ===
                                e.muscle.toLowerCase(),
                            )
                            .map((c) => (
                              <Button
                                key={c.id}
                                title={c.name}
                                onPress={() =>
                                  patch(i, {
                                    id: c.id,
                                    name: c.name,
                                    instructions: c.instructions,
                                    timed: [
                                      "DISTANCE_DURATION",
                                      "DURATION",
                                    ].includes(c.loggingMode),
                                  })
                                }
                              />
                            ))}
                        </>
                      ) : e.timed ? (
                        <Text>Timed exercise</Text>
                      ) : (
                        <TargetFields value={e} onChange={(v) => patch(i, v)} />
                      )}
                    </View>
                  ))}
                  <Button
                    primary
                    title="Start workout"
                    disabled={busy}
                    onPress={start}
                  />
                </>
              )}
              <Button
                title="Edit weekly plan"
                onPress={() => router.push("/settings/plan")}
              />
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F2F6F0" },
  content: { padding: 20, gap: 16, paddingBottom: 56 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 32, fontWeight: "800", color: "#173D32" },
  heading: { fontSize: 24, fontWeight: "700", color: "#173D32" },
  hero: { alignItems: "center", padding: 18, gap: 8 },
  sub: { textAlign: "center", fontSize: 16, color: "#435C4D" },
  card: { backgroundColor: "white", borderRadius: 22, padding: 20, gap: 14 },
  item: { fontSize: 17, fontWeight: "600" },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1.3,
    color: "#39704F",
    fontWeight: "700",
  },
  button: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#E8F2E9",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  primary: { backgroundColor: "#205940" },
  buttonText: { fontSize: 15, fontWeight: "600", color: "#19492F" },
});
