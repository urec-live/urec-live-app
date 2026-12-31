import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { WorkoutSheet, WorkoutSheetButton } from "./workout/WorkoutSheet";

import { isAxiosError } from "axios";
import { useDeferredFocusEffect } from "@/hooks/useDeferredFocusEffect";
import { useCallback, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { workoutFriendsAPI } from "@/services/workoutFriendsAPI";
import { disableNudgeNotifications, enableNudgeNotifications, getNudgeToken } from "@/services/workoutNudgeNotifications";

const quotes = [
  "The dumbbells asked about you.",
  "One rep closer to your dramatic training montage.",
  "The treadmill misses our awkward eye contact.",
  "I believe in you. So does the water bottle you bought.",
  "Want to go together? I promise to pretend the warm-up is easy.",
];

export default function WorkoutFriends({ username, target, compact = false }: { username: string; target: number; compact?: boolean }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof workoutFriendsAPI.overview>>>();
  const [notifications, setNotifications] = useState(false);
  const [sheet, setSheet] = useState<"add" | "manage">();
  const [friendName, setFriendName] = useState("");
  const [recipient, setRecipient] = useState<string>();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [available, setAvailable] = useState(true);
  const refreshId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++refreshId.current;
    try {
      const next = await workoutFriendsAPI.overview();
      if (id !== refreshId.current) return;
      setOverview(next);
      setAvailable(true);
    } catch {
      if (id === refreshId.current) setAvailable(false);
    }
  }, []);

  useDeferredFocusEffect(useCallback(() => {
    let active = true;
    void refresh();
    void getNudgeToken(username).then((token) => {
      if (active) setNotifications(!!token);
    }).catch(() => {});
    const timer = setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      clearInterval(timer);
      refreshId.current++;
    };
  }, [refresh, username]));

  async function act(action: () => Promise<unknown>, success?: string) {
    if (pending) return;
    setPending(true);
    setFeedback("");
    try {
      await action();
      if (success) setFeedback(success);
      await refresh();
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      setFeedback(status === 404 ? "No matching member or request found."
        : status === 429 ? "You can nudge this friend once every 24 hours."
        : "That didn't go through. Try again.");
    } finally {
      setPending(false);
    }
  }

  const requestName = friendName.trim().replace(/^@/, "").trim();
  const requestDisabled = pending || !requestName || requestName.toLowerCase() === username.toLowerCase();

  function openAddFriend() {
    setFeedback("");
    setSheet("add");
  }

  function closeSheet() {
    setSheet(undefined);
    setFeedback("");
    setRecipient(undefined);
  }

  const addForm = (
    <>
      <View style={styles.requestForm}>
        <Text style={styles.fieldLabel}>Friend’s username</Text>
        <View style={styles.usernameField}>
          <Text style={styles.atSign}>@</Text>
          <TextInput style={styles.usernameInput} placeholder="Enter username" placeholderTextColor={themeColors.muted}
            accessibilityLabel="Friend’s username" autoCapitalize="none" autoCorrect={false}
            maxLength={100} value={friendName} onChangeText={setFriendName} editable={!pending} />
        </View>
        <WorkoutSheetButton label="Send request" disabled={requestDisabled}
          onPress={() => {
            Keyboard.dismiss();
            void act(async () => {
              await workoutFriendsAPI.request(requestName);
              setFriendName("");
            }, "Friend request sent.");
          }} />
        {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.sheetDetail}>{feedback}</Text>}
      </View>
      <View style={styles.preferences}>
        <Text accessibilityRole="header" style={styles.preferencesTitle}>Sharing preferences</Text>
        <View style={styles.preference}>
          <View style={styles.preferenceCopy}>
            <Text style={styles.preferenceLabel}>Share my weekly progress</Text>
            <Text style={styles.sheetDetail}>Let friends see your weekly goal.</Text>
          </View>
          <Switch accessibilityLabel="Share my weekly progress" value={overview?.sharing ?? false}
            trackColor={{ false: themeColors.line, true: themeColors.green }} disabled={pending || !overview}
            onValueChange={(share) => void act(() => workoutFriendsAPI.share(share, target))} />
        </View>
        <View style={styles.preference}>
          <View style={styles.preferenceCopy}>
            <Text style={styles.preferenceLabel}>Workout nudge notifications</Text>
            <Text style={styles.sheetDetail}>Allow reminders from your friends.</Text>
          </View>
          <Switch accessibilityLabel="Workout nudge notifications" value={notifications}
            trackColor={{ false: themeColors.line, true: themeColors.green }} disabled={pending}
            onValueChange={(enable) => void act(async () => {
              if (enable && !(await enableNudgeNotifications(username))) {
                setFeedback("Allow notifications in your device settings to receive nudges.");
                return;
              }
              if (!enable) await disableNudgeNotifications(username);
              setNotifications(enable);
            })} />
        </View>
        {!available && <Action label="Could not load sharing preferences. Retry" onPress={() => void refresh()} />}
        <Text style={styles.sharingNote}>Sharing stays off until you turn it on.</Text>
      </View>
      {compact && !!overview?.friends.length && (
        <View style={styles.manageAction}>
          <Action label="Manage friends" disabled={pending}
            onPress={() => { setFeedback(""); setSheet("manage"); }} />
        </View>
      )}
    </>
  );

  const friendsList = (
    <>
      {!available && <Action label="Friends unavailable. Retry" onPress={() => void refresh()} />}
      {overview && (
        <>
          {!overview.friends.length && <Text style={styles.text}>Add a friend to follow each other’s weekly goals.</Text>}
          {overview.friends.map((friend) => {
            const coolingDown = friend.canNudgeAt !== null && Date.parse(friend.canNudgeAt) > Date.now();
            const progress = friend.days !== null && friend.target
              ? Math.min(100, Math.round((friend.days / friend.target) * 100))
              : null;
            return (
              <View key={friend.username} style={styles.friend}>
                <View style={styles.row}>
                  <View style={styles.identity}>
                    <Text style={styles.name}>{friend.username}</Text>
                    <Text style={styles.text}>
                      {friend.status === "INCOMING" ? "Friend request"
                        : friend.status === "OUTGOING" ? "Request sent"
                      : progress === null ? "Progress is private" : "This week"}
                    </Text>
                  </View>
                  {friend.status === "INCOMING" && <Action label="Accept" disabled={pending}
                    onPress={() => void act(() => workoutFriendsAPI.accept(friend.username))} />}
                  {friend.status === "FRIEND" && <Action label={coolingDown ? "Nudged" : "Nudge"}
                    disabled={pending || coolingDown}
                    onPress={() => { setRecipient(friend.username); setDraft(""); }} />}
                  <Action label={friend.status === "INCOMING" ? "Decline" : friend.status === "OUTGOING" ? "Cancel request" : "Remove"}
                    disabled={pending} onPress={() => void act(async () => {
                      await workoutFriendsAPI.remove(friend.username);
                      if (recipient === friend.username) setRecipient(undefined);
                    })} />
                </View>
                {progress !== null && (
                  <View style={styles.progress}>
                    <View style={styles.row}>
                      <Text style={styles.progressCount}>{friend.days} / {friend.target} days</Text>
                      <Text style={styles.percentage}>{progress}%</Text>
                    </View>
                    <View
                      accessibilityRole="progressbar"
                      accessibilityLabel={`${friend.username}'s weekly workout goal`}
                      accessibilityValue={{ min: 0, max: 100, now: progress }}
                      style={styles.track}
                    >
                      <View style={[styles.fill, { width: `${progress}%` }]} />
                    </View>
                  </View>
                )}
                {recipient === friend.username && friend.status === "FRIEND" && (
                  <>
                    <TextInput style={styles.input} placeholder="Write a friendly nudge" accessibilityLabel="Nudge message"
                      multiline maxLength={500} value={draft} onChangeText={setDraft} />
                    <View style={styles.row}>
                      <Action label="Surprise me" disabled={pending} onPress={() => {
                        const choices = quotes.filter((quote) => quote !== draft);
                        setDraft(choices[Math.floor(Math.random() * choices.length)]);
                      }} />
                      <Action label="Cancel" disabled={pending} onPress={() => setRecipient(undefined)} />
                      <Action label="Send nudge" disabled={pending || !draft.trim()}
                        onPress={() => void act(async () => {
                          await workoutFriendsAPI.nudge(friend.username, draft.trim());
                          setRecipient(undefined);
                          setDraft("");
                        }, "Nudge sent in Messages.")} />
                    </View>
                  </>
                )}
              </View>
            );
          })}
        </>
      )}
      {!!feedback && sheet !== "add" && <Text accessibilityLiveRegion="polite" style={styles.text}>{feedback}</Text>}
    </>
  );

  return (
    <>
      {compact ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Better together, add a friend"
          onPress={openAddFriend} style={styles.compactCard}>
          <View style={styles.compactCopy}>
            <Text style={styles.compactTitle}>Better together</Text>
            <Text style={styles.text}>Follow each other’s weekly goals.</Text>
          </View>
          <MaterialCommunityIcons name="plus" size={25} color={themeColors.green} />
        </Pressable>
      ) : (
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.heading}>Friends</Text>
            <Action label="Add a friend" disabled={pending} onPress={openAddFriend} />
          </View>
          {friendsList}
        </View>
      )}
      {sheet && (
        <WorkoutSheet title={sheet === "add" ? "Add a friend" : "Manage friends"}
          subtitle={sheet === "add" ? "Follow each other’s weekly goals and celebrate the little wins."
            : "View your workout friends and requests."}
          busy={pending} close={closeSheet}>
          {sheet === "add" ? addForm : <View style={styles.manageList}>{friendsList}</View>}
        </WorkoutSheet>
      )}
    </>
  );
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useThemedStyles(createStyles);

  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.button}>
    <Text style={[styles.action, disabled && styles.disabled]}>{label}</Text>
  </Pressable>;
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  compactCard: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 88, padding: 18,
    backgroundColor: themeColors.paper, borderColor: themeColors.line, borderWidth: 1, borderRadius: 22 },
  compactCopy: { flex: 1, gap: 5 },
  manageAction: { marginTop: 12 },
  manageList: { marginTop: 20, gap: 8 },
  requestForm: { marginTop: 26, gap: 13 },
  fieldLabel: { color: themeColors.forest, fontSize: 14, fontWeight: "700" },
  usernameField: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 52,
    borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.canvas, borderRadius: 13, paddingHorizontal: 14 },
  atSign: { color: themeColors.muted, fontSize: 17, fontWeight: "700" },
  usernameInput: { flex: 1, color: themeColors.forest, fontSize: 15, minHeight: 50 },
  preferences: { marginTop: 25, paddingTop: 22, borderTopWidth: 1, borderColor: themeColors.line, gap: 24 },
  preferencesTitle: { color: themeColors.forest, fontSize: 17, fontWeight: "700" },
  preference: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  preferenceCopy: { flex: 1, gap: 5 },
  preferenceLabel: { color: themeColors.forest, fontSize: 15, fontWeight: "600" },
  sheetDetail: { color: themeColors.muted, fontSize: 13, lineHeight: 18 },
  sharingNote: { marginTop: 14, color: themeColors.muted, fontSize: 13 },
  compactTitle: { color: themeColors.forest, fontSize: 18, fontWeight: "700" },
  card: { backgroundColor: themeColors.paper, borderColor: themeColors.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 8, marginBottom: 16 },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  heading: { color: themeColors.forest, fontSize: 17, fontWeight: "700" },
  name: { color: themeColors.forest, fontWeight: "700" },
  text: { color: themeColors.muted, flexShrink: 1 },
  action: { color: themeColors.green, fontWeight: "700" },
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  disabled: { color: themeColors.muted },
  friend: { borderTopColor: themeColors.line, borderTopWidth: 1, paddingTop: 8, gap: 8 },
  identity: { flexGrow: 1, flexShrink: 1, minWidth: 100 },
  progress: { gap: 6, paddingBottom: 8 },
  progressCount: { color: themeColors.muted, fontSize: 12, fontWeight: "500" },
  percentage: { color: themeColors.green, fontSize: 14, fontWeight: "700" },
  track: { height: 8, borderRadius: 4, backgroundColor: themeColors.pale, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: themeColors.primary },
  input: { minHeight: 44, minWidth: 150, flexGrow: 1, borderColor: themeColors.line, borderWidth: 1, borderRadius: 8, padding: 10, color: themeColors.forest },
}));
