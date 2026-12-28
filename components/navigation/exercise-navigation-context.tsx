import { createContext, useContext } from "react";

/** Shared exercise details stay in the stack that opened them. */
export const ExerciseNavigationContext = createContext<"workout" | "equipment">("workout");
export function useExerciseDetailPathname() {
  return useContext(ExerciseNavigationContext) === "equipment"
    ? "/(tabs)/(equipment)/exercise/[id]" as const
    : "/(tabs)/(workout)/exercise/[id]" as const;
}
