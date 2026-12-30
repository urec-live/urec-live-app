import { MainScreenTitle } from "@/components/MainScreenTitle";
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredFocusEffect } from "@/hooks/useDeferredFocusEffect";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { MattAvatar } from "@/components/matt/MattAvatar";
import WeeklyWorkoutGoal from "@/components/WeeklyWorkoutGoal";

import { WorkoutSheet, WorkoutSheetButton } from "@/components/workout/WorkoutSheet";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { usePlan } from "@/contexts/PlanContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { useDaySessions } from "@/hooks/useDaySessions";
import { cacheKeys, STALE_MS } from "@/services/cachedResources";
import { exerciseAPI } from "@/services/exerciseAPI";
import { isRestDay, nextWorkoutDay } from "@/utils/splitDays";
import { dayName, dayOfWeekOf } from "@/utils/weekdays";

export default function WorkoutScreen() {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const s = useThemedStyles(createS);

  const router = useRouter();
  const focused = useIsFocused();
  const { muscle, training } = useLocalSearchParams<{ muscle?: string; training?: string }>();
  const { user } = useAuth();
  // A live workout (on any day) turns Start into Resume, and Today's workout opens on its day
  const { live } = useDaySessions(user?.username ?? null);
  const [signInFeature, setSignInFeature] = useState<string>();
  const { gym } = useGym();
  // The current split, kept up to date by every screen that changes it (plan editor, + Add Exercises,
  // Workout Splits), so this tab doesn't fetch it again when it's reopened
  const { activePlan, loading } = usePlan();
  const { currentSession } = useWorkout();
  const { data: libraryCount, revalidate } = useCachedResource(
    user ? cacheKeys.workoutLibraryCount(user.username) : null,
    async () => (await exerciseAPI.list({ size: 1 })).totalElements,
    { staleTime: STALE_MS.user },
  );

  useDeferredFocusEffect(useCallback(() => {
    revalidate();
  }, [revalidate]));

  if (muscle || training) return <Redirect href={{ pathname: "/workout/library", params: { muscle, training } }} />;

  // Today's targets come from the current split and the phone's day, like Today's workout. The backend's
  // /plans/me/today counts days on the server's clock (UTC in Docker), which on a US evening is already
  // tomorrow, so the two screens could show different days.
  const plan = activePlan?.active ? activePlan : null;
  const today = dayOfWeekOf(new Date());
  const targets = plan?.days.find((day) => day.dayOfWeek === today)?.items.map((item) => item.exerciseName || item.muscleGroup) ?? [];
  // A day the split has off says so, with the next day that has exercises
  const next = isRestDay(plan, today) ? nextWorkoutDay(plan, today) : null;
  const targetsText = loading && !activePlan ? "Loading your plan…"
    : targets.length ? targets.join("  ·  ")
    : next ? `Rest day. Next workout: ${dayName(next.dayOfWeek)}${next.label ? ` (${next.label})` : ""}.`
    : "No exercises scheduled for today.";

  function promptSignIn(feature: string) {
    setSignInFeature(feature);
  }

  const libraryCard = (
    <Pressable accessibilityRole="button" onPress={() => router.push("/workout/library")}
      style={({ pressed }) => [s.card, pressed && s.pressed]}>
      <View style={s.libraryIcon}>
        <MaterialCommunityIcons name="dumbbell" size={27} color={themeColors.green} />
      </View>
      <View style={s.cardBody}>
        <Text style={s.cardTitle}>Exercise library</Text>
        <Text style={s.subtitle}>{libraryCount == null ? "Browse exercises" : `${libraryCount} ${libraryCount === 1 ? "exercise" : "exercises"} to explore`}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={themeColors.green} />
    </Pressable>
  );

  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.page} contentContainerStyle={[s.content, currentSession && s.withTracker]}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={s.intro}>
        <View style={s.row}>
          <MainScreenTitle>Workout</MainScreenTitle>
          {user && <Pressable accessibilityRole="button" accessibilityLabel={gym ? `Manage gym: ${gym.name}` : "Manage optional gym connection"}
            onPress={() => router.push("/(tabs)/(workout)/settings/gym")} style={[s.badge, { boxShadow: dark ? "0px 0px 12px rgba(255, 255, 255, 0.16)" : "0px 2px 12px rgba(0, 0, 0, 0.12)" }]}>
            <Text style={[s.badgeText, s.gymBadgeText]}>{gym?.name ?? "Independent training"}</Text>
          </Pressable>}
        </View>
        <Text style={[s.subtitle, s.introSubtitle]}>A little progress, every session.</Text>
      </View>

      <View style={s.hero}>
        <Text style={s.eyebrow}>TODAY’S TARGETS</Text>
        <Text style={s.heroTitle}>A little stronger today.</Text>
        <Text style={s.heroDetail} numberOfLines={2}>
          {targetsText}
        </Text>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/workout-session")}
            style={({ pressed }) => [s.start, pressed && s.pressed]}>
            <Text style={s.startText}>{live ? "Resume workout" : "Start workout"}</Text>
            <MaterialCommunityIcons name="arrow-right" size={23} color={themeColors.onPrimary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Start workout with Matt"
            onPress={() => router.push({ pathname: "/workout-session", params: { coach: "matt" } })}
            style={({ pressed }) => [s.matt, pressed && s.pressed]}>
            <MattAvatar size={32} />
          </Pressable>
        </View>
      </View>

      {user ? <WeeklyWorkoutGoal libraryCard={libraryCard} /> : (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Set your weekly workout goal"
            onPress={() => promptSignIn("set and track your weekly workout goal")}
            style={({ pressed }) => [s.card, pressed && s.pressed]}>
            <View style={s.cardBody}>
              <Text style={s.cardTitle}>Your weekly goal</Text>
              <Text style={s.subtitle}>Choose your pace and build a weekly streak.</Text>
            </View>
            <Text style={s.badgeText}>Set goal</Text>
          </Pressable>
          {libraryCard}
          <Pressable accessibilityRole="button" accessibilityLabel="Better together, add a friend"
            onPress={() => promptSignIn("add friends and follow each other’s weekly goals")}
            style={({ pressed }) => [s.card, pressed && s.pressed]}>
            <View style={s.cardBody}>
              <Text style={s.cardTitle}>Better together</Text>
              <Text style={s.subtitle}>Follow each other’s weekly goals.</Text>
            </View>
            <MaterialCommunityIcons name="plus" size={25} color={themeColors.green} />
          </Pressable>
        </>
      )}

      <Pressable accessibilityRole="button" accessibilityLabel="Open weekly workout plan"
        style={s.planLink} onPress={() => router.push("/settings/plan")}>
        <Text style={s.badgeText}>A good week starts with a plan.</Text>
        <MaterialCommunityIcons name="arrow-top-right" size={20} color={themeColors.green} />
      </Pressable>
      {!user && signInFeature && (
        <WorkoutSheet title="Log in or sign up"
          subtitle={`Log in or create an account to ${signInFeature}.`}
          close={() => setSignInFeature(undefined)}>
          <View style={s.signInActions}>
            <WorkoutSheetButton label="Log in / Sign up" onPress={() => {
              setSignInFeature(undefined);
              router.push("/login");
            }} />
            <Pressable accessibilityRole="button" onPress={() => setSignInFeature(undefined)}
              style={s.dismissSignIn}>
              <Text style={s.badgeText}>Not now</Text>
            </Pressable>
          </View>
        </WorkoutSheet>
      )}
    </ScrollView>
  );
}

