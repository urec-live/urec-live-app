import { useGuestData } from "@/services/guestWorkouts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { MattAvatar } from "@/components/matt/MattAvatar";
import WeeklyWorkoutGoal from "@/components/WeeklyWorkoutGoal";
import WorkoutMuscleShare from "@/components/workout/workout-muscle-share";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { usePlan } from "@/contexts/PlanContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, STALE_MS } from "@/services/cachedResources";
import { exerciseAPI } from "@/services/exerciseAPI";

export default function WorkoutScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const { muscle, training } = useLocalSearchParams<{ muscle?: string; training?: string }>();
  const { user } = useAuth();
  const local = useGuestData(!user);
  const { gym } = useGym();
  const { todayPlan, loading, refreshTodayPlan } = usePlan();
  const { currentSession } = useWorkout();
  const { data: libraryCount, revalidate } = useCachedResource(
    user ? cacheKeys.workoutLibraryCount(user.username) : null,
    async () => (await exerciseAPI.list({ size: 1 })).totalElements,
    { staleTime: STALE_MS.user },
  );

  useFocusEffect(useCallback(() => {
    void refreshTodayPlan();
    revalidate();
  }, [refreshTodayPlan, revalidate]));

  if (muscle || training) return <Redirect href={{ pathname: "/workout/library", params: { muscle, training } }} />;

  const targets = todayPlan?.items.map((item) => item.exerciseName || item.muscleGroup) ?? [];

  const libraryCard = (
    <Pressable accessibilityRole="button" onPress={() => router.push("/workout/library")}
      style={({ pressed }) => [s.card, pressed && s.pressed]}>
      <View style={s.libraryIcon}>
        <MaterialCommunityIcons name="dumbbell" size={27} color={c.green} />
      </View>
      <View style={s.cardBody}>
        <Text style={s.cardTitle}>Exercise library</Text>
        <Text style={s.subtitle}>{libraryCount == null ? "Browse exercises" : `${libraryCount} ${libraryCount === 1 ? "exercise" : "exercises"} to explore`}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={c.green} />
    </Pressable>
  );

  return (
    <ScrollView style={s.page} contentContainerStyle={[s.content, currentSession && s.withTracker]}>
      {focused && <StatusBar style="dark" />}
      <View style={s.hero}>
        <View style={s.heroHeader}>
          <Text style={s.eyebrow}>TODAY’S TARGETS</Text>
          {user && <Pressable accessibilityRole="button" accessibilityLabel={gym ? `Manage gym: ${gym.name}` : "Manage optional gym connection"}
            onPress={() => router.push("/settings/gym")} style={s.badge}>
            <Text numberOfLines={1} style={s.badgeText}>{gym?.name ?? "Independent training"}</Text>
          </Pressable>}
        </View>
        <Text style={s.heroTitle}>A little stronger today.</Text>
        <Text style={s.heroDetail} numberOfLines={2}>
          {loading && !todayPlan ? "Loading your plan…" : targets.length ? targets.join("  ·  ") : "No exercises scheduled for today."}
        </Text>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/workout-session")}
            style={({ pressed }) => [s.start, pressed && s.pressed]}>
            <Text style={s.startText}>{!user && local.draft ? "Resume workout" : "Start workout"}</Text>
            <MaterialCommunityIcons name="arrow-right" size={23} color={c.forest} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Start workout with Matt"
            onPress={() => router.push({ pathname: "/workout-session", params: { coach: "matt" } })}
            style={({ pressed }) => [s.matt, pressed && s.pressed]}>
            <MattAvatar size={32} />
          </Pressable>
        </View>
      </View>

      <WorkoutMuscleShare key={user?.username ?? "guest-workout"} username={user?.username} />

      {user ? <WeeklyWorkoutGoal libraryCard={libraryCard} /> : libraryCard}

      <Pressable accessibilityRole="button" accessibilityLabel="Open weekly workout plan"
        style={s.planLink} onPress={() => router.push("/settings/plan")}>
        <Text style={s.badgeText}>A good week starts with a plan.</Text>
        <MaterialCommunityIcons name="arrow-top-right" size={20} color={c.green} />
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  content: { padding: 20, paddingTop: 18, gap: 16 },
  withTracker: { paddingBottom: 440 },
  heroHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  badge: { backgroundColor: c.pale, borderRadius: 24, paddingHorizontal: 14, minHeight: 44, justifyContent: "center", flexShrink: 1 },
  badgeText: { color: c.green, fontWeight: "700", flexShrink: 1 },
  subtitle: { color: c.muted, fontSize: 14, lineHeight: 20 },
  hero: { padding: 20, borderRadius: 22, backgroundColor: c.forest, gap: 9 },
  eyebrow: { color: c.lime, fontWeight: "700", fontSize: 11, letterSpacing: 0.5 },
  heroTitle: { color: c.paper, fontSize: 24, fontWeight: "700", letterSpacing: -0.4 },
  heroDetail: { color: "#D0E1D7", fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  start: { flex: 1, backgroundColor: c.lime, minHeight: 52, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  startText: { color: c.forest, fontSize: 16, fontWeight: "800", flex: 1, textAlign: "center" },
  matt: { width: 52, minHeight: 52, backgroundColor: c.pale, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, minHeight: 88, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: "700", color: c.forest },
  libraryIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: c.pale, alignItems: "center", justifyContent: "center" },
  planLink: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pressed: { opacity: 0.78 },
});
