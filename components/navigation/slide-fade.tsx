import type { StackCardStyleInterpolator, StackNavigationOptions } from "@react-navigation/stack";
import { Animated, Easing } from "react-native";

// A single native-driven card progress controls position AND opacity. The JS
// stack retains a closing card until this animation completes, including Back.
export const slideFadeCardStyleInterpolator: StackCardStyleInterpolator = ({ current, next, layouts, inverted }) => ({
  cardStyle: {
    opacity: next ? 1 : current.progress.interpolate({
      inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp",
    }),
    transform: [{ translateX: Animated.multiply(Animated.add(
      current.progress.interpolate({ inputRange: [0, 1], outputRange: [layouts.screen.width, 0], extrapolate: "clamp" }),
      next ? next.progress.interpolate({ inputRange: [0, 1], outputRange: [0, -layouts.screen.width * 0.12], extrapolate: "clamp" }) : 0,
    ), inverted) }],
  },
});

const timing = { animation: "timing" as const, config: { duration: 450, easing: Easing.inOut(Easing.cubic) } };
export const slideFadeTransition: StackNavigationOptions = {
  cardStyle: { backgroundColor: "transparent" },
  gestureEnabled: true,
  gestureDirection: "horizontal",
  cardStyleInterpolator: slideFadeCardStyleInterpolator,
  transitionSpec: { open: timing, close: timing },
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
};
