import { CardStyleInterpolators, type StackNavigationOptions } from "@react-navigation/stack";
import { useContext } from "react";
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
  cardStyleInterpolator: CardStyleInterpolators.forVerticalIOS,
  cardStyle: { backgroundColor: "transparent" },
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
  transitionSpec: { open: fadeTiming, close: fadeTiming },
};

export function useInnerTransition(): StackNavigationOptions {
  return useContext(TabResetFadeContext) ? innerFadeTransition : slideFadeTransition;
}
