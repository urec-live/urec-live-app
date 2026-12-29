import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import { mixColor, type AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useWeeklyWorkoutGoal } from "@/hooks/useWeeklyWorkoutGoal";
import { useAuth } from "@/contexts/AuthContext";
import { workoutFriendsAPI } from "@/services/workoutFriendsAPI";

import { WorkoutSheet, WorkoutSheetButton } from "./workout/WorkoutSheet";
import WorkoutFriends from "./WorkoutFriends";
import { MILESTONE_WEEKS, WEEKLY_TARGETS } from "@/utils/weeklyWorkoutGoal";

export default function WeeklyWorkoutGoal({ editable = true, libraryCard }: { editable?: boolean; libraryCard?: ReactNode }) {
  const { user } = useAuth();
  return user ? <GoalCard key={user.username} username={user.username} editable={editable} libraryCard={libraryCard} /> : libraryCard ?? null;
}

function GoalCard({ username, editable, libraryCard }: { username: string; editable: boolean; libraryCard?: ReactNode }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { data, error, refresh, targets, targetError, reloadTargets, saveTarget: persistTarget,
    days, target, milestoneWeeks, completedDays } = useWeeklyWorkoutGoal(username, !!libraryCard);
  const [draft, setDraft] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const met = days >= target;
  const earned = milestoneWeeks >= MILESTONE_WEEKS;

  async function saveTarget(value: number) {
    if (!targets || saving) return;
    setSaving(true);
    setSettingsError("");
    try {
      await persistTarget(value);
      setDraft(undefined);
      try {
        await workoutFriendsAPI.syncTarget(value);
      } catch {
        setSettingsError("Target saved here. To retry syncing with friends, save it again.");
      }
    } catch {
      setSettingsError("Could not save your workout target. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const workoutLayout = !!libraryCard;
  const card = (
    <View style={[styles.card, workoutLayout && styles.workoutCard]}>
      <View style={styles.heading}>
        <Text style={[styles.title, workoutLayout && styles.workoutTitle]}>{libraryCard ? "Your weekly goal" : "Weekly workout goal"}</Text>
        {editable && targets && (
          <Pressable accessibilityRole="button" onPress={() => { setSettingsError(""); setDraft(target); }} disabled={saving} hitSlop={8}>
            <Text style={styles.action}>{libraryCard ? "Edit" : "Edit target"}</Text>
          </Pressable>
        )}
      </View>
      {workoutLayout && targets && (data || days > 0) && (
        <>
          <Text style={styles.workoutProgress} accessibilityLiveRegion="polite">
            <Text style={styles.workoutNumber}>{days}</Text>{`  of ${target} workout ${target === 1 ? "day" : "days"}`}
          </Text>
          <View style={styles.week}>
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day, index) => (
              <View key={day} style={styles.day} accessible
                accessibilityLabel={`${day}, ${completedDays?.[index] ? "workout completed" : "no workout recorded"}`}>
                <View style={[styles.dayBar, completedDays?.[index] && styles.dayComplete]} />
                <Text style={styles.detail}>{day[0]}</Text>
              </View>
            ))}
          </View>
          {earned && <Text style={styles.detail}>Milestone earned · Four weekly goals met</Text>}
        </>
      )}
      {!libraryCard && targets && (data || days > 0) && (
        <>
          <Text style={styles.progress} accessibilityLiveRegion="polite">
            {days} of {target} workout {target === 1 ? "day" : "days"} this week{met ? " · Goal met!" : ""}
          </Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(days / target, 1) * 100}%` }]} />
          </View>
          {data && (
            <View style={styles.milestone}>
              <MaterialCommunityIcons name={earned ? "trophy" : "trophy-outline"} color={themeColors.green} size={18} />
              <Text style={styles.detail}>
                {earned ? "Milestone earned · Four weekly goals met" : `${milestoneWeeks} of ${MILESTONE_WEEKS} past weekly goals met`}
              </Text>
            </View>
          )}
        </>
      )}
      {!data && (
        error ? (
          <Pressable accessibilityRole="button" onPress={() => void refresh()}>
            <Text style={styles.action}>Could not load workout history. Retry</Text>
          </Pressable>
        ) : <Text style={styles.detail}>Loading workout history…</Text>
      )}
      {targetError && !targets && (
        <Pressable accessibilityRole="button" onPress={() => void reloadTargets()}>
          <Text style={styles.action}>Could not load your workout target. Retry</Text>
        </Pressable>
      )}
      {draft === undefined && !!settingsError && <Text role="alert" style={styles.detail}>{settingsError}</Text>}
      {draft !== undefined && (
        <WorkoutSheet title="Weekly workout goal" subtitle="Choose a pace you can keep."
          busy={saving} close={() => setDraft(undefined)}>
          <View style={styles.goalForm}>
            <Text style={styles.optionLabel}>WORKOUT DAYS PER WEEK</Text>
            <View style={styles.options}>
              {WEEKLY_TARGETS.map((value) => (
                <Pressable key={value} accessibilityRole="button"
                  accessibilityLabel={`${value} workout ${value === 1 ? "day" : "days"} per week`}
                  accessibilityState={{ selected: value === draft, disabled: saving }}
                  disabled={saving} onPress={() => setDraft(value)}
                  style={[styles.option, value === draft && styles.selected]}>
                  <Text style={[styles.optionText, value === draft && styles.selectedText]}>{value}</Text>
                </Pressable>
              ))}
            </View>
            <View accessibilityLiveRegion="polite" style={styles.selection}>
              <Text style={styles.selectionTitle}>{draft} {draft === 1 ? "day" : "days"} a week</Text>
              <Text style={styles.sheetDetail}>{draft <= 2 ? "A manageable rhythm to build consistency."
                : draft <= 4 ? "A steady routine with room for rest." : "A frequent routine. Make time to recover."}</Text>
            </View>
            <View style={styles.notice}>
              <MaterialCommunityIcons name="calendar-check-outline" color={themeColors.green} size={24} />
              <View style={styles.noticeCopy}>
                <Text style={styles.noticeTitle}>Starts this week</Text>
                <Text style={styles.sheetDetail}>Your target updates for the current week.</Text>
              </View>
            </View>
            {!!settingsError && <Text role="alert" style={styles.sheetDetail}>{settingsError}</Text>}
            <View style={styles.goalActions}>
              <WorkoutSheetButton label={saving ? "Saving…" : "Save goal"} disabled={saving}
                onPress={() => void saveTarget(draft)} />
              <Text style={styles.footer}>You can change your goal anytime.</Text>
            </View>
          </View>
        </WorkoutSheet>
      )}
    </View>
  );

  return (
    <>
      {card}
      {libraryCard}
      {editable && targets && <WorkoutFriends username={username} target={target} compact={!!libraryCard} />}
    </>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  card: { backgroundColor: themeColors.paper, borderColor: themeColors.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10, marginBottom: 16 },
  workoutCard: { borderColor: themeColors.line, borderRadius: 22, padding: 18, marginBottom: 0, gap: 12 },
  workoutTitle: { color: themeColors.forest, fontSize: 18 },
  workoutProgress: { color: themeColors.muted, fontSize: 15 },
  workoutNumber: { color: themeColors.forest, fontSize: 34, fontWeight: "800" },
  week: { flexDirection: "row", gap: 8 },
  day: { flex: 1, gap: 5, alignItems: "center" },
  dayBar: { backgroundColor: mixColor(themeColors.line, themeColors.muted, 0.35), borderRadius: 5, height: 7, width: "100%" },
  dayComplete: { backgroundColor: themeColors.green },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  title: { color: themeColors.forest, fontSize: 17, fontWeight: "700" },
  action: { color: themeColors.green, fontWeight: "700" },
  progress: { color: themeColors.forest, fontWeight: "600" },
  detail: { color: themeColors.muted, flexShrink: 1 },
  track: { backgroundColor: themeColors.pale, height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { backgroundColor: themeColors.primary, height: "100%", borderRadius: 4 },
  milestone: { flexDirection: "row", alignItems: "center", gap: 8 },
  goalForm: { marginTop: 32 },
  optionLabel: { color: themeColors.muted, fontSize: 11, fontWeight: "700", marginBottom: 11 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  option: { backgroundColor: themeColors.canvas, borderRadius: 12, minWidth: 38, minHeight: 54, flex: 1, justifyContent: "center", alignItems: "center" },
  optionText: { color: themeColors.forest, fontSize: 18, fontWeight: "700" },
  selected: { backgroundColor: themeColors.primary },
  selectedText: { color: themeColors.onPrimary },
  selection: { marginTop: 16, gap: 7 },
  selectionTitle: { color: themeColors.forest, fontSize: 17, fontWeight: "700" },
  sheetDetail: { color: themeColors.muted, fontSize: 13, lineHeight: 18 },
  notice: { borderWidth: 1, borderColor: themeColors.line, marginTop: 25, backgroundColor: themeColors.pale, borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  noticeCopy: { flex: 1, gap: 4 },
  noticeTitle: { color: themeColors.forest, fontSize: 15, fontWeight: "700" },
  goalActions: { marginTop: 34, gap: 13 },
  footer: { color: themeColors.muted, fontSize: 13, textAlign: "center" },
}));
