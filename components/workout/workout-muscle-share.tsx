import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";

import MuscleShareFigure, { faceMuscles, muscleShareColor, percentLabel, type Side } from "@/components/workout/muscle-share-figure";
import { workoutColors as c } from "@/components/workout/palette";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchWorkoutMuscleHistory, STALE_MS } from "@/services/cachedResources";
import { localSessionResponses, mergeLocalSessions, useGuestData } from "@/services/guestWorkouts";
import { type WorkoutMuscle, workoutMuscleShare } from "@/utils/workout-muscle-share";

export default function WorkoutMuscleShare({ username }: { username?: string }) {
  const guest = useGuestData();
  const { flushPendingSessions } = useWorkout();
  const { data, loading, error, revalidate, refresh } = useCachedResource(
    username ? cacheKeys.workoutMuscleHistory(username) : null,
    async () => {
      await flushPendingSessions();
      return fetchWorkoutMuscleHistory();
    },
    { staleTime: STALE_MS.user },
  );
  const [, setLastFocusedAt] = useState(Date.now);
  const [selected, setSelected] = useState<WorkoutMuscle | null>(null);

  useFocusEffect(useCallback(() => {
    // Recompute the rolling window when returning to a mounted tab.
    setLastFocusedAt(Date.now());
    revalidate();
  }, [revalidate]));

  const local = localSessionResponses(guest.sessions, username ?? null);
  const busy = username ? loading && !local.length : !guest.ready && !guest.error;
  const unavailable = username ? !!error && !data && !local.length : !!guest.error && !local.length;
  const { muscles, mapped, other } = workoutMuscleShare(mergeLocalSessions(data ?? [], local), Date.now());
  const shares = new Map(muscles.map(({ muscle, share }) => [muscle, share]));

  return (
    <View style={s.card}>
      <View style={s.header}>
        <Text accessibilityRole="header" style={s.title}>Muscle balance</Text>
        <Text style={s.period}>Last 30 days</Text>
      </View>

      {busy ? <ActivityIndicator accessibilityLabel="Loading muscle balance" color={c.green} /> : unavailable ? (
        <View style={s.status}>
          <Text style={s.detail}>Workout history is unavailable.</Text>
          {username && (
            <Pressable accessibilityRole="button" onPress={() => void refresh()} style={s.retry}>
              <Text style={s.link}>Try again</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <>
          <Text style={s.detail}>
            {mapped ? "Share of exercise logs by primary muscle. Darker green shows a higher share."
              : "Log an exercise with a specific muscle group to start seeing your balance."}
          </Text>
          {username && !!error && <Text style={s.detail}>Showing saved history.</Text>}
          <BalanceViewer shares={shares} selected={selected} onSelect={muscle => setSelected(current => current === muscle ? null : muscle)} />
          {other > 0 && <Text style={s.detail}>
            {other} {other === 1 ? "log" : "logs"} without a specific muscle group left out.
          </Text>}
        </>
      )}
    </View>
  );
}

function BalanceViewer({ shares, selected, onSelect }: {
  shares: ReadonlyMap<WorkoutMuscle, number>;
  selected: WorkoutMuscle | null;
  onSelect: (muscle: WorkoutMuscle) => void;
}) {
  const angle = useRef(0);
  const origin = useRef(0);
  const motion = useRef<"idle" | "drag" | number>("idle");
  const pauseUntil = useRef(0);
  const [degrees, setDegrees] = useState(0);
  const side: Side = degrees >= 90 && degrees < 270 ? "back" : "front";
  const [width, setWidth] = useState(0);
  const page = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  const turn = useCallback((degrees: number) => {
    angle.current = degrees;
    const normalized = ((degrees % 360) + 360) % 360;
    setDegrees(Math.round(normalized) % 360);
  }, []);

  const show = (next: Side) => {
    const base = next === "front" ? 0 : 180;
    const target = base + 360 * Math.round((angle.current - base) / 360);
    if (reduceMotion) turn(target);
    motion.current = reduceMotion ? "idle" : target;
    pauseUntil.current = Date.now() + 6000;
  };

  useFocusEffect(useCallback(() => {
    if (reduceMotion) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const target = motion.current;
      if (typeof target === "number") {
        const delta = target - angle.current;
        const step = dt * 280;
        if (Math.abs(delta) <= step) { turn(target); motion.current = "idle"; }
        else turn(angle.current + Math.sign(delta) * step);
      } else if (target === "idle" && now >= pauseUntil.current) turn(angle.current + dt * 9);
    }, 32);
    return () => clearInterval(timer);
  }, [reduceMotion, turn]));

  useEffect(() => {
    const slide = Animated.timing(page, { toValue: side === "front" ? 0 : -width, duration: reduceMotion ? 0 : 240, useNativeDriver: true });
    slide.start();
    return () => slide.stop();
  }, [side, width, reduceMotion, page]);

  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: () => { origin.current = angle.current; motion.current = "drag"; },
    onPanResponderMove: (_, g) => turn(origin.current + g.dx * 1.4),
    onPanResponderRelease: () => { motion.current = "idle"; pauseUntil.current = Date.now() + 4000; },
    onPanResponderTerminate: () => { motion.current = "idle"; },
  });
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 8,
    onPanResponderRelease: (_, g) => {
      const distance = Math.abs(g.dx) >= Math.abs(g.dy) ? g.dx : g.dy;
      if (Math.abs(distance) > 18) show(distance < 0 ? "back" : "front");
    },
  });
  return (
    <View style={s.figures}>
      <View style={s.figure} {...drag.panHandlers}>
        <MuscleShareFigure degrees={degrees} side={side} shares={shares} selected={selected} />
        <Text style={s.detail}>{side === "front" ? "Front" : "Back"}</Text>
      </View>
      <View style={s.panel} onLayout={e => setWidth(e.nativeEvent.layout.width)} {...swipe.panHandlers}>
        <View style={s.tabs}>
          {(["front", "back"] as const).map(face => (
            <Pressable key={face} accessibilityRole="tab" accessibilityState={{ selected: face === side }}
              onPress={() => show(face)} style={[s.tab, face === side && s.selected]}>
              <Text style={s.link}>{face === "front" ? "Front" : "Back"}</Text>
            </Pressable>
          ))}
        </View>
        {width > 0 && <Animated.View style={{ flexDirection: "row", width: width * 2, transform: [{ translateX: page }] }}>
          {(["front", "back"] as const).map(face => (
            <View key={face} style={{ width }} accessibilityElementsHidden={face !== side}
              importantForAccessibility={face === side ? "auto" : "no-hide-descendants"}>
              {[...faceMuscles[face]]
                .sort((a, b) => (shares.get(b) ?? 0) - (shares.get(a) ?? 0))
                .map(muscle => {
                  const share = shares.get(muscle) ?? 0;
                  return <Pressable key={muscle} accessibilityRole="button" accessibilityState={{ selected: selected === muscle }}
                    onPress={() => onSelect(muscle)} style={[s.group, selected === muscle && s.selected]}>
                    <View style={[s.dot, { backgroundColor: muscleShareColor(share) }]} />
                    <Text style={s.groupName}>{muscle}</Text><Text style={s.percent}>{percentLabel(share)}</Text>
                  </Pressable>;
                })}
            </View>
          ))}
        </Animated.View>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, gap: 10 },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  title: { color: c.forest, fontSize: 20, fontWeight: "800" },
  period: { color: c.green, fontSize: 13, fontWeight: "700" },
  detail: { color: c.muted, fontSize: 13, lineHeight: 19 },
  figures: { flexDirection: "row", backgroundColor: c.canvas, borderRadius: 16, padding: 12, gap: 12 },
  figure: { alignItems: "center", justifyContent: "center", flex: 1, gap: 4 },
  panel: { flex: 1.35, overflow: "hidden" },
  tabs: { flexDirection: "row" },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  group: { minHeight: 32, flexDirection: "row", alignItems: "center", padding: 6, gap: 5, borderRadius: 10 },
  selected: { backgroundColor: c.pale },
  dot: { height: 9, width: 9, borderRadius: 5 },
  groupName: { color: c.forest, fontSize: 13, flex: 1 },
  percent: { color: c.forest, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  status: { alignItems: "flex-start" },
  retry: { minHeight: 44, justifyContent: "center" },
  link: { color: c.green, fontWeight: "700" },
});
