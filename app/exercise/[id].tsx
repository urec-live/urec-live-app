import React, { useCallback, useEffect, useMemo, useState } from "react";
import { workoutColors as c } from "@/components/workout/palette";
import { ActivityIndicator, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { exerciseMediaUrl } from "@/utils/exerciseMedia";
import { exerciseAPI } from "@/services/exerciseAPI";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useGym } from "@/contexts/GymContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchExerciseHistory, STALE_MS } from "@/services/cachedResources";
import { chartPoints, exerciseSessions, formatSet, formatValue, metricLabels, metricsFor, metricUnit, personalRecords, setRecords, Metric } from "@/utils/exerciseInsights";
import PinnedExerciseNote from "@/components/exercise/PinnedExerciseNote";
import EquipmentDemoGallery from "@/components/exercise/equipment-demo-gallery";
import ExerciseProgressChart from "@/components/exercise/ExerciseProgressChart";

const ranges = [{ label: "3 months", months: 3 }, { label: "6 months", months: 6 }, { label: "1 year", months: 12 }, { label: "All time", months: null }];
const pretty = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());

const tabs = [
  { name: "Progress over time", label: "Progress\nover time" },
  { name: "Session history", label: "Session\nhistory" },
  { name: "Lifetime bests", label: "Lifetime\nbests" },
  { name: "Pinned note", label: "Pinned\nnote" },
] as const;

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  useFocusEffect(useCallback(() => {
    const entry = StatusBar.pushStackEntry({ barStyle: "dark-content" });
    return () => StatusBar.popStackEntry(entry);
  }, []));
  const { gym } = useGym();
  const { user } = useAuth();
  const { currentSession } = useWorkout();
  const exerciseId = Number(id);
  const validId = Number.isSafeInteger(exerciseId) && exerciseId > 0;
  const detail = useCachedResource(user && validId ? cacheKeys.exerciseDetail(user.username, exerciseId) : null, () => exerciseAPI.get(exerciseId), { staleTime: STALE_MS.catalog });
  const history = useCachedResource(user && validId ? cacheKeys.exerciseHistory(user.username) : null, fetchExerciseHistory, { staleTime: STALE_MS.user });
  const revalidateDetail = detail.revalidate;
  const revalidateHistory = history.revalidate;
  useFocusEffect(useCallback(() => { revalidateDetail(); revalidateHistory(); }, [revalidateDetail, revalidateHistory]));
  useEffect(() => { revalidateHistory(); }, [currentSession?.startTime, revalidateHistory]);
  const exercise = detail.data;
  const mediaUrl = exerciseMediaUrl(exercise?.gifUrl);
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["name"]>("Progress over time");
  const [guideOpen, setGuideOpen] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [range, setRange] = useState(0);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordInfo, setRecordInfo] = useState(false);
  const [visibleSessions, setVisibleSessions] = useState(3);
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const [mediaPaused, setMediaPaused] = useState(false);
  const [failedMedia, setFailedMedia] = useState<string | null>(null);
  const sessions = useMemo(() => exercise ? exerciseSessions(history.data || [], exercise) : [], [history.data, exercise]);
  const metrics = exercise ? metricsFor(exercise.loggingMode) : [];
  const activeMetric = metric && metrics.includes(metric) ? metric : metrics[0] || "weight";
  const points = useMemo(() => chartPoints(sessions, activeMetric, ranges[range].months), [sessions, activeMetric, range]);
  const records = useMemo(() => exercise ? personalRecords(sessions, exercise.loggingMode) : [], [exercise, sessions]);
  const repRecords = useMemo(() => setRecords(sessions), [sessions]);
  const steps = exercise?.instructions?.split(/\n+|[.!?]\s+/).map(step => step.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean) || [];
  return <View style={s.page}>
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: currentSession ? 460 : 40 }]} keyboardShouldPersistTaps="handled">
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to exercises" hitSlop={{ left: 7, right: 7 }} onPress={() => router.canGoBack() ? router.back() : router.replace("/workout/library")} style={s.back}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        {exercise && <>
          <View style={s.headerCopy}>
            <Text accessibilityRole="header" style={s.title}>{exercise.name}</Text>
            <Text style={s.metadata}>{pretty(exercise.trainingType)} · {exercise.muscleGroup} · {pretty(exercise.equipmentType)}{exercise.custom ? " · Your exercise" : ""}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/settings/plan", params: { addExerciseId: String(exercise.id) } })} style={s.addToPlan}>
            <Text style={s.addToPlanText}>Add to Plan</Text>
          </Pressable>
        </>}
      </View>
      {!validId && <Text style={s.error}>This exercise link is invalid. Return to the exercise library.</Text>}
      {detail.loading && <ActivityIndicator color={c.green} style={{ margin: 40 }} />}
      {!!detail.error && <View style={s.card}><Text style={s.error}>Couldn’t load exercise details. Check your connection.</Text><Pressable onPress={() => void detail.refresh()}><Text style={s.link}>Retry exercise</Text></Pressable></View>}
      {exercise && <>
        <EquipmentDemoGallery
          key={exercise.id}
          exercise={exercise}
          username={user?.username}
          genericEquipmentName={exercise.equipmentType === "NONE" ? "No equipment" : pretty(exercise.equipmentType)}
          hasGym={!!gym}
        />

        <View style={s.coachPanel}>
          <Pressable accessibilityRole="button" accessibilityLabel="Movement guide" accessibilityState={{ expanded: guideOpen }} onPress={() => setGuideOpen(!guideOpen)} style={s.heading}>
            <View style={{ flex: 1 }}><Text style={s.coachTitle}>Movement guide</Text><Text style={s.coachCaption}>Form cues & muscle focus</Text></View><MaterialCommunityIcons name={guideOpen ? "minus" : "plus"} size={23} color={c.green} />
          </Pressable>
          {guideOpen && <>
            <View style={s.muscleFocus}><Text style={s.coachCaption}>Primary focus</Text><Text style={s.focusValue}>{exercise.muscleGroup}</Text><Text style={s.coachCaption}>Supporting muscles</Text><Text style={s.body}>{exercise.secondaryMuscles?.length ? exercise.secondaryMuscles.join(", ") : "Not listed in this catalog"}</Text></View>
            {mediaUrl && <View style={s.media}>{failedMedia !== mediaUrl ? <><Image source={{ uri: mediaUrl }} style={s.demo} contentFit="contain" autoplay={!mediaPaused} onError={() => setFailedMedia(mediaUrl)} accessibilityLabel={`${exercise.name} demonstration`} /><Pressable accessibilityRole="button" accessibilityLabel={mediaPaused ? "Play demonstration" : "Pause demonstration"} style={s.pause} onPress={() => setMediaPaused(!mediaPaused)}><MaterialCommunityIcons name={mediaPaused ? "play" : "pause"} size={23} color={c.green} /></Pressable></> : <Pressable onPress={() => setFailedMedia(null)}><Text style={s.link}>Retry demonstration</Text></Pressable>}</View>}
            {!mediaUrl && <Text style={s.coachCaption}>No demonstration available yet.</Text>}
            {steps.length ? steps.map((step, index) => <View key={index} style={s.step}><View style={s.stepMarker}><Text style={s.stepNumber}>{index + 1}</Text></View><Text style={[s.body, { flex: 1 }]}>{step}</Text></View>) : <Text style={s.muted}>Instructions aren’t available for this exercise yet.</Text>}
          </>}
        </View>

        <View style={s.dashboard}>
          <View accessibilityRole="tablist" style={s.tabs}>
            {tabs.map(tab => (
              <Pressable
                key={tab.name}
                accessibilityRole="tab"
                accessibilityLabel={tab.name}
                accessibilityState={{ selected: activeTab === tab.name }}
                onPress={() => setActiveTab(tab.name)}
                style={[s.tab, activeTab === tab.name && s.selectedTab]}
              >
                <Text style={[s.tabText, activeTab === tab.name && s.selectedTabText]}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>
          {!!history.error && activeTab !== "Pinned note" && <View style={s.historyError}><Text style={s.error}>Couldn’t refresh workout history.{history.data ? " Showing saved workouts." : ""}</Text><Pressable accessibilityRole="button" onPress={() => void history.refresh()}><Text style={s.link}>Retry history</Text></Pressable></View>}
          {activeTab === "Progress over time" && (
            <View style={s.panel}>
              <View style={s.heading}><Text style={[s.sectionTitle, { flexShrink: 1 }]}>Progress over time</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Choose progress date range" accessibilityState={{ expanded: rangeOpen }} onPress={() => setRangeOpen(!rangeOpen)} style={s.rangeButton}><Text style={s.link}>{ranges[range].label}</Text><MaterialCommunityIcons name="chevron-down" size={18} color={c.green} /></Pressable>
              </View>
              <Text style={s.caption}>{sessions.length} completed workout{sessions.length === 1 ? "" : "s"}</Text>
              {rangeOpen && <View style={s.rangeOptions}>{ranges.map((value, index) => <Pressable key={value.label} accessibilityRole="button" accessibilityState={{ selected: index === range }} onPress={() => { setRange(index); setRangeOpen(false); }} style={[s.rangeOption, index === range && s.selectedRange]}><Text style={s.link}>{value.label}</Text></Pressable>)}</View>}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.metricScroll} contentContainerStyle={s.metricOptions}>{metrics.map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: activeMetric === value }} onPress={() => setMetric(value)} style={[s.metricButton, activeMetric === value && s.metricSelected]}><Text style={activeMetric === value ? s.metricSelectedText : s.metricText}>{metricLabels[value]}</Text></Pressable>)}</ScrollView>
              {history.loading ? <ActivityIndicator color={c.green} style={{ margin: 20 }} /> : (!history.error || history.data) && <ExerciseProgressChart points={points} unit={metricUnit[activeMetric]} />}
              {points.length > 0 && <Text style={s.chartFootnote}>Daily best · Select a date to explore your progress.</Text>}
            </View>
          )}
          {activeTab === "Session history" && (
            <View style={s.panel}>
              <Text style={s.sectionTitle}>Session history</Text>
              <Text style={s.caption}>Your sessions, one step at a time.</Text>
              {sessions.length > 0 && <Text style={s.caption}>Last trained {new Date(sessions[0].startedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</Text>}
              {history.loading && <ActivityIndicator color={c.green} />}
              {!sessions.length && !history.loading && !history.error && (
                <View style={s.empty}>
                  <MaterialCommunityIcons name="history" size={23} color={c.muted} />
                  <View style={s.emptyCopy}>
                    <Text style={s.sessionTitle}>A fresh start</Text>
                    <Text style={s.muted}>Finish this exercise to add your first entry.</Text>
                  </View>
                </View>
              )}
              {sessions.slice(0, visibleSessions).map((session, sessionIndex) => {
                const date = new Date(session.startedAt);
                const expanded = expandedSession === session.id;
                return <View key={session.id} style={s.timelineEntry}>
                  <View style={s.dateRail}><View style={[s.timelineDot, sessionIndex === 0 && s.latestDot]} /><View style={s.timelineLine} /></View>
                  <View style={s.logEntry}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Workout details ${date.toLocaleString()}`} accessibilityState={{ expanded }} onPress={() => setExpandedSession(expanded ? null : session.id)} style={s.heading}>
                      <View style={{ flex: 1 }}><Text style={s.sessionTitle}>{date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</Text><Text style={s.caption}>{session.setDetails?.length || 0} sets · {Math.floor(session.durationSeconds / 60)} min · {session.machineName || "Independent"}</Text></View>
                      <MaterialCommunityIcons name={expanded ? "minus" : "plus"} size={22} color={c.green} />
                    </Pressable>
                    {expanded && <View style={s.sessionDetails}>
                      <Text style={s.caption}>{date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} · {session.durationSeconds} seconds</Text>
                      <View style={s.setGrid}>{(session.setDetails || []).map((set, index) => <View key={index} style={s.setTile}><Text style={s.setLabel}>Set {set.setNumber || index + 1}</Text><Text style={s.setValue}>{formatSet(set, exercise.loggingMode)}</Text></View>)}</View>
                      {!session.setDetails?.length && <Text style={s.muted}>No individual sets recorded.</Text>}
                      {!!session.notes && <Text style={s.body}>{session.notes}</Text>}
                    </View>}
                  </View>
                </View>;
              })}
              {sessions.length > visibleSessions && <Pressable accessibilityRole="button" onPress={() => setVisibleSessions(count => count + 10)} style={s.loadMore}><Text style={s.link}>Load older workouts</Text><MaterialCommunityIcons name="arrow-down" size={18} color={c.green} /></Pressable>}
            </View>
          )}
          {activeTab === "Lifetime bests" && (
            <View style={s.panel}>
              <View style={s.heading}><Text style={s.sectionTitle}>Lifetime bests</Text><Pressable accessibilityRole="button" accessibilityLabel="Explain personal records" onPress={() => setRecordInfo(!recordInfo)} style={s.infoButton}><MaterialCommunityIcons name="information-outline" size={21} color={c.muted} /></Pressable></View>
              {recordInfo && <Text style={s.caption}>These records use all completed workouts. Volume is weight × reps, summed across sets for session volume. Estimated 1RM uses the Epley formula for 1–12 reps; it is an estimate, not a tested maximum.</Text>}
              {history.loading && <ActivityIndicator color={c.green} />}
              <View style={s.recordGrid}>{records.map(record => <View key={record.metric} style={s.recordTile}><Text style={s.recordLabel}>{metricLabels[record.metric]}</Text><Text style={s.recordValue}>{record.value === null ? "—" : formatValue(record.value)}<Text style={s.recordUnit}>{record.value === null ? "" : ` ${metricUnit[record.metric]}`}</Text></Text></View>)}</View>
              {!sessions.length && !history.loading && !history.error && <Text style={s.caption}>Your first workout establishes your starting point.</Text>}
              {exercise.loggingMode === "WEIGHT_REPS" && <>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: recordsOpen }} onPress={() => setRecordsOpen(!recordsOpen)} style={s.recordToggle}><Text style={s.link}>Set records</Text><MaterialCommunityIcons name={recordsOpen ? "chevron-up" : "chevron-down"} size={20} color={c.green} /></Pressable>
                {recordsOpen && <View style={s.repGrid}>{repRecords.length ? repRecords.map(record => <View key={record.reps} style={s.repRecord}><Text style={s.caption}>{record.reps} rep{record.reps === 1 ? "" : "s"}</Text><Text style={s.repValue}>{formatValue(record.weight)} lbs</Text></View>) : <Text style={s.muted}>No weighted set records yet.</Text>}</View>}
              </>}
            </View>
          )}
          <View style={[s.panel, activeTab !== "Pinned note" && s.hiddenPanel]}>
            <PinnedExerciseNote key={exercise.id} exerciseId={exercise.id} embedded />
          </View>
        </View>
        {gym && <Link href={{ pathname: "/workout/equipment/[exercise]", params: { exercise: exercise.name, exerciseId: exercise.id, loggingMode: exercise.loggingMode, muscle: exercise.muscleGroup } }} style={s.secondary}>Find equipment at {gym.name}</Link>}
        {exercise.custom && <Link href={{ pathname: "/exercise/custom", params: { id: exercise.id } }} style={s.secondary}>Edit or archive exercise</Link>}

      </>}
    </ScrollView>
  </View>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  content: { width: "100%", alignSelf: "center", paddingHorizontal: 20, gap: 16 },
  header: { paddingTop: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  headerCopy: { flex: 1, gap: 4 },
  back: { minHeight: 44, minWidth: 30, justifyContent: "center" },
  addToPlan: { minHeight: 42, paddingHorizontal: 13, borderRadius: 22, backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, justifyContent: "center" },
  addToPlanText: { color: c.forest, fontSize: 13, fontWeight: "700" },
  title: { fontSize: 27, letterSpacing: -0.9, fontWeight: "800", color: c.forest },
  metadata: { color: c.muted, fontSize: 12, lineHeight: 17 },
  dashboard: { backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderRadius: 24, borderCurve: "continuous", overflow: "hidden" },
  tabs: { flexDirection: "row", gap: 3, backgroundColor: c.pale, padding: 7 },
  tab: { flex: 1, minHeight: 44, borderRadius: 14, justifyContent: "center", alignItems: "center", paddingVertical: 6, paddingHorizontal: 2 },
  selectedTab: { backgroundColor: c.green },
  tabText: { color: c.muted, textAlign: "center", fontSize: 12, lineHeight: 16, fontWeight: "600" },
  selectedTabText: { color: c.paper },
  panel: { padding: 18, minHeight: 260, gap: 16 },
  hiddenPanel: { display: "none" },
  historyError: { paddingHorizontal: 18, paddingTop: 12, gap: 8 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  sectionTitle: { color: c.forest, fontSize: 19, fontWeight: "700", letterSpacing: -0.35 },
  caption: { color: c.muted, fontSize: 14, lineHeight: 20 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  body: { color: c.forest, fontSize: 15, lineHeight: 24 },
  rangeButton: { flexDirection: "row", alignItems: "center", gap: 3, padding: 8, borderRadius: 10, backgroundColor: c.pale },
  rangeOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rangeOption: { padding: 10, borderRadius: 8 },
  selectedRange: { backgroundColor: c.pale },
  metricScroll: { backgroundColor: c.pale, borderRadius: 12, flexGrow: 0 },
  metricOptions: { padding: 4, gap: 4, flexGrow: 1 },
  metricButton: { paddingHorizontal: 8, paddingVertical: 8, borderRadius: 9, flexGrow: 1, alignItems: "center", justifyContent: "center" },
  metricSelected: { backgroundColor: c.paper },
  metricText: { color: c.muted, fontSize: 11, fontWeight: "600" },
  metricSelectedText: { color: c.green, fontSize: 11, fontWeight: "700" },
  chartFootnote: { color: c.muted, fontSize: 11, borderTopWidth: 1, borderColor: c.pale, paddingTop: 12 },
  timelineEntry: { flexDirection: "row", gap: 14 },
  dateRail: { width: 12, alignItems: "center", paddingTop: 24 },
  timelineDot: { width: 9, height: 9, backgroundColor: c.muted, borderRadius: 5 },
  latestDot: { backgroundColor: c.green },
  timelineLine: { width: 1, flex: 1, minHeight: 35, backgroundColor: c.line, marginTop: 5 },
  logEntry: { flex: 1, paddingVertical: 20, borderBottomWidth: 1, borderColor: c.line },
  sessionTitle: { color: c.forest, fontSize: 16, fontWeight: "700" },
  sessionDetails: { gap: 12, paddingTop: 14 },
  setGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  setTile: { backgroundColor: c.pale, padding: 12, borderRadius: 9, gap: 4 },
  setLabel: { color: c.muted, fontSize: 11 },
  setValue: { color: c.forest, fontSize: 14, fontWeight: "700" },
  loadMore: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  infoButton: { padding: 5 },
  recordGrid: { flexDirection: "row", flexWrap: "wrap" },
  recordTile: { width: "50%", paddingVertical: 12, paddingRight: 10, gap: 6 },
  recordLabel: { color: c.muted, fontSize: 14, lineHeight: 18 },
  recordValue: { color: c.forest, fontWeight: "800", fontSize: 24, letterSpacing: -0.6 },
  recordUnit: { fontSize: 12, fontWeight: "500", color: c.muted, letterSpacing: 0 },
  recordToggle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderColor: c.line, paddingTop: 14 },
  repGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  repRecord: { gap: 3 },
  repValue: { fontWeight: "700", color: c.forest, fontSize: 14 },
  coachPanel: { backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderRadius: 21, padding: 18, gap: 16 },
  coachTitle: { fontSize: 18, color: c.forest, fontWeight: "700", marginBottom: 5 },
  coachCaption: { fontSize: 14, color: c.muted, lineHeight: 20 },
  muscleFocus: { gap: 5, borderTopWidth: 1, borderColor: c.line, paddingTop: 16 },
  focusValue: { color: c.forest, fontWeight: "700", fontSize: 18, marginBottom: 8 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stepMarker: { width: 24, height: 24, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: c.pale, marginTop: 2 },
  stepNumber: { fontSize: 12, fontWeight: "700", color: c.forest },
  media: { backgroundColor: c.paper, borderRadius: 12, overflow: "hidden" },
  demo: { width: "100%", height: 210 },
  pause: { position: "absolute", right: 10, top: 10, padding: 9, borderRadius: 20, backgroundColor: c.pale },
  secondary: { color: c.green, padding: 14, textAlign: "center", fontSize: 14, fontWeight: "600" },
  empty: { backgroundColor: c.pale, borderRadius: 16, padding: 16, gap: 12, flexDirection: "row", alignItems: "flex-start" },
  emptyCopy: { flex: 1, gap: 5 },
  card: { backgroundColor: c.paper, borderRadius: 16, padding: 20, gap: 12 },
  error: { color: "#B3261E", fontSize: 14 },
  link: { color: c.green, fontSize: 13, fontWeight: "700" },
});
