import AsyncStorage from "@react-native-async-storage/async-storage";
import { useDeferredFocusEffect } from "@/hooks/useDeferredFocusEffect";
import { useCallback, useState } from "react";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchCompletedWorkoutTimes, STALE_MS } from "@/services/cachedResources";
import { getWeeklyWorkoutGoal, weekKey, type WeeklyTargets } from "@/utils/weeklyWorkoutGoal";

export function useWeeklyWorkoutGoal(username?: string, includeDays = false) {
  const { workoutHistory, flushPendingSessions } = useWorkout();
  const storageKey = username ? `weekly_workout_targets:${username}` : null;
  const history = useCachedResource(
    username ? cacheKeys.user(username, "weekly-goal") : null,
    async () => {
      await flushPendingSessions();
      return fetchCompletedWorkoutTimes();
    },
    { staleTime: STALE_MS.user },
  );
  const [saved, setSaved] = useState<{ key: string; targets: WeeklyTargets }>();
  const [targetError, setTargetError] = useState(false);
  const [, setCurrentWeek] = useState(() => weekKey(new Date()));
  const targets = saved?.key === storageKey ? saved?.targets : undefined;
  const { revalidate } = history;

  const reloadTargets = useCallback(async (isActive: () => boolean = () => true) => {
    if (!storageKey) return;
    try {
      const raw = await AsyncStorage.getItem(storageKey);
      if (!isActive()) return;
      setSaved({ key: storageKey, targets: raw ? JSON.parse(raw) : {} });
      setTargetError(false);
    } catch {
      if (isActive()) setTargetError(true);
    }
  }, [storageKey]);

  useDeferredFocusEffect(useCallback(() => {
    let active = true;
    void reloadTargets(() => active);
    revalidate();
    const updateWeek = () => setCurrentWeek(weekKey(new Date()));
    updateWeek();
    const timer = setInterval(updateWeek, 30_000);
    return () => { active = false; clearInterval(timer); };
  }, [reloadTargets, revalidate]));

  const localCompletions = workoutHistory.flatMap(({ sessions }) =>
    sessions.flatMap(({ endTime }) => endTime == null ? [] : [endTime]),
  );
  const goal = getWeeklyWorkoutGoal(
    [...(history.data ?? []), ...localCompletions], targets ?? {}, new Date(), includeDays,
  );

  async function saveTarget(value: number) {
    if (!storageKey || !targets) return;
    const updated = { ...targets, [weekKey(new Date())]: value };
    await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
    setSaved({ key: storageKey, targets: updated });
  }

  return { ...history, ...goal, targets, targetError, reloadTargets, saveTarget };
}
