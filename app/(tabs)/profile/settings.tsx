import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Switch, Text } from "react-native";
import { ProfileGroup, ProfilePage, ProfileRow } from "@/components/profile/ProfilePage";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { cacheKeys } from "@/services/cachedResources";
import { isLocalMapLayout, setLocalMapLayout } from "@/services/mapLayout";
import { peekCached, writeCached } from "@/services/resourceCache";
import { socialAPI } from "@/services/socialAPI";

export default function ProfileSettings() {
  const router = useRouter();
  const { gym } = useGym();
  const { signOut, user } = useAuth();
  const { resetWorkout } = useWorkout();
  const privacyKey = user ? cacheKeys.user(user.username, "profile-visibility") : null;
  const [isPublic, setIsPublic] = useState(() => privacyKey ? peekCached<boolean>(privacyKey)?.data ?? false : false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [privacyError, setPrivacyError] = useState(false);
  const [deletionLinkError, setDeletionLinkError] = useState(false);
  const [localLayout, setLocalLayout] = useState(isLocalMapLayout);

  function handleLocalLayoutToggle(value: boolean) {
    setLocalLayout(value);
    setLocalMapLayout(value).catch(() => {});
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

  async function handleDeletionPress() {
    setDeletionLinkError(false);
    try {
      await Linking.openURL("https://urec-live-privacy.onrender.com/delete-account/");
    } catch {
      setDeletionLinkError(true);
    }
  }

  function handleLogoutPress() {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        onPress: () => {
          resetWorkout();
          signOut();
          router.replace("/(auth)/login");
        },
        style: "destructive",
      },
    ]);
  }

  return (
    <ProfilePage title="Settings" subtitle="Make the app work for you." back>
      <ProfileGroup title="Training">
        <ProfileRow icon="home-outline" title="My gym" description={gym?.name ?? "Independent training · Optional"}
          onPress={() => router.push("/settings/gym")} />
      </ProfileGroup>
      <ProfileGroup title="Privacy">
        <ProfileRow icon="account-outline" title="Public profile" description="Let others see your stats and PRs"
          trailing={
            <Switch accessibilityLabel="Public profile" value={isPublic} disabled={savingPrivacy}
              ios_backgroundColor="#D3DDD1" trackColor={{ false: "#D3DDD1", true: c.green }}
              onValueChange={handlePublicToggle} />
          } />
        {privacyError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t save your privacy preference. Try again.</Text>}
      </ProfileGroup>
      <ProfileGroup title="Support">
        <ProfileRow icon="clipboard-check-outline" title="My equipment reports" description="Track repairs on reported machines"
          onPress={() => router.push("/my-reports")} />
      </ProfileGroup>
      {__DEV__ && (
        <ProfileGroup title="Developer">
          <ProfileRow icon="floor-plan" title="Local map layout"
            description="Place machines from the backend repo's venue/equipment-locations.json"
            trailing={
              <Switch accessibilityLabel="Local map layout" value={localLayout}
                ios_backgroundColor="#D3DDD1" trackColor={{ false: "#D3DDD1", true: c.green }}
                onValueChange={handleLocalLayoutToggle} />
            } />
        </ProfileGroup>
      )}
      <ProfileGroup title="Account">
        <ProfileRow icon="account-remove-outline" title="Delete account" description="Request permanent account and data deletion"
          danger external onPress={handleDeletionPress} />
        {deletionLinkError && (
          <Text accessibilityRole="alert" style={styles.error}>
            Couldn’t open the deletion page. Email mdasthanmay@gmail.com with the subject UREC Live account deletion request.
          </Text>
        )}
      </ProfileGroup>
      <Pressable accessibilityRole="button" style={styles.logout} onPress={handleLogoutPress}>
        <Text style={styles.logoutLabel}>Log out</Text>
      </Pressable>
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  error: { color: "#AD2C2C", paddingHorizontal: 15, paddingBottom: 12, fontSize: 13 },
  logout: { minHeight: 44, padding: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.pale, borderRadius: 14 },
  logoutLabel: { color: c.forest, fontSize: 15, fontWeight: "700" },
});
