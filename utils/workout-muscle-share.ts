export const workoutMuscles = [
  "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Forearms",
  "Core", "Glutes", "Quads", "Hamstrings", "Calves",
] as const;

export type WorkoutMuscle = typeof workoutMuscles[number];

type MuscleLog = {
  startedAt: string;
  endedAt: string | null;
  muscleGroup: string | null;
};

const groupByLabel = new Map<string, WorkoutMuscle>(
  workoutMuscles.map(muscle => [muscle.toLowerCase(), muscle]),
);
groupByLabel.set("abs", "Core");
groupByLabel.set("abdominals", "Core");
groupByLabel.set("quadriceps", "Quads");

export function workoutWindowStart(now: number) {
  return now - 30 * 24 * 60 * 60 * 1000;
}

export function workoutMuscleShare(logs: MuscleLog[], now: number) {
  const start = workoutWindowStart(now);
  const counts = new Map<WorkoutMuscle, number>();
  let mapped = 0;
  let other = 0;

  for (const log of logs) {
    if (!log.endedAt) continue;
    const started = Date.parse(log.startedAt);
    if (!(started >= start && started <= now)) continue;

    const muscle = groupByLabel.get(log.muscleGroup?.trim().toLowerCase() ?? "");
    if (muscle) {
      counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
      mapped++;
    } else {
      other++;
    }
  }

  const muscles = workoutMuscles.map(muscle => {
    const count = counts.get(muscle) ?? 0;
    return { muscle, count, share: mapped ? count / mapped : 0 };
  });
  return { muscles, mapped, other };
}
