import { useRouter } from "expo-router";
import { View } from "react-native";

import CommunityRulesText from "@/components/CommunityRulesText";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { useAuth } from "@/contexts/AuthContext";

/** The community rules, from the sign-in footer, the sign-up form, Settings and the chat rules sheet. */
export default function CommunityRules() {
  const router = useRouter();
  const { user } = useAuth();
  return (
    <ProfilePage title="Community rules" back
      onBack={() => router.canGoBack() ? router.back() : router.replace(user ? "/profile" : "/(auth)/login")}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <CommunityRulesText />
      </View>
    </ProfilePage>
  );
}
