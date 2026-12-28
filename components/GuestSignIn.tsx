import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ProfilePage } from "@/components/profile/ProfilePage";
import { workoutColors as colors } from "@/components/workout/palette";

export default function GuestSignIn({ title, description, embedded = false, cardTitle }: { title: string; description: string; embedded?: boolean; cardTitle?: string }) {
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
        <MaterialCommunityIcons name="arrow-right" size={20} color={colors.paper} />
      </Pressable>
    </View>
  );
  return embedded ? card : <ProfilePage title={title}>{card}</ProfilePage>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: { color: colors.forest, fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.3 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  descriptionSpacing: { marginTop: 6 },
  button: {
    marginTop: 16,
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: colors.green,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: colors.paper, fontSize: 15, lineHeight: 22, fontWeight: "700", flexShrink: 1 },
});
