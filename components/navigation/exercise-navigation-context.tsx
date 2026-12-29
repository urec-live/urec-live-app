import { createContext, useContext } from "react";

/** Shared exercise details stay in the stack that opened them. */
export const ExerciseNavigationContext = createContext<"workout" | "equipment" | "ai">("workout");
export function useExerciseDetailPathname() {
  const stack = useContext(ExerciseNavigationContext);
  return stack === "ai" ? "/(tabs)/(ai)/explore/exercise/[id]" as const : stack === "equipment"
    ? "/(tabs)/(equipment)/exercise/[id]" as const
    : "/(tabs)/(workout)/exercise/[id]" as const;
}

/** Machine pages normally belong to Equipment, including isolated screen renders. */
export function useMachineExercisePathname() {
  return useContext(ExerciseNavigationContext) === "ai"
    ? "/(tabs)/(ai)/explore/exercise/[id]" as const
    : "/(tabs)/(equipment)/exercise/[id]" as const;
}
