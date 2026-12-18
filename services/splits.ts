import type { Exercise } from "@/services/exerciseAPI";
import type { WorkoutPlanRequest } from "@/services/planAPI";

export type SplitId = "push-pull-legs" | "full-body" | "upper-lower" | "push-pull" | "bro-split" | "custom";

export interface Split {
  id: SplitId;
  name: string;
  detail: string;
  // Other words people might search for, like "ppl"
  keywords: string[];
}

// Shown in this order: Custom Split first, then Push Pull Legs and the rest.
// Custom Split is on top so members who already follow their own routine find it straight away.
// Push Pull Legs stays the recommended split and is picked by default (RECOMMENDED_SPLIT below),
// so a member who just taps Next still gets a ready-made week.
export const SPLITS: Split[] = [
  { id: "custom", name: "Custom Split", detail: "Build your own week.", keywords: ["own"] },
  { id: "push-pull-legs", name: "Push Pull Legs", detail: "Push, pull and legs, twice a week, with Sunday off. A great place to start.", keywords: ["ppl"] },
  { id: "full-body", name: "Full Body", detail: "Every major muscle in each workout, 2 to 3 days a week.", keywords: ["total body"] },
  { id: "upper-lower", name: "Upper Lower", detail: "Alternate upper-body days and lower-body days.", keywords: ["upper/lower"] },
  { id: "push-pull", name: "Push Pull", detail: "Alternate pushing days and pulling days.", keywords: ["push/pull"] },
  { id: "bro-split", name: "Bro Split", detail: "One muscle group a day: chest, back, shoulders, arms, legs.", keywords: ["body part"] },
];

export const RECOMMENDED_SPLIT: SplitId = "push-pull-legs";

// Splits whose name or keywords contain what was typed (ignoring capitals and extra spaces)
export function searchSplits(query: string): Split[] {
  const text = query.trim().toLowerCase();
  if (!text) return SPLITS;
  return SPLITS.filter(split => [split.name, ...split.keywords].some(word => word.toLowerCase().includes(text)));
}

// A catalog name gets 3 sets. A list of names is one exercise under each name it may have
// (servers set up before a rename keep the old name, like "Chest Fly" for Dumbbell Fly).
type ExerciseSuggestion = string | { names: string[]; sets: number };
type Workout = { label: string; exercises: ExerciseSuggestion[] };

