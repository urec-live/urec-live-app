import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useMemo, useState } from "react";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import StatsCard from "@/components/StatsCard";
import WeeklyChart from "@/components/WeeklyChart";
import PRList from "@/components/PRList";
import { ProgressButton, ProgressSegments } from "@/components/profile/ProgressControls";


import { localSessionResponses, useGuestData } from "@/services/guestWorkouts";
import type { SessionResponse } from "@/services/sessionAPI";

function localProgress(sessions: SessionResponse[]) {
  if (!sessions.length) return undefined;
  const sessionsPerWeek: Record<string, number> = {};
  const volumePerWeek: Record<string, number> = {};
  const muscleGroupBreakdown: Record<string, number> = {};
  const records: Record<string, number> = {};
  let totalDurationSeconds = 0;
  let totalVolumeLbs = 0;
  for (const session of sessions) {
    const started = new Date(session.startedAt);
    const thursday = new Date(Date.UTC(started.getFullYear(), started.getMonth(), started.getDate()));
    thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
    const year = thursday.getUTCFullYear();
    const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
    const key = `${year}-W${String(week).padStart(2, "0")}`;
    const volume = (session.setDetails ?? []).reduce((sum, set) => sum + (set.reps ?? 0) * (set.weightLbs ?? 0), 0);
    const max = Math.max(0, ...(session.setDetails ?? []).map(set => set.weightLbs ?? 0));
    if (session.exerciseName && max > (records[session.exerciseName] ?? 0)) records[session.exerciseName] = max;
    sessionsPerWeek[key] = (sessionsPerWeek[key] ?? 0) + 1;
    volumePerWeek[key] = (volumePerWeek[key] ?? 0) + volume;
    const muscle = session.muscleGroup;
    muscleGroupBreakdown[muscle] = (muscleGroupBreakdown[muscle] ?? 0) + 1;
    totalVolumeLbs += volume;
    totalDurationSeconds += session.durationSeconds;
  }
  return {
    stats: { totalSessions: sessions.length, totalDurationSeconds, totalVolumeLbs, sessionsPerWeek, volumePerWeek, muscleGroupBreakdown },
    prs: Object.entries(records).map(([exerciseName, maxWeightLbs]) => ({ exerciseName, maxWeightLbs }))
      .sort((a, b) => b.maxWeightLbs - a.maxWeightLbs),
  };
}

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
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { user } = useAuth();
  const member = useMemberProfile(user?.username);
  const guest = useGuestData(!user);
  const onDevice = useMemo(() => user ? undefined : localProgress(localSessionResponses(guest.sessions, null)),
    [guest.sessions, user]);
  const profile = user ? member.data : onDevice;
  const loading = user ? member.loading : !guest.ready && !guest.error;
  const error = user ? member.error : guest.error;
  const refresh = member.refresh;
  const [chartMode, setChartMode] = useState<"sessions" | "volume">("sessions");
  if (!profile?.stats) {
    return (
      <View style={styles.card}>
        {loading ? <ActivityIndicator accessibilityLabel="Loading training progress" color={themeColors.green} />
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

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  weekly: { gap: 10 },
  card: { backgroundColor: themeColors.paper, borderRadius: 21, borderWidth: 1, borderColor: themeColors.line, padding: 16, gap: 12 },
  title: { color: themeColors.forest, fontSize: 16, fontWeight: "700" },
  message: { color: themeColors.muted, fontSize: 14 },
  breakdownRow: { gap: 6 },
  breakdownLabel: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  groupName: { flexShrink: 1, color: themeColors.forest, fontSize: 14, fontWeight: "600" },
  count: { color: themeColors.green, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  track: { height: 7, borderRadius: 4, backgroundColor: themeColors.pale, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: themeColors.primary },
}));
