import React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import CommunityRulesText from "@/components/CommunityRulesText";
import { workoutColors as c } from "@/components/workout/palette";

interface CommunityRulesSheetProps {
  visible: boolean;
  /** Saving the agreement: Agree shows a spinner and both buttons wait. */
  saving: boolean;
  error: string | null;
  onAgree: () => void;
  onNotNow: () => void;
}

/** Shown in chat until the member agrees to the community rules; the composer stays off until then. */
export default function CommunityRulesSheet({ visible, saving, error, onAgree, onNotNow }: CommunityRulesSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={saving ? undefined : onNotNow}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} testID="community-rules-sheet">
          <Text accessibilityRole="header" style={styles.title}>Community rules</Text>
          <Text style={styles.lead}>Agree to these rules to post in chat. You can still read messages without agreeing.</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <CommunityRulesText compact />
          </ScrollView>
          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Not now"
              accessibilityState={{ disabled: saving }}
              disabled={saving}
              onPress={onNotNow}
              style={[styles.button, styles.secondary]}
            >
              <Text style={styles.secondaryText}>Not now</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Agree"
              accessibilityState={{ disabled: saving, busy: saving }}
              disabled={saving}
              onPress={onAgree}
              style={[styles.button, styles.primary, saving && styles.dimmed]}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Agree</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    maxHeight: "88%",
    backgroundColor: c.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 10,
  },
  title: { color: c.forest, fontSize: 22, fontWeight: "800" },
  lead: { color: c.muted, fontSize: 14, lineHeight: 20 },
  scroll: { flexGrow: 0 },
  scrollContent: { paddingBottom: 8 },
  error: { color: "#C62828", fontSize: 13, fontWeight: "600" },
  buttons: { flexDirection: "row", gap: 12, paddingTop: 4 },
  button: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: c.green },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  secondary: { backgroundColor: c.canvas, borderWidth: 1, borderColor: c.line },
  secondaryText: { color: c.forest, fontSize: 16, fontWeight: "700" },
  dimmed: { opacity: 0.7 },
});