const push: Workout = { label: "Push", exercises: ["Push Up", "Dumbbell Shoulder Press", "Triceps Pushdown"] };
const pplPush: Workout = {
  label: "Push",
  exercises: [
    "Decline Push Up",
    "Bench Press",
    { names: ["Dumbbell Fly", "Chest Fly"], sets: 2 },
    "Machine Shoulder Press",
    { names: ["Dumbbell Shoulder Press", "Shoulder Press"], sets: 3 },
    "Cable Lateral Raise",
    { names: ["Triceps Pushdown", "Tricep Pushdown"], sets: 3 },
    { names: ["Parallel Bar Dip", "Tricep Dips"], sets: 2 },
  ],
};
// Push Pull Legs: push, pull, legs, then again with different exercises, Monday to Saturday, with Sunday off.
// The draft used to be a three-day week (Monday push, Wednesday pull, Friday legs) with short pull and leg days.
// Now every training day comes filled from the exercise catalog, like Monday's push day, so the week is ready to use.
const pplPull: Workout = {
  label: "Pull",
  exercises: [
    "Pull Up",
    "Barbell Row",
    "Lat Pulldown",
    "Seated Cable Row",
    "Face Pull",
    { names: ["Barbell Curl", "Bicep Curl"], sets: 3 },
    { names: ["Hammer Curl"], sets: 2 },
  ],
};
const pplLegs: Workout = {
  label: "Legs",
  exercises: [
    { names: ["Back Squat", "Squat"], sets: 3 },
    "Romanian Deadlift",
    "Leg Press",
    "Leg Curl",
    { names: ["Leg Extension"], sets: 2 },
    { names: ["Standing Calf Raise Machine", "Calf Raise"], sets: 3 },
  ],
};
const pplPushB: Workout = {
  label: "Push",
  exercises: [
    "Incline Dumbbell Press",
    "Machine Chest Press",
    { names: ["Cable Fly", "Cable Crossover"], sets: 2 },
    "Overhead Press",
    { names: ["Dumbbell Lateral Raise", "Lateral Raise"], sets: 3 },
    { names: ["EZ Bar Skull Crusher", "Skull Crusher"], sets: 3 },
    { names: ["Overhead Cable Extension"], sets: 2 },
  ],
};
const pplPullB: Workout = {
  label: "Pull",
  exercises: [
    { names: ["Conventional Deadlift", "Deadlift"], sets: 3 },
    "Chin Up",
    "One Arm Dumbbell Row",
    { names: ["Straight Arm Pulldown"], sets: 2 },
    { names: ["Bent Over Reverse Fly", "Rear Delt Fly"], sets: 3 },
    "Incline Dumbbell Curl",
    { names: ["Cable Curl"], sets: 2 },
  ],
};
const pplLegsB: Workout = {
  label: "Legs",
  exercises: [
    "Hack Squat",
    "Bulgarian Split Squat",
    { names: ["Barbell Hip Thrust", "Hip Thrust"], sets: 3 },
    "Seated Leg Curl",
    { names: ["Hip Abduction Machine"], sets: 2 },
    "Seated Calf Raise",
  ],
};
const pull: Workout = { label: "Pull", exercises: ["One Arm Dumbbell Row", "Lat Pulldown", "Dumbbell Curl"] };
const legs: Workout = { label: "Legs", exercises: ["Goblet Squat", "Dumbbell Romanian Deadlift", "Bodyweight Calf Raise"] };
const upper: Workout = { label: "Upper Body", exercises: ["Dumbbell Bench Press", "One Arm Dumbbell Row", "Dumbbell Shoulder Press"] };
const full: Workout = { label: "Full Body", exercises: ["Goblet Squat", "Push Up", "One Arm Dumbbell Row", "Dumbbell Romanian Deadlift"] };
const pushWithLegs: Workout = { label: "Push", exercises: ["Goblet Squat", ...push.exercises] };
const pullWithLegs: Workout = { label: "Pull", exercises: ["Dumbbell Romanian Deadlift", ...pull.exercises] };

// Only training days are stored. The editor shows the rest of the week as rest days.
const weeks: Record<SplitId, Record<number, Workout>> = {
  "push-pull-legs": { 1: pplPush, 2: pplPull, 3: pplLegs, 4: pplPushB, 5: pplPullB, 6: pplLegsB },
  "full-body": { 1: full, 3: full, 5: full },
  "upper-lower": { 1: upper, 2: { ...legs, label: "Lower Body" }, 4: upper, 5: { ...legs, label: "Lower Body" } },
  "push-pull": { 1: pushWithLegs, 2: pullWithLegs, 4: pushWithLegs, 5: pullWithLegs },
  "bro-split": {
    1: { label: "Chest", exercises: ["Dumbbell Bench Press", "Push Up"] },
    2: { label: "Back", exercises: ["One Arm Dumbbell Row", "Lat Pulldown"] },
    3: { label: "Shoulders", exercises: ["Dumbbell Shoulder Press", "Dumbbell Lateral Raise", "Bent Over Reverse Fly"] },
    4: { label: "Arms", exercises: ["Dumbbell Curl", "Triceps Pushdown"] },
    5: legs,
  },
  custom: {},
};

export function buildWeeklyDraft(split: Split, catalog: Exercise[]): WorkoutPlanRequest {
  const standardExercises = new Map(
    catalog.filter(exercise => !exercise.custom).map(exercise => [exercise.name.trim().toLowerCase(), exercise]),
  );

  return {
    name: split.name,
    days: Object.entries(weeks[split.id]).map(([day, workout]) => ({
      dayOfWeek: Number(day),
      label: workout.label,
      items: workout.exercises.flatMap(suggestion => {
        const names = typeof suggestion === "string" ? [suggestion] : suggestion.names;
        const exercise = names.map(name => standardExercises.get(name.toLowerCase())).find(Boolean);
        return exercise ? [{
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          equipmentType: exercise.equipmentType,
          muscleGroup: exercise.muscleGroup,
          targetCount: 1,
          plannedSets: typeof suggestion === "string" ? 3 : suggestion.sets,
        }] : [];
      }),
    })),
  };
}
