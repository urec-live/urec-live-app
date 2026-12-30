import { createContext } from "react";

export const FADE_DURATION_MS = 150;

export const fadeTransition = {
  animation: "fade" as const,
  animationDuration: FADE_DURATION_MS,
};

// Bottom-tab resets can change a nested stack as well as the selected tab.
// Commit the fade preset before dispatching that reset so it cannot play a push/pop.
export const TabResetFadeContext = createContext(false);
