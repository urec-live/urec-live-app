import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import GuestSignIn from "@/components/GuestSignIn";
import { GuestBackupStatus } from "@/components/profile/GuestBackup";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import BadgeGrid from "@/components/BadgeGrid";
import StreakCalendar from "@/components/StreakCalendar";
import { ProfileGroup, ProfilePage, ProfileRow } from "@/components/profile/ProfilePage";

import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import { useBodyMeasurements } from "@/hooks/useBodyMeasurements";
import { useWeeklyWorkoutGoal } from "@/hooks/useWeeklyWorkoutGoal";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { calendarDate } from "@/utils/historyCalendar";

export default function Profile() {
  const { user } = useAuth();
  const router = useRouter();
  if (!user) return (
    <ProfilePage branded title="Profile">
      <GuestSignIn embedded title="Saved on this device"
        description="Deleting the app or losing this device can erase your local workouts. Create an account to back them up." />
      <ProfileGroup title="Your progress">
        <ProfileRow icon="chart-line" title="Training progress" description="Sessions, volume and personal records"
          onPress={() => router.push("/profile/training-progress")} />
        <ProfileRow icon="calendar-check-outline" title="Workout plan" description="Set your weekly workout schedule"
          onPress={() => router.push("/settings/plan")} />
      </ProfileGroup>
    </ProfilePage>
  );
  return <MemberProfile />;
}

function MemberProfile() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { user } = useAuth();
  const { activePlan } = usePlan();
  const { data: profile, error, refresh } = useMemberProfile(user?.username);
  const goal = useWeeklyWorkoutGoal(user?.username);
  const streakReady = !!goal.targets && !!goal.data;
  const { data: measurements } = useBodyMeasurements(user?.username);
  const latest = measurements?.weightHistory?.at(-1);
  const weightSummary = latest
    ? `${latest.weightKg.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg · Latest ${calendarDate(latest.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
    : "View your weight history";

  return (
    <ProfilePage branded title="Profile" action={
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" style={styles.settings}
        onPress={() => router.push("/profile/settings")}>
        <MaterialCommunityIcons name="cog-outline" size={23} color={themeColors.green} />
      </Pressable>
    }>
      <View style={styles.identity}>
        <Text style={styles.username}>{user?.username || "User"}</Text>
        {!!user?.email && <Text style={styles.email}>{user.email}</Text>}
      </View>
      {user && <GuestBackupStatus owner={user.username} />}
      <View style={styles.streak}>
        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.count}>{streakReady ? goal.currentStreak : "—"}</Text>
            <Text style={styles.metricLabel}>Weekly goal streak</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metric}>
            <Text style={styles.count}>{streakReady ? goal.bestStreak : "—"}</Text>
            <Text style={styles.metricLabel}>Best weekly streak</Text>
          </View>
        </View>
        {streakReady && (
          <Text style={styles.metricLabel}>{goal.days} of {goal.target} workout {goal.target === 1 ? "day" : "days"} this week</Text>
        )}
        {!streakReady && (goal.targetError || !!goal.error) && (
          <Pressable accessibilityRole="button" onPress={() => { void goal.reloadTargets(); void goal.refresh(); }}>
            <Text style={styles.metricLabel}>Couldn’t load weekly streaks. Try again</Text>
          </Pressable>
        )}
        {profile && <StreakCalendar workoutDates={profile.calendarDates} />}
      </View>
      {!!error && !profile && (
        <Pressable accessibilityRole="button" onPress={refresh}>
          <Text style={styles.email}>Couldn’t load profile activity. Try again</Text>
        </Pressable>
      )}
      <ProfileGroup title="Your Progress">
        <ProfileRow icon="ruler-square" title="Body measurements" description="Weight and height" separator
          onPress={() => router.push("/profile/body-measurements")} />
        <ProfileRow icon="chart-line" title="Weight progress" description={weightSummary} separator
          onPress={() => router.push("/profile/weight-progress")} />
        <ProfileRow icon="dumbbell" title="Training progress" description="Sessions, volume and personal records" separator
          onPress={() => router.push("/profile/training-progress")} />
        <ProfileRow icon="calendar-check-outline" title="Workout plan" description={activePlan?.name ?? "Set your weekly workout schedule"}
          onPress={() => router.push("/settings/plan")} />
      </ProfileGroup>
      {profile && <BadgeGrid earned={profile.badges} compact />}
    </ProfilePage>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  settings: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: themeColors.pale },
  identity: { gap: 6 },
  username: { fontSize: 24, fontWeight: "800", color: themeColors.forest },
  email: { fontSize: 13, color: themeColors.muted },
  streak: { borderWidth: 1, borderColor: themeColors.cardOutline, backgroundColor: themeColors.hero, borderRadius: 21, padding: 20, gap: 16 },
  metrics: { flexDirection: "row", alignItems: "center", gap: 22 },
  metric: { flex: 1, gap: 5 },
  count: { color: themeColors.amber, fontSize: 31, fontWeight: "800", fontVariant: ["tabular-nums"] },
  metricLabel: { color: themeColors.muted, fontSize: 13, fontWeight: "500" },
  divider: { width: 1, alignSelf: "stretch", marginVertical: 3, backgroundColor: themeColors.muted },
}));
