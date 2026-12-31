import { useMachineDetailPathname } from "@/components/navigation/exercise-navigation-context";
import { localSessionResponses, mergeLocalSessions, useGuestData } from "@/services/guestWorkouts";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAppColors, useDisplay, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { ActivityIndicator, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { exerciseMediaUrl } from "@/utils/exerciseMedia";
import type { ExerciseCatalogMetadata } from "@/services/exerciseCatalogTypes";
import { exerciseAPI } from "@/services/exerciseAPI";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useGym } from "@/contexts/GymContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchExerciseHistory, STALE_MS } from "@/services/cachedResources";
import { chartPoints, exerciseSessions, formatSet, formatValue, metricLabels, metricsFor, metricUnit, personalRecords, setRecords, Metric } from "@/utils/exerciseInsights";
import { exerciseCatalogPreviewEnabled, getPreviewExercise, previewCatalog, type FormCuePhase, type FormCues, type FormCueTempo } from "@/utils/exerciseCatalogPreview";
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
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const preview = exerciseCatalogPreviewEnabled ? getPreviewExercise(id) : undefined;
  return <ExerciseDetailContent key={preview?.id ?? (user ? `member:${user.username}` : "guest")} preview={preview} />;
}

function ExerciseDetailContent({ preview }: { preview?: ReturnType<typeof getPreviewExercise> }) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const { id, fromMachineId } = useLocalSearchParams<{ id: string; fromMachineId?: string }>();
  const router = useRouter();
  const { dark } = useDisplay();
  useFocusEffect(useCallback(() => {
    const entry = StatusBar.pushStackEntry({ barStyle: dark ? "light-content" : "dark-content" });
    return () => StatusBar.popStackEntry(entry);
  }, [dark]));
  const { gym } = useGym();
  const { user } = useAuth();
  const { currentSession } = useWorkout();
  const guest = useGuestData();
  const exerciseId = Number(id);
  const validId = Number.isSafeInteger(exerciseId) && exerciseId > 0;
  const detail = useCachedResource(validId ? (user ? `${cacheKeys.exerciseDetail(user.username, exerciseId)}:catalog-v5:gym:${gym?.id ?? "public"}` : `public-exercise:catalog-v5:${exerciseId}`) : null, async () => {
    const exercise = await exerciseAPI.get(exerciseId);
    if (!user && exercise.custom) throw new Error("Exercise is private");
    return exercise;
  }, { staleTime: STALE_MS.catalog, initialData: !user ? guest.catalog?.find(item => item.id === exerciseId) : undefined });
  const history = useCachedResource(user && validId ? cacheKeys.exerciseHistory(user.username) : null, fetchExerciseHistory, { staleTime: STALE_MS.user });
  const revalidateDetail = detail.revalidate;
  const revalidateHistory = history.revalidate;
  useFocusEffect(useCallback(() => { revalidateDetail(); revalidateHistory(); }, [revalidateDetail, revalidateHistory]));
  useEffect(() => { revalidateHistory(); }, [currentSession?.startTime, revalidateHistory]);
  const exercise = useMemo(() => preview
    ? { ...preview, id: 0, instructions: null, gifUrl: null }
    : detail.data, [detail.data, preview]);
  const catalog: ExerciseCatalogMetadata | undefined | null = preview && previewCatalog
    ? { ...preview, id: preview.id, muscleDefinitions: previewCatalog.muscleDefinitions }
    : detail.data?.catalog;
  const hasFormCues = catalog?.formCues && (Object.values(catalog.formCues).some(cues => cues.length > 0) || Object.keys(catalog.tempo ?? {}).length > 0);
  const catalogEquipment = previewCatalog?.equipment;
  const mediaUrl = exerciseMediaUrl(exercise?.gifUrl);
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["name"]>("Progress over time");
  const [guideOpen, setGuideOpen] = useState(!!preview);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [range, setRange] = useState(0);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordInfo, setRecordInfo] = useState(false);
  const [visibleSessions, setVisibleSessions] = useState(3);
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const [mediaPaused, setMediaPaused] = useState(false);
  const [failedMedia, setFailedMedia] = useState<string | null>(null);
  const sessions = useMemo(() => exercise && !preview ? exerciseSessions(mergeLocalSessions(history.data ?? [], localSessionResponses(guest.sessions, user?.username ?? null)), exercise) : [], [history.data, exercise, preview, guest.sessions, user?.username]);
  const metrics = exercise ? metricsFor(exercise.loggingMode) : [];
  const activeMetric = metric && metrics.includes(metric) ? metric : metrics[0] || "weight";
  const points = useMemo(() => chartPoints(sessions, activeMetric, ranges[range].months), [sessions, activeMetric, range]);
  const records = useMemo(() => exercise ? personalRecords(sessions, exercise.loggingMode) : [], [exercise, sessions]);
  const repRecords = useMemo(() => setRecords(sessions), [sessions]);
  return <View style={s.page}>
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.content, { paddingBottom: currentSession ? 460 : 40 }]} keyboardShouldPersistTaps="handled">
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to exercises" hitSlop={{ left: 7, right: 7 }} onPress={() => router.canGoBack() ? router.back() : router.replace("/workout/library")} style={s.back}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        {exercise && <>
          <View style={s.headerCopy}>
            <Text accessibilityRole="header" style={s.title}>{catalog?.name || exercise.name}</Text>
            <Text style={s.metadata}>{pretty(exercise.trainingType)} · {exercise.muscleGroup} · {pretty(exercise.equipmentType)}{exercise.custom ? " · Your exercise" : ""}</Text>
          </View>
          {!preview && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/settings/plan", params: { addExerciseId: String(exercise.id) } })} style={[s.addToPlan, { boxShadow: dark ? "0px 0px 12px rgba(255, 255, 255, 0.16)" : "0px 2px 12px rgba(0, 0, 0, 0.12)" }]}>
            <Text style={s.addToPlanText}>Add to Plan</Text>
          </Pressable>}
        </>}
      </View>
      {!validId && !preview && <Text style={s.error}>This exercise link is invalid. Return to the exercise library.</Text>}
      {detail.loading && <ActivityIndicator color={c.green} style={{ margin: 40 }} />}
      {!!detail.error && <View style={s.card}><Text style={s.error}>Couldn’t load exercise details. Check your connection.</Text><Pressable onPress={() => void detail.refresh()}><Text style={s.link}>Retry exercise</Text></Pressable></View>}
      {exercise && <>
        <EquipmentDemoGallery
          sourceExerciseId={id}
          fromMachineId={fromMachineId}
          key={exercise.id}
          exercise={exercise}
          username={preview ? undefined : user?.username}
          genericEquipmentName={exercise.equipmentType === "NONE" ? "No equipment" : pretty(exercise.equipmentType)}
          hasGym={!preview && gym?.name.trim().toLowerCase() === "urec"}
          aliases={catalog ? [catalog.name, ...(catalog.aliases ?? [])] : undefined}
          previewEquipment={catalogEquipment && preview?.equipment.map(({ equipmentKey }) => ({ name: catalogEquipment[equipmentKey].name, machineId: `urec-preview-${equipmentKey}` }))}
        />

        <View style={s.coachPanel}>
          <Pressable accessibilityRole="button" accessibilityLabel="Movement guide" accessibilityState={{ expanded: guideOpen }} onPress={() => setGuideOpen(!guideOpen)} style={s.heading}>
            <View style={{ flex: 1 }}><Text style={s.coachTitle}>Movement guide</Text><Text style={s.coachCaption}>Form cues & muscle focus</Text></View><MaterialCommunityIcons name={guideOpen ? "minus" : "plus"} size={23} color={c.green} />
          </Pressable>
          {guideOpen && <>
            {hasFormCues && catalog?.formCues && <CatalogFormCueTabs cues={catalog.formCues} tempo={catalog.tempo} />}
            {catalog ? <CatalogMuscleDetails exercise={catalog} /> : <View style={s.muscleFocus}><Text style={s.coachCaption}>Primary focus</Text><Text style={s.focusValue}>{exercise.muscleGroup}</Text><Text style={s.coachCaption}>Supporting muscles</Text><Text style={s.body}>{exercise.secondaryMuscles?.length ? exercise.secondaryMuscles.join(", ") : "Not listed in this catalog"}</Text></View>}
            {mediaUrl && <View style={s.media}>{failedMedia !== mediaUrl ? <><Image source={{ uri: mediaUrl }} style={s.demo} contentFit="contain" autoplay={!mediaPaused} onError={() => setFailedMedia(mediaUrl)} accessibilityLabel={`${exercise.name} demonstration`} /><Pressable accessibilityRole="button" accessibilityLabel={mediaPaused ? "Play demonstration" : "Pause demonstration"} style={s.pause} onPress={() => setMediaPaused(!mediaPaused)}><MaterialCommunityIcons name={mediaPaused ? "play" : "pause"} size={23} color={c.green} /></Pressable></> : <Pressable onPress={() => setFailedMedia(null)}><Text style={s.link}>Retry demonstration</Text></Pressable>}</View>}
          </>}
        </View>

        {preview && <CatalogEquipmentDetails exercise={preview} />}

        <View style={s.dashboard}>
          <View accessibilityRole="tablist" style={s.tabs}>
            {tabs.filter(tab => (user && !preview) || tab.name !== "Pinned note").map(tab => (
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
              <ScrollView showsVerticalScrollIndicator={false} horizontal showsHorizontalScrollIndicator={false} style={s.metricScroll} contentContainerStyle={s.metricOptions}>{metrics.map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: activeMetric === value }} onPress={() => setMetric(value)} style={[s.metricButton, activeMetric === value && s.metricSelected]}><Text style={activeMetric === value ? s.metricSelectedText : s.metricText}>{metricLabels[value]}</Text></Pressable>)}</ScrollView>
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
          {user && !preview && <View style={[s.panel, activeTab !== "Pinned note" && s.hiddenPanel]}>
            <PinnedExerciseNote key={exercise.id} exerciseId={exercise.id} embedded />
          </View>}
        </View>
        {exercise.custom && <Link href={{ pathname: "/exercise/custom", params: { id: exercise.id } }} style={s.secondary}>Edit or archive exercise</Link>}

      </>}
    </ScrollView>
  </View>;
}
type PreviewExercise = NonNullable<ReturnType<typeof getPreviewExercise>>;

