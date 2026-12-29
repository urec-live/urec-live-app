import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput } from "react-native";
import { ProfileGroup, ProfilePage, ProfileRow } from "@/components/profile/ProfilePage";

import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { usePlan } from "@/contexts/PlanContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { cacheKeys } from "@/services/cachedResources";
import { peekCached, writeCached } from "@/services/resourceCache";
import { authAPI } from "@/services/authAPI";
import { messagingAPI } from "@/services/messagingAPI";
import { socialAPI } from "@/services/socialAPI";

export default function ProfileSettings() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { gym } = useGym();
  const { activePlan } = usePlan();
  const { signOut, user } = useAuth();
  const { resetWorkout } = useWorkout();
  const privacyKey = user ? cacheKeys.user(user.username, "profile-visibility") : null;
  const [isPublic, setIsPublic] = useState(() => privacyKey ? peekCached<boolean>(privacyKey)?.data ?? false : false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [privacyError, setPrivacyError] = useState(false);
  const [confirmingDeletion, setConfirmingDeletion] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deletionPending, setDeletionPending] = useState(false);
  const [deletionError, setDeletionError] = useState(false);
  const deleting = useRef(false);

  const [blockedUsers, setBlockedUsers] = useState<string[] | null>(null);
  const [blocksBusy, setBlocksBusy] = useState(false);
  const [blocksError, setBlocksError] = useState(false);

  async function loadBlockedUsers() {
    setBlocksBusy(true);
    setBlocksError(false);
    try {
      setBlockedUsers((await messagingAPI.getModeration()).blockedUsers);
    } catch {
      setBlocksError(true);
    } finally {
      setBlocksBusy(false);
    }
  }

  async function unblock(username: string) {
    setBlocksBusy(true);
    setBlocksError(false);
    try {
      await messagingAPI.unblockUser(username);
      setBlockedUsers((list) => list?.filter((member) => member !== username) ?? null);
    } catch {
      setBlocksError(true);
    } finally {
      setBlocksBusy(false);
    }
  }

  async function handlePublicToggle(value: boolean) {
    if (savingPrivacy) return;
    setSavingPrivacy(true);
    setPrivacyError(false);
    setIsPublic(value);
    try {
      await socialAPI.updateMyProfile({ profileVisibility: value ? "PUBLIC" : "PRIVATE" });
      if (privacyKey) writeCached(privacyKey, value);
    } catch {
      setIsPublic(!value);
      setPrivacyError(true);
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function deleteAccount() {
    if (confirmation !== "DELETE" || deleting.current) return;
    deleting.current = true;
    setDeletionPending(true);
    setDeletionError(false);
    try {
      await authAPI.deleteAccount();
    } catch {
      setDeletionError(true);
      deleting.current = false;
      setDeletionPending(false);
      return;
    }
    resetWorkout();
    await signOut({ deletedAccount: true });
    router.replace("/workout");
    Alert.alert("Account deleted", "Your RackHaven account has been deleted.");
  }

  function handleLogoutPress() {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        onPress: async () => {
          resetWorkout();
          await signOut();
          router.replace("/workout");
        },
        style: "destructive",
      },
    ]);
  }

  return (
    <ProfilePage title="Settings" subtitle="Make the app work for you." back
      onBack={() => router.dismissTo("/profile")}>
      <ProfileGroup title="Training">
        <ProfileRow icon="home-outline" title="My gym" description={gym?.name ?? "Independent training · Optional"} separator
          onPress={() => router.push("/settings/gym")} />
        <ProfileRow icon="swap-horizontal" title="Workout splits" description="Switch, add or delete your weekly splits" separator
          onPress={() => router.push("/(tabs)/(profile)/workout-splits")} />
        <ProfileRow icon="calendar-check-outline" title="Workout plan" description={activePlan?.name ?? "Set your weekly workout schedule"} separator
          onPress={() => router.push("/profile/plan")} />
        <ProfileRow icon="timer-outline" title="Sessions" description="Coming soon"
          onPress={() => router.push("/profile/sessions")} />
      </ProfileGroup>
      <ProfileGroup title="Preferences">
        <ProfileRow icon="palette-outline" title="Display" description="Theme colors and appearance"
          onPress={() => router.push("/profile/display")} />
      </ProfileGroup>
      <ProfileGroup title="Privacy">
        <ProfileRow icon="shield-account-outline" title="Privacy policy" description="How RackHaven uses your information"
          onPress={() => router.push("/privacy-policy")} />
        <ProfileRow icon="block-helper" title="Blocked members" description={blocksBusy ? "Updating…" : "Manage who can interact with you in chat"}
          onPress={blocksBusy ? undefined : loadBlockedUsers} />
        {blockedUsers?.length === 0 && <Text style={styles.confirmation}>No blocked members.</Text>}
        {blockedUsers?.map((username) => (
          <ProfileRow key={username} icon="account-outline" title={`Unblock ${username}`}
            description="Allow chat again" onPress={blocksBusy ? undefined : () => void unblock(username)} />
        ))}
        {blocksError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t update blocked members. Try again.</Text>}
        <ProfileRow icon="account-outline" title="Public profile" description="Let others see your stats and PRs"
          trailing={
            <Switch accessibilityLabel="Public profile" value={isPublic} disabled={savingPrivacy}
              ios_backgroundColor={themeColors.line} trackColor={{ false: themeColors.line, true: themeColors.green }}
              onValueChange={handlePublicToggle} />
          } />
        {privacyError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t save your privacy preference. Try again.</Text>}
      </ProfileGroup>
      <ProfileGroup title="Support">
        <ProfileRow icon="lifebuoy" title="Help & support" description="Contact RackHaven or report a chat message"
          onPress={() => router.push("/support")} />
        <ProfileRow icon="clipboard-check-outline" title="My equipment reports" description="Track repairs on reported machines"
          onPress={() => router.push("/(tabs)/(profile)/my-reports")} />
      </ProfileGroup>
      <ProfileGroup title="Account">
        <ProfileRow icon="account-remove-outline" title="Delete account" description="Permanently delete your account and data"
          danger onPress={() => setConfirmingDeletion(true)} />
        {confirmingDeletion && <>
          <Text style={styles.confirmation}>This permanently deletes your profile, workouts, plans and chat history. Type DELETE to confirm.</Text>
          <TextInput accessibilityLabel="Type DELETE to confirm" autoCapitalize="characters"
            autoCorrect={false} editable={!deletionPending} value={confirmation}
            onChangeText={setConfirmation} style={styles.input} />
          {deletionError && <Text accessibilityRole="alert" style={styles.error}>
            Couldn’t confirm account deletion. Try again, or sign in to check whether your account still exists.
          </Text>}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: confirmation !== "DELETE" || deletionPending }}
            disabled={confirmation !== "DELETE" || deletionPending} onPress={deleteAccount} style={styles.logout}>
            <Text style={styles.error}>{deletionPending ? "Deleting account…" : "Permanently delete account"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={deletionPending} onPress={() => {
            setConfirmingDeletion(false);
            setConfirmation("");
            setDeletionError(false);
          }} style={styles.logout}>
            <Text style={styles.logoutLabel}>Cancel</Text>
          </Pressable>
        </>}
      </ProfileGroup>
      <Pressable accessibilityRole="button" style={styles.logout} disabled={deletionPending} onPress={handleLogoutPress}>
        <Text style={styles.logoutLabel}>Log out</Text>
      </Pressable>
    </ProfilePage>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  confirmation: { color: themeColors.forest, paddingHorizontal: 15, paddingBottom: 8 },
  input: { marginHorizontal: 15, padding: 12, minHeight: 44, borderWidth: 1, borderColor: themeColors.green, color: themeColors.forest, borderRadius: 8 },
  error: { color: themeColors.error, paddingHorizontal: 15, paddingBottom: 12, fontSize: 13 },
  logout: { minHeight: 44, padding: 10, alignItems: "center", justifyContent: "center", backgroundColor: themeColors.pale, borderRadius: 14 },
  logoutLabel: { color: themeColors.forest, fontSize: 15, fontWeight: "700" },
}));
