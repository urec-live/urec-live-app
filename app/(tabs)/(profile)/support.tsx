import { useAppColors } from '@/contexts/DisplayContext';
import { useRouter } from "expo-router";
import { Text } from "react-native";
import { ProfileGroup, ProfilePage } from "@/components/profile/ProfilePage";

import { SUPPORT_EMAIL } from "@/constants/support";
import { useAuth } from "@/contexts/AuthContext";

export default function Support() {
  const themeColors = useAppColors();

  const router = useRouter();
  const { user } = useAuth();
  return (
    <ProfilePage title="Help & support" back
      onBack={() => router.canGoBack() ? router.back() : router.replace(user ? "/profile/settings" : "/(tabs)/(profile)/(auth)/login")}>
      <ProfileGroup title="Contact RackHaven">
        <Text selectable style={{ color: themeColors.forest, padding: 16, fontSize: 17 }}>
          {SUPPORT_EMAIL}
        </Text>
        <Text style={{ color: themeColors.muted, paddingHorizontal: 16, paddingBottom: 16 }}>
          Placeholder address. This inbox is not monitored.
        </Text>
      </ProfileGroup>
      <ProfileGroup title="Report a chat message">
        <Text style={{ color: themeColors.forest, padding: 16, fontSize: 16 }}>
          Press and hold the message, then choose Report message. Staff can review the message and your report.
        </Text>
      </ProfileGroup>
    </ProfilePage>
  );
}
