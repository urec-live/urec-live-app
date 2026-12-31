import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Fragment, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from "react-native-reanimated";

import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import SessionTimeSheet from "@/components/workout/SessionTimeSheet";
import { holdHaptic } from "@/utils/haptics";
import { formatSessionTime, spokenSessionTime, timerElapsed, type SessionTimer } from "@/utils/sessionTimer";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// The session timer on Today's workout: the time in a rounded box ("01:05", the colon blinking
// while it runs), and beside it the one or two controls that fit the moment:
// - Play while the workout isn't live. It does what Start does (greyed out when Start is), and on a
//   finished day what Resume does: the workout goes live again and the timer goes on from its time.
// - Pause while the timer runs.
// - Continue (fading in and out, so a paused timer is easy to spot) and Restart while it's paused.
//   At 00:00 (after Restart, or with the time set to 0) Continue stays still: nothing has been counted yet.
// Pause, Continue and Restart only change the timer, never the workout or its sets.
// While the workout is live, pressing and holding the time opens wheels to set it (SessionTimeSheet),
// running or paused. That changes only the timer too.
export default function SessionTimerBox({ timer, live, canPlay, resumes, disabled, onPlay, onPause, onContinue, onRestart, onSetTime }: {
  timer: SessionTimer;
  live: boolean;
  canPlay: boolean;
  /** The workout is finished, so Play resumes it rather than starting one */
  resumes?: boolean;
  disabled?: boolean;
  onPlay: () => void;
  onPause: () => void;
  onContinue: () => void;
  onRestart: () => void;
  onSetTime: (ms: number) => void;
}) {
  const s = useThemedStyles(createStyles);
  const running = live && timer.runningSince != null;
  const [clock, setClock] = useState(() => ({ now: Date.now(), colonShown: true }));
  useEffect(() => {
    if (!running) return;
    setClock({ now: Date.now(), colonShown: true });
    // Twice a second: the colon blinks on every tick and the time moves on every other one.
    // Only this box redraws, not the whole workout.
    const interval = setInterval(() => setClock((previous) => ({ now: Date.now(), colonShown: !previous.colonShown })), 500);
    return () => clearInterval(interval);
  }, [running]);

  // The time the wheels opened at, while they're open. They close by themselves if the workout stops
  // being live meanwhile (it finished after 12 hours, say, or on another phone).
  const [editingFrom, setEditingFrom] = useState<number | null>(null);
  const settable = live && !disabled;
  useEffect(() => {
    if (!live) setEditingFrom(null);
  }, [live]);
  function openWheels() {
    if (!settable) return;
    holdHaptic();
    setEditingFrom(timerElapsed(timer, Date.now()));
  }

  const elapsed = timerElapsed(timer, clock.now);
  const paused = live && !running;
  // The box reads 00:00: under one second
  const atZero = elapsed < 1000;
  return (
    <View style={s.row}>
      <Pressable accessibilityRole="timer"
        accessibilityLabel={`Session time, ${spokenSessionTime(elapsed)}${paused ? ", paused" : ""}`}
        accessibilityHint={settable ? "Press and hold to change the time" : undefined}
        accessibilityActions={settable ? [{ name: "longpress", label: "Change the time" }] : undefined}
        onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === "longpress") openWheels(); }}
        onLongPress={settable ? openWheels : undefined} delayLongPress={400}
        style={({ pressed }) => [s.box, pressed && settable && s.boxHeld]}>
        <Text style={s.time}>
          {formatSessionTime(elapsed).split(":").map((part, index) => (
            <Fragment key={index}>
              {/* A hidden colon keeps its width, so the digits don't jump */}
              {index > 0 && <Text style={running && !clock.colonShown && s.hidden}>:</Text>}
              {part}
            </Fragment>
          ))}
        </Text>
      </Pressable>
      {editingFrom != null && (
        <SessionTimeSheet startMs={editingFrom} onClose={() => setEditingFrom(null)}
          onSave={(ms) => {
            setEditingFrom(null);
            onSetTime(ms);
          }} />
      )}
      {!live ? (
        <TimerButton icon="play" label="Play"
          hint={resumes ? "Resumes the workout, and its timer goes on" : "Starts the workout and its timer"}
          disabled={disabled || !canPlay} onPress={onPlay} />
      ) : running ? (
        <TimerButton icon="pause" label="Pause timer" disabled={disabled} onPress={onPause} />
      ) : (
        <>
          <Fading still={atZero}>
            <TimerButton icon="play" label="Continue timer" disabled={disabled} onPress={onContinue} />
          </Fading>
          {/* One arrow, unlike Reset's two (by the title), so the two aren't mixed up. "replay", not
              "restart": that icon's circle has two small breaks, which look cut off at this size. */}
          <TimerButton icon="replay" label="Restart timer" hint="Sets the timer back to 00:00. Your workout and sets stay."
            disabled={disabled} onPress={onRestart} />
        </>
      )}
    </View>
  );
}

function TimerButton({ icon, label, hint, disabled, onPress }: {
  icon: IconName; label: string; hint?: string; disabled?: boolean; onPress: () => void;
}) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, (pressed || disabled) && s.dim]}>
      <MaterialCommunityIcons name={icon} size={24} color={c.green} />
    </Pressable>
  );
}

// A slow fade between full and 35% opacity, over and over, while the timer is paused, unless `still`
// (the time is 00:00). Members who turned on Reduce Motion (iOS) or Remove animations (Android) get a
// still button too.
function Fading({ still, children }: { still?: boolean; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const fades = !still && !reduceMotion;
  useEffect(() => {
    if (!fades) return;
    opacity.value = withRepeat(withTiming(0.35, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true);
    // Stopping (also when the time goes back to 00:00) puts the button back at full strength
    return () => {
      cancelAnimation(opacity);
      opacity.value = 1;
    };
  }, [opacity, fades]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View testID={fades ? "continue-fading" : undefined} style={style}>{children}</Animated.View>;
}

const createStyles = (c: AppColors) => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  box: {
    minHeight: 44, minWidth: 84, paddingHorizontal: 12, alignItems: "center", justifyContent: "center",
    borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper,
  },
  // While a finger presses and holds the time, before the wheels open
  boxHeld: { backgroundColor: c.pale },
  time: { color: c.forest, fontSize: 20, fontWeight: "800", fontVariant: ["tabular-nums"] },
  hidden: { color: "transparent" },
  // 40 wide so the timer, two buttons, Edit and Matt fit on one line on most phones; 44 tall to tap easily
  button: { width: 40, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.pale },
  dim: { opacity: 0.45 },
});
