import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ProfilePage } from "@/components/profile/ProfilePage";


export default function GuestSignIn({ title, description, embedded = false, cardTitle }: { title: string; description: string; embedded?: boolean; cardTitle?: string }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const card = (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{cardTitle ?? (embedded ? title : "To use this feature")}</Text>
      <Text style={[styles.description, styles.descriptionSpacing]}>{description}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/login")}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>Sign in or create an account</Text>
        <MaterialCommunityIcons name="arrow-right" size={20} color={themeColors.onPrimary} />
      </Pressable>
    </View>
  );
  return embedded ? card : <ProfilePage branded title={title}>{card}</ProfilePage>;
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  card: {
    backgroundColor: themeColors.paper,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  title: { color: themeColors.forest, fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.3 },
  description: { color: themeColors.muted, fontSize: 14, lineHeight: 21 },
  descriptionSpacing: { marginTop: 6 },
  button: {
    marginTop: 16,
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: themeColors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: themeColors.onPrimary, fontSize: 15, lineHeight: 22, fontWeight: "700", flexShrink: 1 },
}));
