import { useSplitPaths } from "@/components/navigation/split-navigation-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { useAppColors, useDisplay, useThemedStyles } from "@/contexts/DisplayContext";
import type { AppColors } from "@/constants/displayTheme";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { unreachableKind } from "@/services/backendStatus";
import { cacheKeys, fetchSplits } from "@/services/cachedResources";
import { planAPI, type SplitList, type WorkoutPlanResponse } from "@/services/planAPI";
import { isPlanGone } from "@/services/planErrors";
import { updateCached } from "@/services/resourceCache";
import { splitDayLabels } from "@/utils/splitDays";

// The hollow circle of a split that isn't the current one (the tab bar's inactive grey)
// How much of a split's box the list icon takes on the right. Remove mode leaves it empty, so the
// names keep their width and the boxes their height.
const PLAN_BUTTON_WIDTH = 52;
// The limit notice: on screen this long, fading out over the last part
const NOTICE_MS = 3000;
const NOTICE_FADE_MS = 400;

// What to say when a request fails: the unreachable wording when the server can't be reached
function failure(error: unknown, otherwise: string) {
  const kind = unreachableKind(error);
  return kind ? UNREACHABLE_COPY[kind].short : otherwise;
}

/**
 * The member's saved splits (weekly plans), up to 10: a green dot on the current one, a grey hollow
 * circle on the others. Tapping another asks, then switches to it: today and the days after use it,
 * earlier days keep theirs. The list icon on the right opens that split's plan. + opens the split
 * picker; the trash icon turns on remove mode, where splits are ticked and deleted together (no
 * circles or list icons then). Opened from Settings and from Today's workout's swap icon, so Back
 * returns to either.
 * Everything is on the backend, so nothing changes without a connection.
 */
