import { useSplitPaths } from "@/components/navigation/split-navigation-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useAppColors, useDisplay, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import PlanEditor from "@/components/workout/PlanEditor";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { unreachableKind } from "@/services/backendStatus";
import { cacheKeys, fetchSplits } from "@/services/cachedResources";
import type { SplitList, WorkoutPlanResponse } from "@/services/planAPI";
import { updateCached } from "@/services/resourceCache";

/**
 * The plan of one split, current or not, opened by its list icon on the Workout Splits page. It's the
 * same editor as Settings > Workout plan, which always opens the current split.
 */
export default function SplitPlan() {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const { dark } = useDisplay();
  const router = useRouter();
  const splitPaths = useSplitPaths();
  const focused = useIsFocused();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const key = user ? cacheKeys.user(user.username, "splits") : null;
  const { data, error, refresh } = useCachedResource(key, fetchSplits);
  // The editor saves the whole week over what the server has, so it never opens from the saved copy:
  // that could undo a change made since (Sync on Today's workout, or another phone)
  const [checked, setChecked] = useState(false);
  const check = useCallback(async () => {
    setChecked(false);
    await refresh();
    setChecked(true);
  }, [refresh]);
  useEffect(() => { void check(); }, [check]);

  // The list shows a new name or day name as soon as Back returns to it
  const save = useCallback((saved: WorkoutPlanResponse) => {
    if (!key) return;
    updateCached<SplitList>(key, (list) => ({
      ...list, splits: list.splits.map((split) => (split.id === saved.id ? saved : split)),
    }));
  }, [key]);

  const split = data?.splits.find((item) => String(item.id) === id);
  if (checked && !error && split) return <PlanEditor key={split.id} savedSplit={split} onSaved={save} />;

  const kind = unreachableKind(error);
  // The header matches the editor's, so nothing jumps when the editor takes over
  return (
    <View style={s.page}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={s.back}
          onPress={() => router.canGoBack() ? router.back() : router.replace(splitPaths.list)}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        <View style={s.headerCopy}>
          <Text accessibilityRole="header" style={s.title}>Workout Plan</Text>
        </View>
      </View>
      <Text style={s.status}>{checked ? "Not loaded" : "Loading…"}</Text>
      <View style={s.content}>
        {!checked ? <ActivityIndicator accessibilityLabel="Loading this split" size="large" color={c.green} />
          : error ? <>
            <Text accessibilityRole="alert" style={s.message}>
              Couldn’t load this split. {kind ? UNREACHABLE_COPY[kind].short : "Try again."}
            </Text>
            <Pressable accessibilityRole="button" style={s.retry} onPress={() => void check()}>
              <Text style={s.retryText}>Try again</Text>
            </Pressable>
          </> : <Text accessibilityRole="alert" style={s.message}>This split was deleted. Go back to see the ones you have.</Text>}
      </View>
    </View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 18 },
  back: {
    minWidth: 30, minHeight: 44, alignItems: "flex-start", justifyContent: "center",
  },
  headerCopy: { flex: 1, gap: 3 },
  title: { fontSize: 29, fontWeight: "800", color: c.forest },
  status: { fontSize: 13, lineHeight: 19, color: c.muted, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8 },
  content: { flex: 1, justifyContent: "center", gap: 14, paddingHorizontal: 20 },
  message: { color: c.muted, fontSize: 15, textAlign: "center" },
  retry: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: c.pale },
  retryText: { color: c.green, fontWeight: "700" },
});
