import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useLocalSearchParams } from "expo-router";
import { Fragment, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as ChartLabel } from "react-native-svg";
import StatsCard from "@/components/StatsCard";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { ProgressButton } from "@/components/profile/ProgressControls";

import { sessionAPI, type WeightProgression } from "@/services/sessionAPI";
import { calendarDate } from "@/utils/historyCalendar";

function formatDate(value: string, includeYear = false) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? calendarDate(value) : new Date(value);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(includeYear && { year: "numeric" }),
  });
}

export default function ExerciseProgressionScreen() {
  const { exercise = "" } = useLocalSearchParams<{ exercise: string }>();
  return (
    <ProfilePage title={exercise || "Personal record"} subtitle="Weight progression" back>
      <ExerciseProgression key={exercise} exerciseName={exercise} />
    </ProfilePage>
  );
}

function ExerciseProgression({ exerciseName }: { exerciseName: string }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [data, setData] = useState<WeightProgression[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!exerciseName) return;
    let active = true;
    sessionAPI.getExerciseProgression(exerciseName).then(
      progression => { if (active) setData(progression); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [exerciseName, attempt]);

  const latest = data?.at(-1);
  if (!latest || !data) {
    return (
      <View style={styles.card}>
        {failed ? (
          <>
            <Text accessibilityRole="alert" style={styles.detail}>Couldn’t load exercise progress.</Text>
            <ProgressButton label="Try again" onPress={() => { setFailed(false); setAttempt(value => value + 1); }} />
          </>
        ) : data || !exerciseName ? (
          <>
            <Text accessibilityRole="header" style={styles.title}>No weight data recorded yet</Text>
            <Text style={styles.detail}>Log a workout with weights to track your progress for this exercise.</Text>
          </>
        ) : <ActivityIndicator accessibilityLabel="Loading exercise progress" color={themeColors.green} />}
      </View>
    );
  }

  const maxWeight = data.reduce((max, entry) => Math.max(max, entry.maxWeightLbs), 0);
  const improvement = latest.maxWeightLbs - data[0].maxWeightLbs;
  const delta = improvement.toLocaleString("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

  return (
    <>
      <View style={styles.metrics}>
        <StatsCard icon="dumbbell" label="Latest max" value={latest.maxWeightLbs} subtitle="lbs" />
        <StatsCard icon="trophy-outline" label="All-time max" value={maxWeight} subtitle="lbs" />
        <StatsCard icon="chart-line" label="Progress" value={delta} subtitle="lbs" />
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Weight over time</Text>
        <ProgressionChart data={data} maxWeight={maxWeight} />
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Session history</Text>
        <View>
          {[...data].reverse().map((entry, index) => (
            <View key={entry.date} style={[styles.historyRow, index > 0 && styles.rowDivider]}>
              <Text style={styles.historyDate}>{formatDate(entry.date, true)}</Text>
              <Text style={styles.historyWeight}>{entry.maxWeightLbs} lbs</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

function ProgressionChart({ data, maxWeight }: { data: WeightProgression[]; maxWeight: number }) {
  const themeColors = useAppColors();

  const [width, setWidth] = useState(0);
  const height = 180;
  const left = 39;
  const right = width - 8;
  const top = 12;
  const bottom = 150;
  const first = data[0];
  const last = data[data.length - 1];
  const single = data.length === 1;
  const step = Math.max(1, Math.ceil(maxWeight / 4));
  const weight = first.maxWeightLbs;
  const ticks = single
    ? [weight + 1, weight, ...(weight > 0 ? [Math.max(0, weight - 1)] : [])]
    : [4 * step, 3 * step, 2 * step, step, 0];
  const high = ticks[0];
  const low = ticks[ticks.length - 1];
  const y = (weight: number) => bottom - (weight - low) / (high - low) * (bottom - top);
  const points = data.map((entry, index) => ({
    x: single ? (left + right) / 2 : left + (right - left) * index / (data.length - 1),
    y: y(entry.maxWeightLbs),
  }));

  return (
    <View testID="exercise-progression-plot" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {right > left && (
        <Svg width={width} height={height} accessibilityLabel="Exercise weight over time in pounds">
          {ticks.map(weight => (
            <Fragment key={weight}>
              <Line x1={left} x2={right} y1={y(weight)} y2={y(weight)} stroke={themeColors.line} strokeDasharray="3 4" />
              <ChartLabel x={left - 6} y={y(weight) + 3} textAnchor="end" fill={themeColors.muted} fontSize={10}>
                {weight.toLocaleString("en-US", { maximumFractionDigits: 2 })}
              </ChartLabel>
            </Fragment>
          ))}
          {!single && <Polyline points={points.map(point => `${point.x},${point.y}`).join(" ")}
            stroke={themeColors.green} strokeWidth={2} fill="none" />}
          {points.map((point, index) => (
            <Circle key={data[index].date} cx={point.x} cy={point.y} r={data.length > 30 ? 2 : 4} fill={themeColors.green} />
          ))}
          <ChartLabel x={points[0].x} y={171} textAnchor={single ? "middle" : "start"} fill={themeColors.muted} fontSize={10}>
            {formatDate(first.date)}
          </ChartLabel>
          {!single && <ChartLabel x={right} y={171} textAnchor="end" fill={themeColors.muted} fontSize={10}>
            {formatDate(last.date)}
          </ChartLabel>}
        </Svg>
      )}
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line, borderRadius: 21, padding: 16, gap: 12 },
  title: { color: themeColors.forest, fontSize: 16, fontWeight: "700" },
  detail: { color: themeColors.muted, fontSize: 14, lineHeight: 20 },
  historyRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8,
    minHeight: 45, paddingVertical: 10 },
  rowDivider: { borderTopWidth: 1, borderColor: themeColors.line },
  historyDate: { color: themeColors.forest, fontSize: 14, fontWeight: "600" },
  historyWeight: { color: themeColors.green, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
}));
