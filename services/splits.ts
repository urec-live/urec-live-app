import type { Exercise } from "@/services/exerciseAPI";
import type { DayPlanItemDto, WorkoutPlanRequest } from "@/services/planAPI";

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

// The Push day of Push Pull Legs. `names` lists what the exercise may be called in the exercise list:
// the team's catalog renamed a few (Chest Fly is "Dumbbell Fly" there), and older databases keep the old name.
export const PUSH_DAY = [
  { names: ["Decline Push Up"], sets: 3 },
  { names: ["Bench Press"], sets: 3 },
  { names: ["Chest Fly", "Dumbbell Fly"], sets: 2 },
  { names: ["Machine Shoulder Press"], sets: 3 },
  { names: ["Shoulder Press", "Dumbbell Shoulder Press"], sets: 3 },
  { names: ["Cable Lateral Raise"], sets: 3 },
  { names: ["Tricep Pushdown", "Triceps Pushdown"], sets: 3 },
  { names: ["Tricep Dips", "Parallel Bar Dip"], sets: 2 },
];

// Builds the weekly plan for Push Pull Legs with today's day as the Push day.
// The plan needs each exercise's id from the exercise list, so a missing one stops it with its name.
export function pushPullLegsPlan(catalog: Exercise[], dayOfWeek: number): WorkoutPlanRequest {
  const items: DayPlanItemDto[] = [];
  const missing: string[] = [];
  PUSH_DAY.forEach((entry, index) => {
    const wanted = entry.names.map(name => name.toLowerCase());
    const matches = catalog.filter(exercise => wanted.includes(exercise.name.toLowerCase()));
    // Prefer the team's exercise over one a member made with the same name
    const exercise = matches.find(match => !match.custom) ?? matches[0];
    if (!exercise) {
      missing.push(entry.names[0]);
      return;
    }
    items.push({ exerciseId: exercise.id, muscleGroup: exercise.muscleGroup, targetCount: 1, sortOrder: index, plannedSets: entry.sets });
  });
  if (missing.length) throw new Error(`Couldn't find ${missing.join(", ")} in the exercise list.`);
  return { name: "Push Pull Legs", days: [{ dayOfWeek, label: "Push", items }] };
}
