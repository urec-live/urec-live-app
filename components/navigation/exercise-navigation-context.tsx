import { createContext, useContext } from "react";

/** Shared exercise details stay in the stack that opened them. */
export const ExerciseNavigationContext = createContext<"workout" | "equipment" | "ai" | null>(null);
export function useExerciseDetailPathname() {
  const stack = useContext(ExerciseNavigationContext);
  return stack === "ai" ? "/(tabs)/(ai)/explore/exercise/[id]" as const : stack === "equipment"
    ? "/(tabs)/(equipment)/exercise/[id]" as const
    : "/(tabs)/(workout)/exercise/[id]" as const;
}

/** Equipment links retain the tab that opened the exercise or equipment list. */
export function useMachineDetailPathname() {
  const stack = useContext(ExerciseNavigationContext);
  return stack === "ai" ? "/(tabs)/(ai)/explore/machine/[id]" as const : stack === "equipment"
    ? "/(tabs)/(equipment)/machine/[id]" as const
    : "/(tabs)/(workout)/machine/[id]" as const;
}

/** Isolated machine renders default to Equipment; mounted routes use their tab's provider. */
export function useMachineExercisePathname() {
  const stack = useContext(ExerciseNavigationContext);
  return stack === "ai" ? "/(tabs)/(ai)/explore/exercise/[id]" as const : stack === "workout"
    ? "/(tabs)/(workout)/exercise/[id]" as const
    : "/(tabs)/(equipment)/exercise/[id]" as const;
}

/** Machine actions open sheets in the same tab as the machine. */
export function useMachineActionPathnames() {
  const stack = useContext(ExerciseNavigationContext);
  if (stack === "workout") return {
    help: "/(tabs)/(workout)/help-request" as const,
    report: "/(tabs)/(workout)/report-issue" as const,
    demo: "/(tabs)/(workout)/demo-player" as const,
  };
  if (stack === "ai") return {
    help: "/(tabs)/(ai)/help-request" as const,
    report: "/(tabs)/(ai)/report-issue" as const,
    demo: "/(tabs)/(ai)/demo-player" as const,
  };
  return { help: "/help-request" as const, report: "/report-issue" as const, demo: "/demo-player" as const };
}
