import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React, { useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';


interface Props {
  workoutDates: string[]; // ISO date strings e.g. "2026-04-28"
}

const WEEK_COUNT = 52;
const DAY_SIZE = 11;
const DAY_GAP = 2;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function activityColors(themeColors: AppColors): string[] {
  const channels = [1, 3, 5].map(index => parseInt(themeColors.seed.slice(index, index + 2), 16) / 255);
  const [r, g, b] = channels;
  const high = Math.max(...channels), low = Math.min(...channels), delta = high - low;
  const rawHue = delta === 0 ? 0 : high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = (rawHue + 6) % 6;
  const saturation = high === 0 ? 0 : delta / high;
  // Increase brightness in HSV to retain the accent's hue and rich color, rather than mixing in white.
  // Neutral custom themes stay neutral; chromatic themes grow distinctly more saturated.
  const activeSaturation = saturation > 0.08 ? Math.max(saturation, 0.8) : saturation;
  const activeValue = Math.max(high, 0.78);
  const shade = (intensity: number, brightness: number) => {
    const value = activeValue * brightness;
    const chroma = value * activeSaturation * intensity;
    const x = chroma * (1 - Math.abs(hue % 2 - 1));
    const lift = value - chroma;
    const sectors = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]];
    return '#' + sectors[Math.floor(hue)].map(channel => Math.round((channel + lift) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  };
  return ['#555B55', shade(0.4, 0.65), shade(0.72, 0.82), shade(1, 1)];
}

function getMonday(d: Date): Date {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function StreakCalendar({ workoutDates }: Props) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);
  const colors = useMemo(() => activityColors(themeColors), [themeColors]);

  const calendarScroll = useRef<ScrollView>(null);
  const dateCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of workoutDates) {
      map[d] = (map[d] ?? 0) + 1;
    }
    return map;
  }, [workoutDates]);

  // Build 52 weeks × 7 days grid ending on the current week
  const weeks = useMemo(() => {
    const today = new Date();
    const currentMonday = getMonday(today);
    const startMonday = new Date(currentMonday);
    startMonday.setDate(currentMonday.getDate() - (WEEK_COUNT - 1) * 7);

    const result: string[][] = [];
    const cursor = new Date(startMonday);
    for (let w = 0; w < WEEK_COUNT; w++) {
      const week: string[] = [];
      for (let d = 0; d < 7; d++) {
        week.push(toDateKey(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
      result.push(week);
    }
    return result;
  }, []);

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Workout Calendar</Text>
      <View style={styles.grid}>
        <View style={styles.dayLabels}>
          {DAYS.map((label, i) => <Text key={i} style={styles.dayLabel}>{label}</Text>)}
        </View>
        <ScrollView ref={calendarScroll} horizontal showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => calendarScroll.current?.scrollToEnd({ animated: false })}>
          {/* Week columns */}
          <View style={styles.weeksRow}>
            {weeks.map((week, wi) => (
              <View key={wi} style={styles.weekCol}>
                {week.map((dateKey, di) => (
                  <View
                    key={di}
                    style={[
                      styles.cell,
                      { backgroundColor: colors[Math.min(dateCountMap[dateKey] ?? 0, 3)] },
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendLabel}>Less</Text>
        {[0, 1, 2, 3].map(n => (
          <View key={n} style={[styles.legendCell, { backgroundColor: colors[n] }]} />
        ))}
        <Text style={styles.legendLabel}>More</Text>
      </View>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: themeColors.muted,
    paddingTop: 14,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: themeColors.forest,
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
  },
  dayLabels: {
    marginRight: 4,
    justifyContent: 'space-between',
    paddingVertical: 1,
  },
  dayLabel: {
    fontSize: 8,
    color: themeColors.muted,
    height: DAY_SIZE + DAY_GAP,
    lineHeight: DAY_SIZE,
  },
  weeksRow: {
    flexDirection: 'row',
    gap: DAY_GAP,
  },
  weekCol: {
    gap: DAY_GAP,
  },
  cell: {
    width: DAY_SIZE,
    height: DAY_SIZE,
    borderRadius: 2,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    alignSelf: 'flex-end',
  },
  legendCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendLabel: {
    fontSize: 10,
    color: themeColors.muted,
  },
}));
