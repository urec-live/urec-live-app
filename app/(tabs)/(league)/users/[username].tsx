import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { socialAPI, PublicProfileResponse } from "@/services/socialAPI";
import { planAPI, WorkoutPlanResponse } from "@/services/planAPI";
import { isSplitLimit } from "@/services/planErrors";
import { usePlan } from "@/contexts/PlanContext";
import { useAuth } from "@/contexts/AuthContext";

export default function PublicProfile() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const { refreshActivePlan } = usePlan();
  const { user: currentUser } = useAuth();

  const [profile, setProfile] = useState<PublicProfileResponse | null>(null);
  const [publicPlans, setPublicPlans] = useState<WorkoutPlanResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!username) return;
    const load = async () => {
      try {
        const [profileData, plansData] = await Promise.all([
          socialAPI.getPublicProfile(username),
          planAPI.getPublicPlans(username).catch(() => [] as WorkoutPlanResponse[]),
        ]);
        setProfile(profileData);
        setPublicPlans(plansData);
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [username]);

  const handleCopyPlan = async (planId: number, planName: string) => {
    try {
      await planAPI.copyPlan(planId);
      await refreshActivePlan();
      Alert.alert("Plan Copied", `"${planName}" has been added to your Workout Splits.`);
    } catch (error) {
      Alert.alert("Error", isSplitLimit(error)
        ? "You already have 10 workout splits. Delete one on the Workout Splits page to copy this plan."
        : "Could not copy plan. Please try again.");
    }
  };

  return (
    <LinearGradient colors={themeColors.canvasGradient} style={{ flex: 1 }}>
      {/* Header */}
      <View style={styles.navHeader}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={themeColors.forest} />
        </Pressable>
        <Text style={styles.navTitle}>{username}</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={themeColors.green} />
        </View>
      ) : notFound ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="lock-outline" size={48} color={themeColors.line} />
          <Text style={styles.notFoundTitle}>Profile is private</Text>
          <Text style={styles.notFoundSub}>This profile is private or does not exist.</Text>
        </View>
      ) : profile ? (
        <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content}>
          {/* User header */}
          <View style={styles.userSection}>
            <MaterialCommunityIcons name="account-circle" size={64} color={themeColors.green} />
            <Text style={styles.username}>{profile.username}</Text>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            {currentUser && currentUser.username !== username && (
              <Pressable
                style={styles.messageBtn}
                onPress={() => router.push(`/chat/dm/${username}` as any)}
              >
                <MaterialCommunityIcons name="chat-outline" size={16} color={themeColors.onPrimary} />
                <Text style={styles.messageBtnText}>Message</Text>
              </Pressable>
            )}
          </View>

          {/* Streak stats */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <MaterialCommunityIcons name="fire" size={22} color="#FF6B35" />
              <Text style={styles.statValue}>{profile.currentStreak}</Text>
              <Text style={styles.statLabel}>Current Streak</Text>
            </View>
            <View style={styles.statCard}>
              <MaterialCommunityIcons name="trophy" size={22} color="#FFB800" />
              <Text style={styles.statValue}>{profile.longestStreak}</Text>
              <Text style={styles.statLabel}>Best Streak</Text>
            </View>
          </View>

          {/* Recent muscle groups */}
          {profile.recentMuscleGroups.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recent Training</Text>
              <View style={styles.chipRow}>
                {profile.recentMuscleGroups.map(group => (
                  <View key={group} style={styles.chip}>
                    <Text style={styles.chipText}>{group}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Top PRs */}
          {profile.topPRs.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Personal Records</Text>
              <View style={styles.prContainer}>
                {profile.topPRs.map(pr => (
                  <View key={pr.exerciseName} style={styles.prRow}>
                    <Text style={styles.prExercise}>{pr.exerciseName}</Text>
                    <Text style={styles.prWeight}>{pr.maxWeightLbs} lbs</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Public plans */}
          {publicPlans.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Shared Plans</Text>
              {publicPlans.map(plan => (
                <View key={plan.id} style={styles.planRow}>
                  <View style={styles.planInfo}>
                    <MaterialCommunityIcons name="calendar-check" size={20} color={themeColors.green} />
                    <Text style={styles.planName}>{plan.name}</Text>
                  </View>
                  <Pressable
                    style={styles.copyBtn}
                    onPress={() => handleCopyPlan(plan.id, plan.name)}
                  >
                    <MaterialCommunityIcons name="content-copy" size={16} color={themeColors.onPrimary} />
                    <Text style={styles.copyBtnText}>Copy</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : null}
    </LinearGradient>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  navHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: themeColors.forest,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 40,
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: themeColors.muted,
  },
  notFoundSub: {
    fontSize: 14,
    color: themeColors.muted,
    textAlign: "center",
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  userSection: {
    alignItems: "center",
    marginBottom: 20,
  },
  username: {
    fontSize: 22,
    fontWeight: "900",
    color: themeColors.forest,
    marginTop: 8,
  },
  bio: {
    fontSize: 14,
    color: themeColors.muted,
    marginTop: 4,
    textAlign: "center",
  },
  messageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: themeColors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 12,
  },
  messageBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.onPrimary,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  statValue: {
    fontSize: 28,
    fontWeight: "900",
    color: themeColors.forest,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: themeColors.muted,
    textAlign: "center",
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    backgroundColor: themeColors.pale,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: themeColors.green,
  },
  prContainer: {
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: themeColors.line,
    overflow: "hidden",
  },
  prRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.canvas,
  },
  prExercise: {
    fontSize: 14,
    fontWeight: "600",
    color: themeColors.forest,
  },
  prWeight: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.green,
  },
  planRow: {
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: themeColors.line,
    marginBottom: 8,
  },
  planInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  planName: {
    fontSize: 15,
    fontWeight: "600",
    color: themeColors.forest,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: themeColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  copyBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: themeColors.onPrimary,
  },
}));
