import { type StackNavigationOptions } from "@react-navigation/stack";
import { useContext } from "react";
import { Easing } from "react-native";
import { FADE_DURATION_MS, TabResetFadeContext } from "./transitions";
import { slideFadeTransition } from "./slide-fade";

const fadeTiming = { animation: "timing" as const, config: { duration: FADE_DURATION_MS } };
export const innerFadeTransition: StackNavigationOptions = {
  animation: "fade",
  cardStyle: { backgroundColor: "transparent" },
  transitionSpec: { open: fadeTiming, close: fadeTiming },
};

export const innerSheetTransition: StackNavigationOptions = {
  presentation: "transparentModal",
  animation: "slide_from_bottom",
  gestureDirection: "vertical",
  // The sheet animates its own panel; its full-screen scrim must stay still.
  cardStyleInterpolator: () => ({ cardStyle: { opacity: 1 } }),
  gestureEnabled: false,
  cardStyle: { backgroundColor: "transparent" },
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
  // Use the same progress for the panel and the stationary scrim.
  transitionSpec: {
    open: { animation: "timing", config: { duration: 440, easing: Easing.bezier(0.25, 0.1, 0.25, 1) } },
    close: { animation: "timing", config: { duration: 360, easing: Easing.inOut(Easing.cubic) } },
  },
};

export function useInnerTransition(): StackNavigationOptions {
  return useContext(TabResetFadeContext) ? innerFadeTransition : slideFadeTransition;
}
