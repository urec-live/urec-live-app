import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workoutColors as c } from "./palette";

export function WorkoutSheet({ title, subtitle, close, children, busy = false }: {
  title: string;
  subtitle: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal transparent animationType="slide" onRequestClose={busy ? undefined : close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.backdrop, { paddingTop: insets.top + 12 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} disabled={busy} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.handle} />
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: Math.max(20, insets.bottom + 10) }]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title.toLowerCase()}`}
                onPress={close} disabled={busy} style={styles.close}>
                <MaterialCommunityIcons name="close" color={c.muted} size={24} />
              </Pressable>
            </View>
            <Text style={styles.subtitle}>{subtitle}</Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function WorkoutSheetButton({ label, disabled, onPress }: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
      onPress={onPress} style={[styles.button, disabled && styles.buttonDisabled]}>
      <Text style={[styles.buttonLabel, disabled && styles.disabledLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(19, 43, 32, 0.34)" },
  sheet: { flexShrink: 1, backgroundColor: c.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handle: { alignSelf: "center", marginTop: 10, width: 39, height: 4, borderRadius: 2, backgroundColor: "#C4D0C4" },
  content: { paddingHorizontal: 20, paddingTop: 15 },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, color: c.forest, fontSize: 25, fontWeight: "800" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.canvas },
  subtitle: { marginTop: 6, color: c.muted, fontSize: 15, lineHeight: 20 },
  button: { backgroundColor: c.green, borderRadius: 14, minHeight: 50, padding: 10, alignItems: "center", justifyContent: "center" },
  buttonDisabled: { backgroundColor: c.pale },
  buttonLabel: { color: c.paper, fontSize: 15, fontWeight: "700", textAlign: "center" },
  disabledLabel: { color: c.muted },
});
