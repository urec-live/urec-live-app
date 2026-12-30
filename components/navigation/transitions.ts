import { createContext, useContext } from "react";
import { Platform } from "react-native";

export const FADE_DURATION_MS = 150;
export const DETAIL_DURATION_MS = 280;

// iOS supports a custom duration for simple_push; Android uses its native slide timing.
export const detailTransition = {
  animation: Platform.OS === "ios" ? "simple_push" as const : "slide_from_right" as const,
  animationDuration: DETAIL_DURATION_MS,
};

export const fadeTransition = {
  animation: "fade" as const,
  animationDuration: FADE_DURATION_MS,
};

// Bottom-tab resets can change a nested native stack as well as the selected tab.
// Commit the fade preset before dispatching that reset so it cannot play a push/pop.
export const TabResetFadeContext = createContext(false);

export function useDetailTransition() {
  return useContext(TabResetFadeContext) ? fadeTransition : detailTransition;
}
