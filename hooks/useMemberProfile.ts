import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { sessionAPI } from "@/services/sessionAPI";
import { badgeAPI } from "@/services/badgeAPI";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, STALE_MS } from "@/services/cachedResources";

async function fetchProfile() {
  const [stats, prs, badges, calendar] = await Promise.all([
    sessionAPI.getMyStats(),
    sessionAPI.getMyPRs(),
    badgeAPI.getMyBadges(),
    sessionAPI.getCalendar(),
  ]);
  return { stats, prs, badges: badges.earned, calendarDates: calendar.workoutDates };
}

export function useMemberProfile(username?: string) {
  const { data, loading, error, refresh, revalidate } = useCachedResource(
    username ? cacheKeys.user(username, "profile") : null,
    fetchProfile,
    { staleTime: STALE_MS.user },
  );
  useFocusEffect(
    useCallback(() => {
      revalidate();
    }, [revalidate])
  );
  return { data, loading, error, refresh };
}