const formCueSections: { phase: FormCuePhase; label: string }[] = [
  { phase: "setup", label: "1. Setup" },
  { phase: "startingPosition", label: "2. Begin" },
  { phase: "concentric", label: "3. Concentric" },
  { phase: "bottom", label: "4. Hold" },
  { phase: "eccentric", label: "5. Eccentric" },
  { phase: "avoid", label: "Avoid" },
];

function CatalogFormCueTabs({ cues, tempo }: { cues: FormCues; tempo?: FormCueTempo }) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const [phase, setPhase] = useState<FormCuePhase>("setup");
  const phaseTempo = tempo?.[phase];

  return <View style={s.formCues}>
    <Text accessibilityRole="header" style={s.sectionTitle}>Form cues</Text>
    <View style={s.formCueList}>
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
        horizontal
        style={s.formCueTrack}
        contentContainerStyle={s.formCueTabs}
      >
        <View accessibilityRole="tablist" style={s.formCueTabList}>
          {formCueSections.map(({ phase: option, label }) => {
            const selected = phase === option;
            return <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setPhase(option)}
              style={[s.tab, s.formCueTab, selected && s.selectedTab]}
            >
              <Text style={[s.tabText, selected && s.selectedTabText]}>{label}</Text>
            </Pressable>;
          })}
        </View>
      </ScrollView>
      <View style={s.formCueBullets}>
        {phaseTempo !== undefined && <View style={s.formCueTempo}>
          <MaterialCommunityIcons name="timer-outline" size={17} color={c.green} />
          <Text style={s.tempoLabel}>Tempo</Text>
          <Text style={s.tempoValue}>{typeof phaseTempo === "number" ? `${phaseTempo} ${phaseTempo === 1 ? "second" : "seconds"}` : phaseTempo}</Text>
        </View>}
        {(cues[phase] ?? []).map(cue => (
          <View key={cue} style={s.formCueBullet}>
            <Text accessible={false} importantForAccessibility="no" style={s.body}>•</Text>
            <Text style={s.formCueBulletText}>{cue}</Text>
          </View>
        ))}
      </View>
    </View>
  </View>;
}

