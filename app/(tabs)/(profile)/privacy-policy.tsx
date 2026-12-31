import { useAppColors } from '@/contexts/DisplayContext';
import { useRouter } from "expo-router";
import { Alert, Linking, Text, View } from "react-native";
import { ProfileGroup, ProfilePage, ProfileRow } from "@/components/profile/ProfilePage";

import { useAuth } from "@/contexts/AuthContext";
import policy from "@/constants/privacyPolicy.json";

export default function PrivacyPolicy() {
  const themeColors = useAppColors();

  const router = useRouter();
  const { user } = useAuth();
  return (
    <ProfilePage title="Privacy policy" back
      onBack={() => router.canGoBack() ? router.back() : router.replace(user ? "/profile" : "/(tabs)/(profile)/(auth)/login")}>
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        {policy.blocks.map(({ kind, text }, index) => (
          <Text
            key={index}
            accessibilityRole={kind === "h2" ? "header" : undefined}
            style={{
              color: themeColors.forest,
              fontSize: kind === "h2" ? 20 : 16,
              lineHeight: kind === "h2" ? 26 : 23,
              fontWeight: kind === "h2" || kind === "dt" ? "700" : "400",
            }}
          >
            {text}
          </Text>
        ))}
      </View>
      <ProfileGroup title="Support">
        <ProfileRow
          title="Email RackHaven support"
          description={policy.supportEmail}
          icon="email-outline"
          external
          onPress={() => void Linking.openURL(`mailto:${policy.supportEmail}`).catch(() => Alert.alert("Email RackHaven support", policy.supportEmail))}
        />
      </ProfileGroup>
    </ProfilePage>
  );
}
