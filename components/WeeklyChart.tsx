import { useState } from "react";
import { workoutColors as c } from "@/components/workout/palette";
import { StyleSheet, Text, View } from "react-native";
import { BarChart } from "react-native-gifted-charts";

interface WeeklyChartProps {
  sessionsPerWeek: Record<string, number>;
  volumePerWeek?: Record<string, number>;
  mode?: "sessions" | "volume";
}

export default function WeeklyChart({ sessionsPerWeek, volumePerWeek, mode = "sessions" }: WeeklyChartProps) {
  const [chartWidth, setChartWidth] = useState(0);
  const dataSource = mode === "volume" && volumePerWeek ? volumePerWeek : sessionsPerWeek;

  const entries = Object.entries(dataSource);
  if (entries.length === 0) {
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          {mode === "volume" ? "Weekly volume" : "Weekly sessions"}
        </Text>
        <Text style={styles.empty}>No weekly data yet.</Text>
      </View>
    );
  }

  // Sort by week key and take last 8
  const sorted = entries
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8);

  const barData = sorted.map(([weekKey, val]) => {
    // Extract week number from "yyyy-Www" format
    const weekNum = weekKey.split("W")[1] || weekKey;
    return {
      value: mode === "volume" ? Math.round(val) : val,
      label: `W${weekNum}`,
      frontColor: c.green,
    };
  });

  const maxValue = Math.max(...barData.map((d) => d.value), 1);
  const sections = Math.min(4, maxValue);
  const plotWidth = chartWidth - 44;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {mode === "volume" ? "Weekly volume (lbs)" : "Weekly sessions"}
      </Text>
      <View style={styles.plot} onLayout={event => setChartWidth(event.nativeEvent.layout.width)}>
        {chartWidth > 56 && (
          <BarChart
            data={barData}
            height={146}
            parentWidth={chartWidth}
            width={plotWidth}
            rulesLength={plotWidth}
            xAxisLength={plotWidth}
            yAxisLabelWidth={36}
            barWidth={Math.min(26, plotWidth / barData.length * 0.62)}
            adjustToWidth
            disableScroll
            roundedTop
            noOfSections={sections}
            maxValue={Math.ceil(maxValue / sections) * sections}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={c.line}
            rulesColor={c.line}
            yAxisTextStyle={{ color: c.muted, fontSize: 10 }}
            xAxisLabelTextStyle={{ color: c.muted, fontSize: 10 }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: c.paper, borderRadius: 21, padding: 16, borderWidth: 1, borderColor: c.line, gap: 12 },
  plot: { overflow: "hidden" },
  title: { color: c.forest, fontSize: 16, fontWeight: "700" },
  empty: { color: c.muted, fontSize: 14 },
});
