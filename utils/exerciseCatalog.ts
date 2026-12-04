import type { Exercise } from "@/services/exerciseAPI";

export function isSelectableExercise(exercise: Pick<Exercise, "name" | "custom">): boolean {
  const name = exercise.name.trim().toLowerCase();
  return !!exercise.custom || (name !== "chest press" && name !== "incline chest press");
}
