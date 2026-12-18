import { useRouter } from "expo-router";
import { Text } from "react-native";
import { ProfileGroup, ProfilePage } from "@/components/profile/ProfilePage";
import { workoutColors as c } from "@/components/workout/palette";
import { SUPPORT_EMAIL } from "@/constants/support";
import { useAuth } from "@/contexts/AuthContext";

export default function Support() {
  const router = useRouter();
  const { user } = useAuth();
  return (
    <ProfilePage title="Help & support" back
      onBack={() => router.canGoBack() ? router.back() : router.replace(user ? "/profile/settings" : "/(auth)/login")}>
      <ProfileGroup title="Contact UREC Live">
        <Text selectable style={{ color: c.forest, padding: 16, fontSize: 17 }}>
          {SUPPORT_EMAIL}
        </Text>
      </ProfileGroup>
      <ProfileGroup title="Report a chat message">
        <Text style={{ color: c.forest, padding: 16, fontSize: 16 }}>
          Press and hold the message, then choose Report message. Staff can review the message and your report.
        </Text>
      </ProfileGroup>
    </ProfilePage>
  );
}
