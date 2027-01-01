import type { StackCardStyleInterpolator, StackNavigationOptions } from "@react-navigation/stack";
import { Animated, Easing, Platform } from "react-native";

// A single native-driven card progress controls position AND opacity. The JS
// stack retains a closing card until this animation completes, including Back.
export const slideFadeCardStyleInterpolator: StackCardStyleInterpolator = ({ current, next, layouts, inverted }) => {
  // Fade carries the transition; at most 24 points of travel only hints at direction.
  const travel = Math.min(layouts.screen.width * 0.06, 24);
  return {
    cardStyle: {
      opacity: next ? 1 : current.progress.interpolate({
        inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp",
      }),
      transform: [{ translateX: Animated.multiply(Animated.add(
        current.progress.interpolate({ inputRange: [0, 1], outputRange: [travel, 0], extrapolate: "clamp" }),
        next ? next.progress.interpolate({ inputRange: [0, 1], outputRange: [0, -travel * 0.25], extrapolate: "clamp" }) : 0,
      ), inverted) }],
    },
  };
};

const timing = { animation: "timing" as const, config: { duration: 450, easing: Easing.inOut(Easing.cubic) } };
export const slideFadeTransition: StackNavigationOptions = {
  cardStyle: { backgroundColor: "transparent" },
  // Not on Android, which has its own back swipe. There, gesture-handler stretches the stack's
  // edge area over anything wider than the page, so carousels couldn't be swiped at all.
  gestureEnabled: Platform.OS === "ios",
  gestureDirection: "horizontal",
  cardStyleInterpolator: slideFadeCardStyleInterpolator,
  transitionSpec: { open: timing, close: timing },
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
};