const muscleSections = [
  ["primary", "Primary muscles"],
  ["secondary", "Supporting muscles"],
  ["stabilizers", "Stabilizers"],
  ["stretchTargets", "Stretch targets"],
] as const;

function CatalogMuscleDetails({ exercise }: { exercise: ExerciseCatalogMetadata }) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const [selectedMuscle, setSelectedMuscle] = useState<{ name: string; description: string } | null>(null);
  const closeMuscleInfo = () => setSelectedMuscle(null);
  const muscleDefinitions = exercise.muscleDefinitions ?? {};
  return <View style={s.muscleFocus}>
    {muscleSections.map(([role, label]) => {
      const ids = exercise.muscles?.[role];
      if (!ids?.length) return null;
      return <View key={role}>
        <Text style={s.coachCaption}>{label}</Text>
        {ids.map(id => {
          const { muscle = id, regionsOrHeads = [], description = "" } = muscleDefinitions[id] ?? {};
          const name = regionsOrHeads.length ? `${muscle} (${regionsOrHeads.join(", ")})` : muscle;
          return <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={description ? `About ${name}` : name}
            disabled={!description}
            onPress={() => setSelectedMuscle({ name, description })}
            style={s.muscleRow}
          >
            <Text style={s.body}>
              {name}{"\u00a0\u00a0"}
              {!!description && <MaterialCommunityIcons name="information-outline" size={18} color={c.green} />}
            </Text>
          </Pressable>;
        })}
      </View>;
    })}
    {!!exercise.aliases?.length && <View>
      <Text style={s.coachCaption}>Also called</Text>
      <Text style={s.body}>{exercise.aliases.join(", ")}</Text>
    </View>}
    {selectedMuscle && <Modal transparent animationType="fade" onRequestClose={closeMuscleInfo}>
      <View style={s.muscleInfoOverlay}>
        <Pressable
          testID="muscle-info-backdrop"
          accessible={false}
          onPress={closeMuscleInfo}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal onAccessibilityEscape={closeMuscleInfo} style={s.muscleInfoCard}>
          <View style={s.muscleInfoHeader}>
            <Text accessibilityRole="header" style={[s.sectionTitle, s.muscleInfoTitle]}>{selectedMuscle.name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close muscle info"
              onPress={closeMuscleInfo}
              style={s.muscleInfoClose}
            >
              <MaterialCommunityIcons name="close" size={22} color={c.green} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} bounces={false}>
            {!!selectedMuscle.description && <Text style={s.body}>{selectedMuscle.description}</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>}
  </View>;
}

