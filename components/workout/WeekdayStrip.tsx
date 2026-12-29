import { Pressable, StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "@/contexts/DisplayContext";
import { mixColor } from "@/constants/displayTheme";
import type { AppColors } from "@/constants/displayTheme";
import { DAY_NAMES, monthDay, weekDates } from "@/utils/weekdays";

// The selected day gets a theme-tinted fill; today gets an accent outline.
// When today is selected, it gets both.

// Monday to Sunday of the current week across the top of the workout page. Tapping a day shows that
// day's workout. Nothing is lost by switching: a started workout is saved as it's changed.
// The day whose workout is live gets a green dot between its letter and its date.
export default function WeekdayStrip({ selected, today, live, onSelect, disabled }: {
  selected: number;
  today: number;
  // The day (1 = Monday) whose workout is live, when that day is in this week
  live?: number;
  onSelect: (dayOfWeek: number) => void;
  disabled?: boolean;
}) {
  const s = useThemedStyles(createStyles);
  const dates = weekDates(new Date());
  return (
    <View accessibilityRole="tablist" style={s.strip}>
      {dates.map((date, index) => {
        const dayOfWeek = index + 1;
        const isSelected = dayOfWeek === selected;
        const isToday = dayOfWeek === today;
        const isLive = dayOfWeek === live;
        return (
          <Pressable key={dayOfWeek} accessibilityRole="tab"
            accessibilityLabel={`${DAY_NAMES[index]}, ${monthDay(date)}${isToday ? ", today" : ""}${isLive ? ", live workout" : ""}`}
            accessibilityState={{ selected: isSelected, disabled }} disabled={disabled}
            onPress={() => { if (!isSelected) onSelect(dayOfWeek); }}
            style={({ pressed }) => [s.day, isSelected && s.selected, isToday && s.today, pressed && s.pressed]}>
            <Text style={[s.letter, isToday && s.todayText]}>{DAY_NAMES[index][0]}</Text>
            {/* Every day keeps the dot's space (see-through unless live), so letters and dates line up */}
            <View testID={isLive ? "live-dot" : undefined} style={[s.dot, isLive && s.liveDot]} />
            <Text style={[s.date, isToday && s.todayText]}>{date.getDate()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  strip: { flexDirection: "row", gap: 6, paddingHorizontal: 20, paddingTop: 12 },
  // Every tile has a 2 pt border (transparent unless it's today), so the outline never shifts the layout
  day: {
    flex: 1, minHeight: 58, borderRadius: 14, borderWidth: 2, borderColor: "transparent",
    backgroundColor: c.paper, alignItems: "center", justifyContent: "center", gap: 2,
  },
  selected: { backgroundColor: mixColor(c.paper, c.green, 0.16) },
  today: { borderColor: c.green },
  letter: { color: c.muted, fontSize: 13, fontWeight: "600" },
  date: { color: c.forest, fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] },
  todayText: { color: c.green, fontWeight: "800" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  liveDot: { backgroundColor: c.green },
  pressed: { opacity: 0.7 },
});