export default function WorkoutSplits() {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const { dark } = useDisplay();
  const router = useRouter();
  const splitPaths = useSplitPaths();
  const focused = useIsFocused();
  const { user } = useAuth();
  const { refreshActivePlan, refreshTodayPlan } = usePlan();
  const key = user ? cacheKeys.user(user.username, "splits") : null;
  // Stale at once: every visit fetches (showing the saved list meanwhile), so a split added,
  // switched or deleted on another phone shows up, and so does a split finalized in the picker
  const splits = useCachedResource(key, fetchSplits, { staleTime: 0 });
  const { revalidate, refresh } = splits;
  useFocusEffect(useCallback(() => { revalidate(); }, [revalidate]));

  const [removing, setRemoving] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [busy, setBusy] = useState<{ switching: number } | "deleting" | null>(null);
  const [error, setError] = useState("");
  // Keyed by a count, so tapping + again restarts the notice's three seconds
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null);

  const list = splits.data;
  const saved = list?.splits ?? [];
  const limit = list?.limit ?? 10;
  const full = saved.length >= limit;
  // Remove mode ends by itself when the last split goes (deleted here or on another phone)
  const removeMode = removing && saved.length > 0;
  const chosen = saved.filter((split) => ticked.includes(split.id));

  function add() {
    if (removeMode || busy || !list) return;
    // Greyed at the limit, but a tap says why rather than doing nothing
    if (full) {
      setNotice((current) => ({ id: (current?.id ?? 0) + 1, text: `${limit} of ${limit} splits. Remove one to add more.` }));
      return;
    }
    router.push(splitPaths.new);
  }

  function toggleRemoving() {
    if (busy) return;
    setRemoving(!removeMode);
    setTicked([]);
    setError("");
  }

  function pressSplit(split: WorkoutPlanResponse) {
    if (busy) return;
    if (removeMode) {
      setTicked((ids) => ids.includes(split.id) ? ids.filter((id) => id !== split.id) : [...ids, split.id]);
      return;
    }
    if (split.active) return;
    Alert.alert(`Switch to ${split.name}?`, "Today and the days after will use it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Switch", onPress: () => void switchTo(split) },
    ]);
  }

  async function switchTo(split: WorkoutPlanResponse) {
    if (busy || !key) return;
    setBusy({ switching: split.id });
    setError("");
    try {
      await planAPI.activatePlan(split.id);
    } catch (failed) {
      setError(isPlanGone(failed) ? `${split.name} was deleted on another device.`
        : failure(failed, "Couldn’t switch splits. Try again."));
      setBusy(null);
      void refresh();
      return;
    }
    // The dot moves at once, and the week sees the switch; the refresh brings the server's own copy
    updateCached<SplitList>(key, (data) => ({
      ...data,
      splits: data.splits.map((item) => ({ ...item, active: item.id === split.id })),
      switches: [...data.switches, {
        fromPlanId: data.splits.find((item) => item.active)?.id ?? null, toPlanId: split.id, at: new Date().toISOString(),
      }],
    }));
    await Promise.allSettled([refresh(), refreshActivePlan(), refreshTodayPlan()]);
    setBusy(null);
  }

  function confirmDelete() {
    if (!chosen.length || busy) return;
    const current = chosen.find((split) => split.active);
    Alert.alert(chosen.length === 1 ? `Delete ${chosen[0].name}?` : `Delete ${chosen.length} splits?`, [
      current && `${current.name} is your current split, so your week will have no split until you pick or add one.`,
      "Workouts you’ve started or logged keep their exercises and sets.",
    ].filter(Boolean).join(" "), [
      { text: "Dismiss", style: "cancel" },
      { text: "Confirm", style: "destructive", onPress: () => void deleteSplits(chosen) },
    ]);
  }

  async function deleteSplits(targets: WorkoutPlanResponse[]) {
    if (busy || !key) return;
    setBusy("deleting");
    setError("");
    const deleted: WorkoutPlanResponse[] = [];
    const failed: number[] = [];
    let firstFailure: unknown;
    // One at a time: if the connection drops, the ones before stay deleted and the rest stay ticked
    for (const split of targets) {
      try {
        await planAPI.deletePlan(split.id);
        deleted.push(split);
      } catch (failedDelete) {
        // Already deleted on another phone: that's done too
        if (isPlanGone(failedDelete)) deleted.push(split);
        else {
          failed.push(split.id);
          firstFailure ??= failedDelete;
        }
      }
    }
    const at = new Date().toISOString();
    updateCached<SplitList>(key, (data) => ({
      ...data,
      splits: data.splits.filter((item) => !deleted.some((split) => split.id === item.id)),
      // Deleting the current split leaves none, from now on
      switches: [...data.switches, ...deleted.filter((split) => split.active)
        .map((split) => ({ fromPlanId: split.id, toPlanId: null, at }))],
    }));
    setTicked(failed);
    if (failed.length) {
      setError(`Couldn’t delete ${failed.length === 1 ? "1 split" : `${failed.length} splits`}. ${failure(firstFailure, "Try again.")}`);
    } else {
      setRemoving(false);
    }
    setBusy(null);
    await Promise.allSettled([
      refresh(),
      ...(deleted.some((split) => split.active) ? [refreshActivePlan(), refreshTodayPlan()] : []),
    ]);
  }

  return (
    <View style={s.page}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={s.back}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
        </Pressable>
        <Text accessibilityRole="header" style={s.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          Workout Splits
        </Text>
        {/* Greyed at the limit and in remove mode, but still tappable (no disabled prop, which would
            override accessibilityState): at the limit a tap says why, otherwise add() ignores it */}
        <Pressable accessibilityRole="button" accessibilityLabel="Add a split"
          accessibilityHint={full ? `You have ${limit} splits. Delete one to add another.` : "Opens the split picker"}
          accessibilityState={{ disabled: full || removeMode || !list || !!busy }} onPress={add}
          style={({ pressed }) => [s.iconButton, (full || removeMode || !list) && s.dim, pressed && s.pressed]}>
          <MaterialCommunityIcons name="plus" size={24} color={c.green} />
        </Pressable>
        {saved.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={removeMode ? "Stop removing splits" : "Remove splits"}
            accessibilityState={{ selected: removeMode, disabled: !!busy }} disabled={!!busy} onPress={toggleRemoving}
            style={({ pressed }) => [s.iconButton, removeMode && s.iconButtonOn, pressed && s.pressed]}>
            <MaterialCommunityIcons name="trash-can-outline" size={24} color={removeMode ? c.onPrimary : c.green} />
          </Pressable>
        )}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.content}>
        {splits.loading ? <ActivityIndicator accessibilityLabel="Loading your splits" color={c.green} />
          : !list ? (
            <View style={s.notice}>
              <Text style={s.detail}>Couldn’t load your splits. {failure(splits.error, "Try again.")}</Text>
              <Pressable accessibilityRole="button" style={s.retry} onPress={() => void refresh()}>
                <Text style={s.retryText}>{splits.refreshing ? "Trying again…" : "Try again"}</Text>
              </Pressable>
            </View>
          ) : !saved.length ? <Text style={s.empty}>No splits yet. Tap + to add one.</Text>
          : <>
            {/* Two lines each, so the boxes don't move when the trash icon is tapped */}
            <Text style={s.detail}>{removeMode ? "Tick the splits you want to delete, then tap Delete split drafts at the bottom."
              : "The green dot marks your current split. Tap another one to switch to it."}</Text>
            {saved.map((split) => (
              <SplitRow key={split.id} split={split} removing={removeMode} ticked={ticked.includes(split.id)}
                switching={typeof busy === "object" && busy?.switching === split.id} disabled={!!busy}
                onPress={() => pressSplit(split)}
                onOpenPlan={() => router.push({ pathname: splitPaths.plan, params: { id: String(split.id) } })} />
            ))}
          </>}
        {!!list && !!splits.error && <Text style={s.detail}>Showing your saved list. {failure(splits.error, "Couldn’t refresh it.")}</Text>}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      </ScrollView>
      {saved.length > 0 && (
        <View style={s.footer}>
          {removeMode ? (
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !chosen.length || !!busy }}
              disabled={!chosen.length || !!busy} onPress={confirmDelete}
              style={[s.deleteButton, (!chosen.length || !!busy) && s.deleteDisabled]}>
              {busy === "deleting" ? <ActivityIndicator accessibilityLabel="Deleting splits" color={c.error} />
                : <Text style={s.deleteText}>{chosen.length ? `Delete split drafts (${chosen.length})` : "Delete split drafts"}</Text>}
            </Pressable>
          ) : (
            <Text style={s.count}>{full ? `${limit} of ${limit} splits. Delete one to add another.` : `${saved.length} of ${limit} splits`}</Text>
          )}
        </View>
      )}
      {notice && <LimitNotice key={notice.id} text={notice.text} onDone={() => setNotice(null)} />}
    </View>
  );
}

