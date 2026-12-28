import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from "react-native";

/** Route-backed bottom sheet: keeps its originating equipment screen mounted underneath. */
export default function EquipmentActionSheet({ children, label, onClose }: {
  children: ReactNode;
  label: string;
  onClose?: () => void;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const close = () => {
    onClose?.();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/(equipment)/equipment");
  };
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <View style={styles.sheet} accessibilityViewIsModal onAccessibilityEscape={close}>
        <View style={styles.chrome}>
          <View style={styles.handle} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Close ${label}`} onPress={close} style={styles.close}>
            <MaterialCommunityIcons name="close" size={22} color={themeColors.muted} />
          </Pressable>
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}
const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", paddingTop: 36, backgroundColor: "rgba(19, 30, 43, 0.34)" },
  sheet: { maxHeight: "65%", flexShrink: 1, backgroundColor: themeColors.canvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  chrome: { height: 56, flexShrink: 0, alignItems: "center" },
  handle: { width: 39, height: 4, borderRadius: 2, backgroundColor: themeColors.line, marginTop: 10 },
  close: { position: "absolute", right: 20, top: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
}));
