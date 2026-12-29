import { createContext, useContext } from "react";

/** Keep the shared split flow inside the tab that opened it. */
export const SplitNavigationContext = createContext<"workout" | "profile">("workout");
const paths = {
  workout: {
    list: "/(tabs)/(workout)/workout-splits",
    new: "/(tabs)/(workout)/workout-splits/new",
    draft: "/(tabs)/(workout)/workout-splits/draft",
    plan: "/(tabs)/(workout)/workout-splits/[id]",
  },
  profile: {
    list: "/(tabs)/(profile)/workout-splits",
    new: "/(tabs)/(profile)/workout-splits/new",
    draft: "/(tabs)/(profile)/workout-splits/draft",
    plan: "/(tabs)/(profile)/workout-splits/[id]",
  },
} as const;
export function useSplitPaths() { return paths[useContext(SplitNavigationContext)]; }
