import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import { type AppColors } from '@/constants/displayTheme';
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
  // Use resolved theme roles so Original light mode, gym colors and custom
  // accents share the same ramp as the rest of the interface.
  return [
    themeColors.activityEmpty,
    ...themeColors.activityRamp,
  ];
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
        <ScrollView showsVerticalScrollIndicator={false} ref={calendarScroll} horizontal showsHorizontalScrollIndicator={false}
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
    borderTopColor: themeColors.line,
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
