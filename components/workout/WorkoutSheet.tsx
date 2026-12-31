import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


export function WorkoutSheet({ title, subtitle, close, children, busy = false }: {
  title: string;
  subtitle: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();

  return (
    <Modal transparent animationType="slide" onRequestClose={busy ? undefined : close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.backdrop, { paddingTop: insets.top + 12 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} disabled={busy} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: Math.max(20, insets.bottom + 10) }]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title.toLowerCase()}`}
                onPress={close} disabled={busy} style={styles.close}>
                <MaterialCommunityIcons name="close" color={themeColors.muted} size={24} />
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
  const styles = useThemedStyles(createStyles);

  return (
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
      onPress={onPress} style={[styles.button, disabled && styles.buttonDisabled]}>
      <Text style={[styles.buttonLabel, disabled && styles.disabledLabel]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(19, 43, 32, 0.34)" },
  sheet: { flexShrink: 1, backgroundColor: themeColors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handle: { alignSelf: "center", marginTop: 10, width: 39, height: 4, borderRadius: 2, backgroundColor: themeColors.line },
  content: { paddingHorizontal: 20, paddingTop: 15 },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, color: themeColors.forest, fontSize: 25, fontWeight: "800" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: themeColors.canvas },
  subtitle: { marginTop: 6, color: themeColors.muted, fontSize: 15, lineHeight: 20 },
  button: { backgroundColor: themeColors.primary, borderRadius: 14, minHeight: 50, padding: 10, alignItems: "center", justifyContent: "center" },
  buttonDisabled: { backgroundColor: themeColors.pale },
  buttonLabel: { color: themeColors.onPrimary, fontSize: 15, fontWeight: "700", textAlign: "center" },
  disabledLabel: { color: themeColors.muted },
}));
