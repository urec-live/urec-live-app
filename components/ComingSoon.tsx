import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";

/**
 * Two turning gears over "Coming soon", in the middle of the space it's given. For any page or section
 * that isn't built yet: put <ComingSoon /> where its content will go. The gears are the ready-made cog
 * icon turned by code, not a GIF: sharp at any size, and still when the phone has Reduce Motion on.
 */
export default function ComingSoon() {
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.middle}>
      <View style={s.gears} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Gear size={54} turnMs={4000} degrees={360} style={s.big} />
        <Gear size={38} turnMs={2900} degrees={-360} style={s.small} />
      </View>
      <Text style={s.title}>Coming soon</Text>
    </View>
  );
}

function Gear({ size, turnMs, degrees, style }: { size: number; turnMs: number; degrees: 360 | -360; style: ViewStyle }) {
  const c = useAppColors();
  const reduceMotion = useReducedMotion();
  const angle = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    // One steady turn, over and over: 360° looks the same as 0°, so starting again doesn't show
    angle.value = withRepeat(withTiming(degrees, { duration: turnMs, easing: Easing.linear }), -1);
    return () => cancelAnimation(angle);
  }, [angle, degrees, turnMs, reduceMotion]);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  return (
    <Animated.View style={[style, { width: size, height: size }, turning]}>
      <MaterialCommunityIcons name="cog" size={size} color={c.green} />
    </Animated.View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 20 },
  gears: { width: 87, height: 75 },
  big: { position: "absolute", left: 0, top: 0 },
  small: { position: "absolute", right: 0, bottom: 0 },
  title: { fontSize: 20, fontWeight: "800", color: c.forest },
});