// One split: its circle, its name with the day names the member gave it, and the icon that opens its
// plan. In remove mode a tick box takes the circle's place and the icon goes. The icon sits beside
// the main button, not inside it: VoiceOver can't reach a button within a button.
function SplitRow({ split, removing, ticked, switching, disabled, onPress, onOpenPlan }: {
  split: WorkoutPlanResponse;
  removing: boolean;
  ticked: boolean;
  switching: boolean;
  disabled: boolean;
  onPress: () => void;
  onOpenPlan: () => void;
}) {
  const c = useAppColors();
  const s = useThemedStyles(createStyles);
  const labels = splitDayLabels(split);
  return (
    <View style={[s.row, ticked && s.rowTicked]}>
      <Pressable accessibilityRole={removing ? "checkbox" : "button"}
        accessibilityLabel={[split.name, split.active && "current split", labels].filter(Boolean).join(", ")}
        accessibilityHint={!removing && !split.active ? "Asks before switching to this split" : undefined}
        accessibilityState={removing ? { checked: ticked, disabled } : { selected: split.active, disabled }}
        disabled={disabled} onPress={onPress}
        style={({ pressed }) => [s.rowMain, removing && s.rowMainRemoving, pressed && s.pressed]}>
        <View style={s.markSlot}>
          {removing ? (
            <MaterialCommunityIcons name={ticked ? "checkbox-marked" : "checkbox-blank-outline"} size={24}
              color={ticked ? c.green : c.muted} />
          ) : switching ? <ActivityIndicator size="small" color={c.green} />
            : <View testID={split.active ? "current-circle" : "hollow-circle"} style={[s.circle, split.active && s.circleCurrent]} />}
        </View>
        <View style={s.rowCopy}>
          <Text style={s.rowName} numberOfLines={2}>{split.name}</Text>
          {!!labels && <Text style={s.rowLabels} numberOfLines={2}>{labels}</Text>}
        </View>
      </Pressable>
      {!removing && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open the plan of ${split.name}`}
          accessibilityState={{ disabled }} disabled={disabled} onPress={onOpenPlan}
          style={({ pressed }) => [s.planButton, pressed && s.pressed]}>
          <MaterialCommunityIcons name="list-box-outline" size={24} color={c.green} />
        </Pressable>
      )}
    </View>
  );
}

// "10 of 10 splits. Remove one to add more." at the bottom, fading out after three seconds
function LimitNotice({ text, onDone }: { text: string; onDone: () => void }) {
  const s = useThemedStyles(createStyles);
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
    // With Reduce Motion on, it just disappears
    if (!reduceMotion) opacity.value = withDelay(NOTICE_MS - NOTICE_FADE_MS, withTiming(0, { duration: NOTICE_FADE_MS }));
    const timer = setTimeout(() => done.current(), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [text, reduceMotion, opacity]);
  return (
    <Animated.View pointerEvents="none" style={[s.limitNotice, style]}>
      <Text style={s.limitNoticeText}>{text}</Text>
    </Animated.View>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  back: { minWidth: 30, minHeight: 44, justifyContent: "center" },
  title: { flex: 1, fontSize: 29, fontWeight: "800", color: c.forest },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: c.pale },
  iconButtonOn: { backgroundColor: c.lime, borderWidth: 2, borderColor: c.green },
  dim: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  content: { paddingHorizontal: 20, paddingTop: 10, gap: 20, paddingBottom: 20 },
  detail: { color: c.muted, fontSize: 15, lineHeight: 21 },
  empty: { color: c.forest, fontSize: 16, fontWeight: "700", textAlign: "center", paddingVertical: 24 },
  notice: { gap: 10 },
  retry: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: c.pale },
  retryText: { color: c.green, fontWeight: "700" },
  error: { color: c.error },
  row: {
    flexDirection: "row", minHeight: 64,
    borderRadius: 21, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper,
  },
  rowTicked: { borderColor: c.green, backgroundColor: c.pale },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingVertical: 12 },
  rowMainRemoving: { paddingRight: PLAN_BUTTON_WIDTH },
  // As wide as the tick box, so the names don't move when remove mode swaps one for the other
  markSlot: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  circle: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: c.outline },
  circleCurrent: { borderColor: c.green, backgroundColor: c.green },
  planButton: { width: PLAN_BUTTON_WIDTH, alignItems: "center", justifyContent: "center" },
  rowCopy: { flex: 1, gap: 4 },
  rowName: { fontSize: 16, fontWeight: "700", color: c.forest },
  rowLabels: { fontSize: 13, lineHeight: 19, color: c.muted },
  footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderColor: c.line, backgroundColor: "transparent" },
  count: { textAlign: "center", fontSize: 13, color: c.muted },
  deleteButton: {
    minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 14,
    borderWidth: 1.5, borderColor: c.error, backgroundColor: c.errorFill,
  },
  deleteDisabled: { opacity: 0.4 },
  deleteText: { fontSize: 14, fontWeight: "700", color: c.error },
  limitNotice: {
    position: "absolute", bottom: 72, alignSelf: "center", maxWidth: "88%",
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: c.forest,
  },
  limitNoticeText: { color: c.paper, fontSize: 14, fontWeight: "600", textAlign: "center" },
});
