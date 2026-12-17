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

// Shown in this order: the recommended split first, Custom Split last
export const SPLITS: Split[] = [
  { id: "push-pull-legs", name: "Push Pull Legs", detail: "Push, pull and leg days on repeat. A great place to start.", keywords: ["ppl"] },
  { id: "full-body", name: "Full Body", detail: "Every major muscle in each workout, 2 to 3 days a week.", keywords: ["total body"] },
  { id: "upper-lower", name: "Upper Lower", detail: "Alternate upper-body days and lower-body days.", keywords: ["upper/lower"] },
  { id: "push-pull", name: "Push Pull", detail: "Alternate pushing days and pulling days.", keywords: ["push/pull"] },
  { id: "bro-split", name: "Bro Split", detail: "One muscle group a day: chest, back, shoulders, arms, legs.", keywords: ["body part"] },
  { id: "custom", name: "Custom Split", detail: "Build your own week.", keywords: ["own"] },
];

export const RECOMMENDED_SPLIT: SplitId = "push-pull-legs";

// Splits whose name or keywords contain what was typed (ignoring capitals and extra spaces)
export function searchSplits(query: string): Split[] {
  const text = query.trim().toLowerCase();
  if (!text) return SPLITS;
  return SPLITS.filter(split => [split.name, ...split.keywords].some(word => word.toLowerCase().includes(text)));
}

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
const pull: Workout = { label: "Pull", exercises: ["One Arm Dumbbell Row", "Lat Pulldown", "Dumbbell Curl"] };
const legs: Workout = { label: "Legs", exercises: ["Goblet Squat", "Dumbbell Romanian Deadlift", "Bodyweight Calf Raise"] };
const upper: Workout = { label: "Upper Body", exercises: ["Dumbbell Bench Press", "One Arm Dumbbell Row", "Dumbbell Shoulder Press"] };
const full: Workout = { label: "Full Body", exercises: ["Goblet Squat", "Push Up", "One Arm Dumbbell Row", "Dumbbell Romanian Deadlift"] };
const pushWithLegs: Workout = { label: "Push", exercises: ["Goblet Squat", ...push.exercises] };
const pullWithLegs: Workout = { label: "Pull", exercises: ["Dumbbell Romanian Deadlift", ...pull.exercises] };

// Only training days are stored. The editor shows the rest of the week as rest days.
const weeks: Record<SplitId, Record<number, Workout>> = {
  "push-pull-legs": { 1: pplPush, 3: pull, 5: legs },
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