function CatalogEquipmentDetails({ exercise }: { exercise: PreviewExercise }) {
  const machineDetailPathname = useMachineDetailPathname();
  const { fromMachineId } = useLocalSearchParams<{ fromMachineId?: string }>();
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const router = useRouter();
  if (!previewCatalog) return null;
  const { equipment } = previewCatalog;
  return <View style={s.coachPanel}>
    <Text accessibilityRole="header" style={s.coachTitle}>UREC equipment</Text>
    {exercise.equipment.map(({ equipmentKey, requires }) => {
      const { name, floor } = equipment[equipmentKey];
      return <Pressable
        key={equipmentKey}
        accessibilityRole="link"
        accessibilityLabel={`View ${name}, floor ${floor}`}
        disabled={fromMachineId === `urec-preview-${equipmentKey}`}
        accessibilityState={{ disabled: fromMachineId === `urec-preview-${equipmentKey}` }}
        onPress={() => router.push({ pathname: machineDetailPathname, params: { id: `urec-preview-${equipmentKey}`, fromExerciseId: exercise.id } })}
        style={s.heading}
      >
        <View style={s.headerCopy}>
          <Text style={s.focusValue}>{name}</Text>
          <Text style={s.coachCaption}>Floor {floor}</Text>
          {!!requires?.length && <Text style={s.body}>Requires {requires.join(", ")}</Text>}
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={c.green} />
      </Pressable>;
    })}
  </View>;
}

const createStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  content: { width: "100%", alignSelf: "center", paddingHorizontal: 20, gap: 16 },
  header: { paddingTop: 18, flexDirection: "row", alignItems: "center", gap: 12 },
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
  selectedTabText: { color: c.canvas },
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
  muscleRow: { justifyContent: "center", minHeight: 44, paddingVertical: 4 },
  muscleInfoOverlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: "rgba(23, 58, 48, 0.48)" },
  muscleInfoCard: { width: "100%", maxWidth: 360, maxHeight: "90%", padding: 20, borderRadius: 24, borderCurve: "continuous", backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, gap: 8 },
  muscleInfoHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  muscleInfoTitle: { flex: 1 },
  muscleInfoClose: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.pale, alignItems: "center", justifyContent: "center" },
  recordGrid: { flexDirection: "row", flexWrap: "wrap" },
  recordTile: { width: "50%", paddingVertical: 12, paddingRight: 10, gap: 6 },
  recordLabel: { color: c.muted, fontSize: 14, lineHeight: 18 },
  recordValue: { color: c.forest, fontWeight: "800", fontSize: 24, letterSpacing: -0.6 },
  recordUnit: { fontSize: 12, fontWeight: "500", color: c.muted, letterSpacing: 0 },
  recordToggle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderColor: c.line, paddingTop: 14 },
  repGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  repRecord: { gap: 3 },
  repValue: { fontWeight: "700", color: c.forest, fontSize: 14 },
  formCues: { gap: 8 },
  formCueList: { borderColor: c.line, borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  formCueTrack: { backgroundColor: c.pale },
  formCueTabs: { flexGrow: 1, padding: 6 },
  formCueTabList: { flexDirection: "row", gap: 4 },
  formCueTab: { flex: 0, paddingHorizontal: 12 },
  formCueTempo: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 6, rowGap: 2, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 4, borderRadius: 12, backgroundColor: c.pale },
  tempoLabel: { color: c.green, fontSize: 12, fontWeight: "600" },
  tempoValue: { color: c.forest, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  formCueBullets: { padding: 12, gap: 6 },
  formCueBullet: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  formCueBulletText: { flex: 1, color: c.forest, fontSize: 15, lineHeight: 24 },
  coachPanel: { backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderRadius: 21, padding: 18, gap: 16 },
  coachTitle: { fontSize: 18, color: c.forest, fontWeight: "700", marginBottom: 5 },
  coachCaption: { fontSize: 14, color: c.muted, lineHeight: 20 },
  muscleFocus: { gap: 5, borderTopWidth: 1, borderColor: c.line, paddingTop: 16 },
  focusValue: { color: c.forest, fontWeight: "700", fontSize: 18, marginBottom: 8 },
  media: { backgroundColor: c.paper, borderRadius: 12, overflow: "hidden" },
  demo: { width: "100%", height: 210 },
  pause: { position: "absolute", right: 10, top: 10, padding: 9, borderRadius: 20, backgroundColor: c.pale },
  secondary: { color: c.green, padding: 14, textAlign: "center", fontSize: 14, fontWeight: "600" },
  empty: { backgroundColor: c.pale, borderRadius: 16, padding: 16, gap: 12, flexDirection: "row", alignItems: "flex-start" },
  emptyCopy: { flex: 1, gap: 5 },
  card: { backgroundColor: c.paper, borderRadius: 16, padding: 20, gap: 12 },
  error: { color: c.error, fontSize: 14 },
  link: { color: c.green, fontSize: 13, fontWeight: "700" },
});