const createS = (themeColors: AppColors) => (StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  signInActions: { gap: 8, marginTop: 24 },
  dismissSignIn: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingTop: 18, gap: 16 },
  withTracker: { paddingBottom: 440 },
  intro: { gap: 6, marginBottom: 5 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  title: { color: themeColors.forest, fontSize: 34, fontWeight: "800", letterSpacing: -1 },
  badge: { backgroundColor: themeColors.pale, borderRadius: 24, paddingHorizontal: 14, minHeight: 44, justifyContent: "center" },
  gymBadgeText: { color: themeColors.onPale },
  badgeText: { color: themeColors.green, fontWeight: "700", flexShrink: 1 },
  subtitle: { color: themeColors.muted, fontSize: 14, lineHeight: 20 },
  introSubtitle: { textAlign: "left", alignSelf: "flex-start" },
  hero: { padding: 20, borderRadius: 22, borderWidth: 1, borderColor: themeColors.cardOutline, backgroundColor: themeColors.hero, gap: 9 },
  eyebrow: { color: themeColors.green, fontWeight: "700", fontSize: 11, letterSpacing: 0.5 },
  heroTitle: { color: themeColors.onHero, fontSize: 24, fontWeight: "700", letterSpacing: -0.4 },
  heroDetail: { color: themeColors.heroMuted, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  start: { flex: 1, backgroundColor: themeColors.primary, minHeight: 52, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  startText: { color: themeColors.onPrimary, fontSize: 16, fontWeight: "800", flex: 1, textAlign: "center" },
  matt: { width: 52, minHeight: 52, backgroundColor: themeColors.paper, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, minHeight: 88, borderRadius: 22, borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.paper },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: "700", color: themeColors.forest },
  libraryIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
  planLink: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pressed: { opacity: 0.78 },
}));
