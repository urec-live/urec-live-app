import { useState } from "react";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import StatsCard from "@/components/StatsCard";
import WeeklyChart from "@/components/WeeklyChart";
import PRList from "@/components/PRList";
import { ProgressButton, ProgressSegments } from "@/components/profile/ProgressControls";
import { workoutColors as c } from "@/components/workout/palette";

const chartModes = [
  { label: "Sessions", value: "sessions" },
  { label: "Volume", value: "volume" },
] as const;

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function formatVolume(lbs: number): string {
  if (lbs >= 1000000) return `${(lbs / 1000000).toFixed(1)}M`;
  if (lbs >= 1000) return `${(lbs / 1000).toFixed(1)}K`;
  return String(Math.round(lbs));
}

export default function TrainingProgress() {
  const { user } = useAuth();
  const { data: profile, loading, error, refresh } = useMemberProfile(user?.username);
  const [chartMode, setChartMode] = useState<"sessions" | "volume">("sessions");
  if (!profile?.stats) {
    return (
      <View style={styles.card}>
        {loading ? <ActivityIndicator accessibilityLabel="Loading training progress" color={c.green} />
          : error ? (
            <>
              <Text accessibilityRole="alert" style={styles.message}>Couldn’t load training progress.</Text>
              <ProgressButton label="Try again" onPress={refresh} />
            </>
          ) : <Text style={styles.message}>No training sessions recorded yet.</Text>}
      </View>
    );
  }
  const { stats, prs } = profile;
  const groups = Object.entries(stats.muscleGroupBreakdown ?? {});
  const maxCount = Math.max(1, ...groups.map(([, count]) => count));

  return (
    <>
      <View style={styles.statsRow}>
        <StatsCard
          icon="dumbbell"
          label="Workouts"
          value={stats.totalSessions}
        />
        <StatsCard
          icon="clock-outline"
          label="Total time"
          value={formatDuration(stats.totalDurationSeconds)}
        />
        <StatsCard
          icon="weight"
          label="Volume"
          value={formatVolume(stats.totalVolumeLbs)}
          subtitle="lbs"
        />
      </View>

      <View style={styles.weekly}>
        <ProgressSegments options={chartModes} value={chartMode} onChange={setChartMode} />
        <WeeklyChart sessionsPerWeek={stats.sessionsPerWeek} volumePerWeek={stats.volumePerWeek} mode={chartMode} />
      </View>

      {groups.length > 0 && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>Muscle groups</Text>
          {groups.map(([group, count]) => (
            <View key={group} style={styles.breakdownRow}>
              <View style={styles.breakdownLabel}>
                <Text style={styles.groupName}>{group}</Text>
                <Text style={styles.count}>{count}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(count / maxCount) * 100}%` }]} />
              </View>
            </View>
          ))}
        </View>
      )}

      <PRList records={prs} limit={5} />
    </>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  weekly: { gap: 10 },
  card: { backgroundColor: c.paper, borderRadius: 21, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12 },
  title: { color: c.forest, fontSize: 16, fontWeight: "700" },
  message: { color: c.muted, fontSize: 14 },
  breakdownRow: { gap: 6 },
  breakdownLabel: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  groupName: { flexShrink: 1, color: c.forest, fontSize: 14, fontWeight: "600" },
  count: { color: c.green, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  track: { height: 7, borderRadius: 4, backgroundColor: c.pale, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: c.green },
});
