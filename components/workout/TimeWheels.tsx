import { memo, useRef, useState } from "react";
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle,
} from "react-native";

import { useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { tickHaptic } from "@/utils/haptics";
import type { TimeParts } from "@/utils/sessionTimer";

// Each number gets a row tall enough to tap. Five rows show: the chosen number in the middle band,
// two above and two below.
const ROW = 44;
const ROWS_SHOWN = 5;
const EDGE = ROW * Math.floor(ROWS_SHOWN / 2);

// The web has no snapToInterval, so there the browser's own scroll snapping lines the numbers up
const webSnap = Platform.OS === "web" ? ({ scrollSnapType: "y mandatory" } as unknown as ViewStyle) : undefined;
const webSnapRow = Platform.OS === "web" ? ({ scrollSnapAlign: "center" } as unknown as ViewStyle) : undefined;

const WHEELS: { part: keyof TimeParts; label: string; unit: string; short: string }[] = [
  { part: "hours", label: "Hours", unit: "hour", short: "hr" },
  { part: "minutes", label: "Minutes", unit: "minute", short: "min" },
  { part: "seconds", label: "Seconds", unit: "second", short: "sec" },
];

// Three scroll wheels for a time, like the iPhone's Timer app: hours, minutes and seconds. A number
// snaps into the middle band, with a light tick as each one passes. Tapping a number above or below
// the band moves it in. Screen readers get one adjustable control per wheel (swipe up or down).
// The wheels are plain scroll views, so they need no extra package and no app rebuild.
export default function TimeWheels({ value, maxHours, onPick }: {
  value: TimeParts;
  maxHours: number;
  onPick: (part: keyof TimeParts, value: number) => void;
}) {
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.wheels}>
      <View pointerEvents="none" style={s.band} />
      {WHEELS.map(({ part, label, unit, short }) => (
        <View key={part} style={s.group}>
          <Wheel part={part} count={part === "hours" ? maxHours + 1 : 60} selected={value[part]}
            label={label} unit={unit} onPick={onPick} />
          <Text accessible={false} importantForAccessibility="no" style={s.unit}>{short}</Text>
        </View>
      ))}
    </View>
  );
}

// One wheel. It keeps the number under the band in its own state while it scrolls, and tells the sheet
// each time that number changes, so Save always uses what the member can see.
const Wheel = memo(function Wheel({ part, count, selected, label, unit, onPick }: {
  part: keyof TimeParts;
  count: number;
  selected: number;
  label: string;
  unit: string;
  onPick: (part: keyof TimeParts, value: number) => void;
}) {
  const s = useThemedStyles(createStyles);
  const scroll = useRef<ScrollView>(null);
  const [shown, setShown] = useState(selected);
  const shownRef = useRef(selected);
  // Where the wheel starts. It's kept from the first draw: a contentOffset that changed while the member
  // scrolls would make the wheel jump back under their finger.
  const [start] = useState(() => ({ x: 0, y: selected * ROW }));
  // Scroll events only count once the wheel has been moved to its starting number
  const placed = useRef(false);
  const clamp = (index: number) => Math.min(count - 1, Math.max(0, index));

  function show(index: number) {
    if (index === shownRef.current) return;
    shownRef.current = index;
    setShown(index);
    tickHaptic();
    onPick(part, index);
  }

  function moveTo(index: number) {
    const next = clamp(index);
    show(next);
    scroll.current?.scrollTo({ y: next * ROW, animated: true });
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (placed.current) show(clamp(Math.round(event.nativeEvent.contentOffset.y / ROW)));
  }

  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ text: `${shown} ${unit}${shown === 1 ? "" : "s"}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => moveTo(shownRef.current + (event.nativeEvent.actionName === "increment" ? 1 : -1))}
      style={s.wheel}>
      <ScrollView showsHorizontalScrollIndicator={false} ref={scroll} testID={`${part}-wheel`} style={webSnap} nestedScrollEnabled
        showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast"
        contentOffset={start} contentContainerStyle={s.content}
        scrollEventThrottle={16} onScroll={onScroll}
        onContentSizeChange={() => {
          if (placed.current) return;
          // Android and the web don't always honour contentOffset, so the wheel moves itself there too
          scroll.current?.scrollTo({ y: start.y, animated: false });
          placed.current = true;
        }}>
        {Array.from({ length: count }, (_, index) => {
          const distance = Math.abs(index - shown);
          return (
            <Pressable key={index} accessible={false} onPress={() => moveTo(index)} style={[s.row, webSnapRow]}>
              <Text style={[s.number, distance === 0 ? s.chosen : distance === 1 ? s.near : s.far]}>
                {String(index).padStart(2, "0")}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const createStyles = (c: AppColors) => StyleSheet.create({
  wheels: { flexDirection: "row", justifyContent: "center", height: ROW * ROWS_SHOWN, marginVertical: 16 },
  // The middle band, behind the wheels, that the chosen numbers sit in
  band: { position: "absolute", top: EDGE, left: 0, right: 0, height: ROW, borderRadius: 12, backgroundColor: c.pale },
  group: { flexDirection: "row", alignItems: "center" },
  wheel: { width: 58, height: ROW * ROWS_SHOWN },
  content: { paddingVertical: EDGE },
  row: { height: ROW, alignItems: "center", justifyContent: "center" },
  number: { fontVariant: ["tabular-nums"] },
  chosen: { color: c.forest, fontSize: 24, fontWeight: "800" },
  near: { color: c.muted, fontSize: 20, fontWeight: "600", opacity: 0.75 },
  far: { color: c.muted, fontSize: 18, fontWeight: "500", opacity: 0.4 },
  unit: { width: 34, color: c.forest, fontSize: 15, fontWeight: "700" },
});
