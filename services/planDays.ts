import type { Exercise, LoggingMode } from "./exerciseAPI";
import type { LoggerExercise } from "./mattLogger";
import type { DayPlanDto, DayPlanItemDto, DayPlanItemResponse, WorkoutPlanRequest, WorkoutPlanResponse } from "./planAPI";

// Copies a saved plan item into the shape POST/PUT /api/plans take, keeping every target.
// The server fills in the exercise's name and equipment from the catalog, so they aren't sent.
function itemRequest(item: DayPlanItemResponse, sortOrder: number): DayPlanItemDto {
  return {
    exerciseId: item.exerciseId,
    muscleGroup: item.muscleGroup,
    targetCount: item.targetCount,
    sortOrder,
    ...(item.plannedSets != null && { plannedSets: item.plannedSets }),
    ...(item.plannedReps != null && { plannedReps: item.plannedReps }),
    ...(item.restSeconds != null && { restSeconds: item.restSeconds }),
    ...(item.weightLbs != null && { weightLbs: item.weightLbs }),
    ...(item.setTargets != null && { setTargets: item.setTargets }),
  };
}

// Every day of a saved plan in the shape POST/PUT /api/plans take, each day's exercises in order
function dayRequests(plan: WorkoutPlanResponse | null): DayPlanDto[] {
  return (plan?.days ?? []).map((day) => ({
    dayOfWeek: day.dayOfWeek,
    ...(day.label && { label: day.label }),
    ...(day.restSeconds != null && { restSeconds: day.restSeconds }),
    items: [...day.items].sort((a, b) => a.sortOrder - b.sortOrder).map(itemRequest),
  }));
}

// The whole plan with `exercises` added to the end of one weekday. Saving a plan replaces every day
// on the server, so the other days are sent back unchanged. With no plan yet, this starts "My Plan".
// Exercises already on that day aren't added twice.
export function planWithExercisesOnDay(
  plan: WorkoutPlanResponse | null, dayOfWeek: number, exercises: Exercise[],
): WorkoutPlanRequest {
  const days = dayRequests(plan);
  let day = days.find((entry) => entry.dayOfWeek === dayOfWeek);
  if (!day) {
    day = { dayOfWeek, items: [] };
    days.push(day);
    days.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }
  const existing = day.items;
  const additions = exercises.filter((exercise) => !existing.some((item) => item.exerciseId === exercise.id));
  day.items = [...existing, ...additions.map((exercise, index) => ({
    exerciseId: exercise.id,
    muscleGroup: exercise.muscleGroup,
    targetCount: 1,
    sortOrder: existing.length + index,
  }))];
  return { name: plan?.name.trim() || "My Plan", days };
}

// Timed exercises: a day's workout always shows one row for them, whatever the plan says, so their
// set count is neither compared nor synced (see buildBlocks in app/workout-session.tsx)
const TIMED_MODES: ReadonlySet<LoggingMode> = new Set<LoggingMode>(["DURATION", "DISTANCE_DURATION"]);
const countsSets = (exercise: LoggerExercise) => exercise.exerciseId != null && !TIMED_MODES.has(exercise.mode);

// How many sets a plan item has: its list of set targets, or plannedSets (1 when unset). The same rule
// as plannedSetTargets in components/matt/TargetFields.tsx, which a day's workout is built from.
const setCount = (item: DayPlanItemDto) => item.setTargets?.length ?? item.plannedSets ?? 1;

// The item with `count` sets (at least 1: a split's exercise has one). A list of set targets loses
// sets from the end, and new sets repeat its last target. Without a list, every set has the item's
// one target, so only plannedSets changes.
function withSetCount(item: DayPlanItemDto, count: number): DayPlanItemDto {
  const sets = Math.max(1, count);
  const targets = item.setTargets;
  if (!targets?.length) return { ...item, plannedSets: sets };
  return {
    ...item,
    plannedSets: sets,
    setTargets: Array.from({ length: sets }, (_, index) => ({ ...(targets[index] ?? targets[targets.length - 1]) })),
  };
}

/**
 * What Sync carries from a day's workout: each exercise in order and how many sets it has. Two
 * workouts with the same shape would sync the same. A muscle goal (no exercise picked yet) has no
 * sets, and a timed exercise's rows don't count.
 */
export function workoutShape(exercises: LoggerExercise[]): string {
  return JSON.stringify(exercises.map((exercise) =>
    [exercise.exerciseId ?? `muscle:${exercise.muscle}`, countsSets(exercise) ? exercise.rows.length : null]));
}

/**
 * The whole plan with one weekday made to match a day's workout (Sync on Today's workout): the
 * workout's exercises, in its order, each with as many sets as it has there. The rest of each
 * exercise's targets (reps, weight, rest) stays as the plan had it; a new exercise gets none, like
 * one added with + Add Exercises. Saving a plan replaces every day on the server, so the other days
 * are sent back unchanged. A workout with no exercises takes the day out of the plan (a day off).
 * With no plan, this starts "Custom Split" with that one day.
 */
export function planWithWorkoutDay(
  plan: WorkoutPlanResponse | null, dayOfWeek: number, exercises: LoggerExercise[],
): WorkoutPlanRequest {
  const days = dayRequests(plan);
  const day = days.find((entry) => entry.dayOfWeek === dayOfWeek);
  // Workout exercises find their plan item by exercise (a muscle goal by its muscle), not by the
  // item's id, which changes every time the plan is saved
  const unmatched = [...(day?.items ?? [])];
  const items = exercises.map((exercise, sortOrder): DayPlanItemDto => {
    const index = unmatched.findIndex((item) => exercise.exerciseId != null
      ? item.exerciseId === exercise.exerciseId
      : item.exerciseId == null && item.muscleGroup === exercise.muscle);
    const saved = index >= 0 ? unmatched.splice(index, 1)[0] : undefined;
    const item: DayPlanItemDto = saved ? { ...saved, sortOrder }
      : { exerciseId: exercise.exerciseId ?? null, muscleGroup: exercise.muscle, targetCount: 1, sortOrder };
    return countsSets(exercise) ? withSetCount(item, exercise.rows.length) : item;
  });
  const others = days.filter((entry) => entry.dayOfWeek !== dayOfWeek);
  // The day keeps its name ("Pull") and rest length
  const synced: DayPlanDto[] = items.length ? [{ ...day, dayOfWeek, items }] : [];
  return {
    name: plan?.name.trim() || "Custom Split",
    days: [...others, ...synced].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
  };
}

/** Whether Sync would change that weekday in the plan: its exercises, their order or their set counts */
export function syncChangesPlan(plan: WorkoutPlanResponse | null, dayOfWeek: number, exercises: LoggerExercise[]): boolean {
  const itemsOn = (days: DayPlanDto[]) => days.find((entry) => entry.dayOfWeek === dayOfWeek)?.items ?? [];
  const shape = (items: DayPlanItemDto[]) => JSON.stringify(items.map((item) =>
    [item.exerciseId ?? null, item.muscleGroup, item.targetCount, setCount(item)]));
  return shape(itemsOn(dayRequests(plan))) !== shape(itemsOn(planWithWorkoutDay(plan, dayOfWeek, exercises).days));
}
