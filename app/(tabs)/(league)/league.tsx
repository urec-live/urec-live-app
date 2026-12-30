import { MainScreenTitle } from "@/components/MainScreenTitle";
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import GuestSignIn from "@/components/GuestSignIn";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import LeagueCard from "@/components/LeagueCard";

import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, STALE_MS } from "@/services/cachedResources";
import { leagueAPI } from "@/services/leagueAPI";

async function fetchLeague() {
  const [info, board] = await Promise.all([leagueAPI.getMyLeagueInfo(), leagueAPI.getLeaderboard()]);
  return { info, board };
}

function formatVolume(lbs: number): string {
  if (lbs >= 1000) return `${(lbs / 1000).toFixed(1)}K`;
  return String(Math.round(lbs));
}

export default function League() {
  const { user } = useAuth();
  return user ? <LeagueContent /> : <GuestSignIn title="League" cardTitle="Join the competition" description="Sign in to join the league and see your standings." />;
}

function LeagueContent() {
  const { dark } = useDisplay();
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { user } = useAuth();

  // The saved copy shows at once on every visit; a stale one refreshes in the background
  const { data, loading, revalidate } = useCachedResource(
    user ? cacheKeys.user(user.username, "league") : null,
    fetchLeague,
    { staleTime: STALE_MS.user },
  );
  useFocusEffect(
    useCallback(() => {
      revalidate();
    }, [revalidate])
  );
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === "web") return;
      const entry = StatusBar.pushStackEntry({ barStyle: dark ? "light-content" : "dark-content" });
      return () => StatusBar.popStackEntry(entry);
    }, [dark])
  );
  const leagueInfo = data?.info ?? null;
  const leaderboard = data?.board ?? null;

  const noWorkouts = leagueInfo?.weeklyScore === 0;

  return (
    <View style={styles.page}>
      <View style={styles.header}>
        <MainScreenTitle style={{ flex: 1 }}>Leagues</MainScreenTitle>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens the UREC group chat"
          style={({ pressed }) => [styles.chatBtn, pressed && styles.chatPressed]}
          onPress={() => router.push("/chat/community")}
        >
          <MaterialCommunityIcons name="chat-outline" size={21} color={themeColors.green} />
          <Text style={styles.chatLabel}>UREC GC</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={themeColors.green} />
        </View>
      ) : (
        <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <>
              {leagueInfo && <LeagueCard info={leagueInfo} />}

              {noWorkouts && (
                <View style={styles.emptyBanner}>
                  <MaterialCommunityIcons name="dumbbell" size={20} color={themeColors.muted} />
                  <Text style={styles.emptyText}>
                    Log a session this week to join the competition!
                  </Text>
                </View>
              )}

              <Text style={styles.sectionLabel}>
                {leaderboard?.tier ?? "—"} Leaderboard
              </Text>
            </>
          }
          data={leaderboard?.entries ?? []}
          keyExtractor={(_, i) => String(i)}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              style={[styles.row, item.me && styles.rowMe]}
              onPress={() => router.push(`/users/${item.username}` as any)}
            >
              <Text style={[styles.rankNum, item.me && styles.rankNumMe]}>
                #{item.rank}
              </Text>
              <Text style={[styles.rowUsername, item.me && styles.rowUsernameMe]} numberOfLines={1}>
                {item.username}{item.me ? " (you)" : ""}
              </Text>
              <Text style={[styles.rowScore, item.me && styles.rowScoreMe]}>
                {formatVolume(item.weeklyScore)} lbs
              </Text>
            </Pressable>
          )}
          ListFooterComponent={
            leaderboard?.myEntry && !leaderboard.entries.some(e => e.me) ? (
              <View style={styles.myRowSeparator}>
                <Text style={styles.separatorText}>· · ·</Text>
                <View style={[styles.row, styles.rowMe]}>
                  <Text style={[styles.rankNum, styles.rankNumMe]}>
                    #{leaderboard.myEntry.rank}
                  </Text>
                  <Text style={[styles.rowUsername, styles.rowUsernameMe]} numberOfLines={1}>
                    {leaderboard.myEntry.username} (you)
                  </Text>
                  <Text style={[styles.rowScore, styles.rowScoreMe]}>
                    {formatVolume(leaderboard.myEntry.weeklyScore)} lbs
                  </Text>
                </View>
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
  },
  headerTitle: {
    fontSize: 34,
    fontWeight: "800",
    color: themeColors.forest,
    flex: 1,
  },
  chatBtn: {
    flexDirection: "row",
    gap: 7,
    minHeight: 44,
    maxWidth: "48%",
    paddingHorizontal: 13,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: themeColors.pale,
    borderRadius: 22,
  },
  chatPressed: { opacity: 0.7 },
  chatLabel: { flexShrink: 1, fontSize: 14, fontWeight: "700", color: themeColors.onPale },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  emptyBanner: { borderWidth: 1, borderColor: themeColors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: themeColors.pale,
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    color: themeColors.muted,
    fontWeight: "600",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: themeColors.muted,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: themeColors.paper,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  rowMe: {
    borderColor: themeColors.green,
    backgroundColor: themeColors.pale,
  },
  rankNum: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.muted,
    width: 36,
  },
  rankNumMe: {
    color: themeColors.green,
  },
  rowUsername: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: themeColors.forest,
  },
  rowUsernameMe: {
    color: themeColors.green,
  },
  rowScore: {
    fontSize: 14,
    fontWeight: "700",
    color: themeColors.muted,
  },
  rowScoreMe: {
    color: themeColors.green,
  },
  myRowSeparator: {
    alignItems: "center",
    gap: 6,
  },
  separatorText: {
    fontSize: 16,
    color: themeColors.muted,
    letterSpacing: 4,
    marginBottom: 4,
  },
}));
