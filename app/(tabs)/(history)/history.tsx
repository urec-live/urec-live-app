import { MainScreenTitle } from "@/components/MainScreenTitle";
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { localSessionResponses, mergeLocalSessions, useGuestData } from "@/services/guestWorkouts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchHistory, STALE_MS } from "@/services/cachedResources";
import type { SessionResponse } from "@/services/sessionAPI";
import { DailyWorkout, useWorkout } from "@/contexts/WorkoutContext";
import { useBodyMeasurements } from "@/hooks/useBodyMeasurements";

import WorkoutHistoryCalendar from "@/components/WorkoutHistoryCalendar";
import { briefDuration, calendarDate, dateKey, summarizeWeek, weekHistory, weekLabel, weekStart } from "@/utils/historyCalendar";

function groupSessionsByDate(sessions: SessionResponse[]): DailyWorkout[] {
  const map = new Map<string, DailyWorkout>();

  for (const s of sessions) {
    const date = dateKey(new Date(s.startedAt));
    const exerciseName = s.exerciseName ?? s.machineCode ?? "Unknown";
    const muscleGroup = s.muscleGroup ?? "General";

    if (!map.has(date)) {
      map.set(date, { date, sessions: [], muscleGroups: [] });
    }
    const day = map.get(date)!;
    day.sessions.push({
      exerciseName,
      machineCode: s.machineCode ?? "",
      muscleGroup,
      startTime: new Date(s.startedAt).getTime(),
      endTime: s.endedAt ? new Date(s.endedAt).getTime() : undefined,
      notes: s.notes ?? undefined,
      setDetails: s.setDetails?.map((d) => ({ reps: d.reps ?? undefined, weightLbs: d.weightLbs ?? undefined, durationSeconds: d.durationSeconds ?? undefined, distanceMeters: d.distanceMeters ?? undefined })),
    });
    if (!day.muscleGroups.includes(muscleGroup)) {
      day.muscleGroups.push(muscleGroup);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export default function HistoryScreen() {
  const { dark } = useDisplay();
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);


  const { workoutHistory: localHistory, flushPendingSessions } = useWorkout();
  const { user } = useAuth();
  const guest = useGuestData();
  const { data: measurements } = useBodyMeasurements(user?.username);
  const calorieWeight = measurements?.weightKg ?? 70;
  const { data, loading: remoteLoading, error, refreshing, refresh, revalidate } = useCachedResource(
    user ? cacheKeys.user(user.username, "history") : null,
    async () => {
      // Sessions saved while offline go up first, so they're in the list
      await flushPendingSessions();
      return fetchHistory();
    },
    { staleTime: STALE_MS.user },
  );
  // Tabs stay mounted, so refresh on focus: a finished workout marks the saved copy stale
  useFocusEffect(
    useCallback(() => {
      revalidate();
    }, [revalidate])
  );

  const apiError = error != null;
  const loading = user ? remoteLoading && !guest.sessions.some(row => row.owner === user.username) : !guest.ready && !guest.error;
  const history = useMemo(
    // Offline with nothing saved: fall back to this session's workouts in memory
    () => {
      const local = localSessionResponses(guest.sessions, user?.username ?? null);
      return data || local.length ? groupSessionsByDate(mergeLocalSessions(data ?? [], local)) : apiError ? localHistory : [];
    },
    [data, apiError, localHistory, guest.sessions, user?.username]
  );

  useFocusEffect(useCallback(() => {
    if (Platform.OS === "web") return;
    const entry = StatusBar.pushStackEntry({ barStyle: dark ? "light-content" : "dark-content" });
    return () => StatusBar.popStackEntry(entry);
  }, [dark]));

  const list = useRef<ScrollView>(null);
  const [calendarHeight, setCalendarHeight] = useState(0);
  const [selection, setSelection] = useState<{ month: string; week: string } | null>(null);
  // Start at the latest logged workout; an empty account opens the current month.
  const latestDate = history.reduce((latest, day) => day.date > latest ? day.date : latest, "") || dateKey(new Date());
  const selectedWeek = selection?.week ?? weekStart(latestDate);
  const visibleMonth = selection?.month ?? `${latestDate.slice(0, 7)}-01`;
  const selectedDays = useMemo(() => weekHistory(history, selectedWeek), [history, selectedWeek]);
  const weekly = useMemo(() => summarizeWeek(selectedDays, calorieWeight), [selectedDays, calorieWeight]);

  const scrollToSummary = () => {
    list.current?.scrollTo({ y: calendarHeight, animated: true });
  };

  const formatDate = (dateString: string) => {
    const date = calendarDate(dateString);
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatDuration = (startTime: number, endTime?: number) => {
    if (endTime == null) return "In Progress";
    const seconds = Math.floor((endTime - startTime) / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <View style={styles.container}>
      <MainScreenTitle style={{ marginBottom: 20 }}>History</MainScreenTitle>
      {apiError && (
        <Pressable accessibilityRole="button" accessibilityHint="Retry loading history" onPress={refresh} style={styles.offlineBanner}>
          <MaterialCommunityIcons name="wifi-off" size={14} color={themeColors.info} />
          <Text style={styles.offlineBannerText}>Showing local data — offline</Text>
        </Pressable>
      )}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={themeColors.green} />
          <Text style={styles.loadingText}>Loading history...</Text>
        </View>
      ) : (
        <ScrollView showsHorizontalScrollIndicator={false}
          ref={list}
          onLayout={({ nativeEvent }) => setCalendarHeight(nativeEvent.layout.height)}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={themeColors.green} colors={[themeColors.green]} />
          }
        >
          <View style={[styles.calendarPage, calendarHeight ? { height: calendarHeight } : undefined]}>
            <WorkoutHistoryCalendar
              history={history}
              month={visibleMonth}
              selectedWeek={selectedWeek}
              onSelectWeek={week => {
                setSelection({ month: visibleMonth, week });
                scrollToSummary();
              }}
              onChangeMonth={month => setSelection({ month, week: weekStart(month) })}
              onToday={() => {
                const today = dateKey(new Date());
                setSelection({ month: `${today.slice(0, 7)}-01`, week: weekStart(today) });
              }}
            />
          </View>
          <View style={[styles.summary, { minHeight: calendarHeight }]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Weekly summary</Text>
            <View style={styles.weekOverview}>
              <Text style={styles.weekRange}>{weekLabel(selectedWeek)}</Text>
              <View style={styles.weekStats}>
                {[
                  { label: "Workout days", value: weekly.days },
                  { label: "Exercises", value: weekly.exercises },
                  { label: "Sets", value: weekly.sets },
                ].map(({ label, value }) => (
                  <View key={label} style={styles.stat}>
                    <Text style={styles.statValue}>{value}</Text>
                    <Text style={styles.statLabel}>{label}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.weekDuration}>
                <MaterialCommunityIcons name="timer-outline" size={18} color={themeColors.green} />
                <Text style={styles.durationTotal}>{briefDuration(weekly.seconds)} logged duration</Text>
              </View>
            </View>

            {weekly.days > 0 && (
              <View style={styles.insights}>
                <View style={styles.insightRow}>
                  <View style={styles.iconTile}>
                    <MaterialCommunityIcons name="dumbbell" size={20} color={themeColors.green} />
                  </View>
                  <View style={styles.insightCopy}>
                    <Text style={styles.insightTitle}>{weekly.muscleGroups.length} muscle {weekly.muscleGroups.length === 1 ? "group" : "groups"} worked</Text>
                    {weekly.muscleGroups.length > 0 && (
                      <Text style={styles.insightDetail}>{weekly.muscleGroups.join(", ")}</Text>
                    )}
                  </View>
                </View>
                <View style={[styles.insightRow, styles.insightDivider]}>
                  <View style={styles.iconTile}>
                    <MaterialCommunityIcons name="fire" size={20} color={themeColors.green} />
                  </View>
                  <View style={styles.insightCopy}>
                    <Text style={styles.insightTitle}>≈{weekly.estimatedKcal} kcal burned</Text>
                    <Text style={styles.insightDetail}>
                      Estimated from moderate training at {calorieWeight.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg {measurements?.weightKg != null ? "(saved weight)" : "(reference weight)"}
                    </Text>
                  </View>
                </View>
              </View>
            )}
            {selectedDays.length > 0 && (
              <Text accessibilityRole="header" style={styles.logTitle}>Workout log</Text>
            )}
            {selectedDays.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="calendar-blank-outline" size={36} color={themeColors.muted} />
                <Text style={styles.emptyText}>{history.length === 0 ? "No workout history yet" : "No workouts this week"}</Text>
                <Text style={styles.emptySubtext}>{history.length === 0 ? "Complete your first workout to see it here!" : "Select another week to see your logged exercises."}</Text>
              </View>
            ) : selectedDays.map(item => (
              <View key={item.date} style={styles.dayCard}>
                <View style={styles.dayHeader}>
                  <View style={styles.iconTile}>
                    <MaterialCommunityIcons name="calendar-outline" size={20} color={themeColors.green} />
                  </View>
                  <View style={styles.insightCopy}>
                    <Text accessibilityRole="header" style={styles.dateText}>{formatDate(item.date)}</Text>
                    <Text style={styles.insightDetail}>
                      {item.sessions.length} {item.sessions.length === 1 ? "exercise" : "exercises"}
                      {item.muscleGroups.length > 0 ? ` · ${item.muscleGroups.join(", ")}` : ""}
                    </Text>
                  </View>
                </View>

                {item.sessions.map((session, index) => (
                  <View key={index} style={styles.sessionCard}>
                    <Text style={styles.exerciseName}>{session.exerciseName}</Text>
                    <Text style={styles.sessionMeta}>
                      {session.machineCode ? `${session.machineCode} · ` : ""}
                      {formatDuration(session.startTime, session.endTime)}
                    </Text>
                    {!!session.notes?.trim() && (
                      <Text style={styles.sessionNote}>{session.notes}</Text>
                    )}
                    {!!session.setDetails?.length && (
                      <View style={styles.setList}>
                        {session.setDetails.map((set, i) => (
                          <Text key={i} style={styles.setsText}>
                            <Text style={styles.setLabel}>Set {i + 1}</Text>
                            {set.reps != null ? ` · ${set.reps} reps` : ""}
                            {set.weightLbs != null ? ` · ${set.weightLbs} lbs` : ""}
                            {set.durationSeconds != null ? ` · ${set.durationSeconds} sec` : ""}
                            {set.distanceMeters != null ? ` · ${set.distanceMeters} m` : ""}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 18, backgroundColor: "transparent" },
  calendarPage: { paddingBottom: 16 },
  summary: { paddingTop: 12, paddingBottom: 24, gap: 14 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 24, fontWeight: "800", color: themeColors.forest },
  weekOverview: { borderWidth: 1, borderColor: themeColors.cardOutline, backgroundColor: themeColors.hero, borderRadius: 21, padding: 18, gap: 16 },
  weekRange: { fontSize: 15, fontWeight: "700", color: themeColors.muted },
  weekStats: { flexDirection: "row", gap: 12 },
  stat: { flex: 1, gap: 4 },
  statValue: { fontSize: 28, fontWeight: "800", color: themeColors.onHero, fontVariant: ["tabular-nums"] },
  statLabel: { fontSize: 12, color: themeColors.muted },
  weekDuration: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: themeColors.muted, paddingTop: 12 },
  durationTotal: { flex: 1, fontSize: 13, fontWeight: "600", color: themeColors.green },
  insights: { backgroundColor: themeColors.paper, borderRadius: 21, borderWidth: 1, borderColor: themeColors.line, paddingHorizontal: 15 },
  insightRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 13 },
  insightDivider: { borderTopWidth: 1, borderTopColor: themeColors.line },
  iconTile: { width: 38, height: 38, borderRadius: 12, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
  insightCopy: { flex: 1, gap: 4 },
  insightTitle: { fontSize: 15, fontWeight: "700", color: themeColors.forest },
  insightDetail: { fontSize: 13, lineHeight: 18, color: themeColors.muted },
  logTitle: { fontSize: 17, fontWeight: "800", color: themeColors.forest, marginTop: 4 },
  title: { fontSize: 34, fontWeight: "800", color: themeColors.forest, marginBottom: 20 },
  loadingText: {
    color: themeColors.green,
    fontSize: 16,
    marginTop: 10,
  },
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: themeColors.infoFill,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 12,
    alignSelf: "center",
  },
  offlineBannerText: {
    color: themeColors.info,
    fontSize: 12,
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: themeColors.paper,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: themeColors.line,
    padding: 24,
    gap: 8,
  },
  emptyText: { fontSize: 17, color: themeColors.forest, fontWeight: "700", textAlign: "center" },
  emptySubtext: { fontSize: 14, color: themeColors.muted, textAlign: "center" },
  dayCard: { backgroundColor: themeColors.paper, borderRadius: 21, borderWidth: 1, borderColor: themeColors.line, paddingHorizontal: 15 },
  dayHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  dateText: { fontSize: 16, fontWeight: "800", color: themeColors.forest },
  sessionCard: { borderTopWidth: 1, borderTopColor: themeColors.line, paddingVertical: 12, gap: 4 },
  exerciseName: { fontSize: 15, fontWeight: "700", color: themeColors.forest },
  sessionMeta: { fontSize: 13, color: themeColors.muted },
  sessionNote: { color: themeColors.forest, fontSize: 14, lineHeight: 20 },
  setList: { marginTop: 5, borderRadius: 12, backgroundColor: themeColors.canvas, paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  setLabel: { color: themeColors.forest, fontWeight: "700" },
  setsText: { fontSize: 12, lineHeight: 18, color: themeColors.muted },
}));
