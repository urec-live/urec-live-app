import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, View } from "react-native";

/** Route-backed bottom sheet: keeps its originating equipment screen mounted underneath. */
export default function EquipmentActionSheet({ children, label, onClose, draggable = false }: {
  children: ReactNode;
  label: string;
  onClose?: () => void;
  draggable?: boolean;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const close = () => {
    onClose?.();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/(equipment)/equipment");
  };
  const offset = useRef(new Animated.Value(0)).current;
  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => draggable && Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_, gesture) => offset.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > 80 || (gesture.dy > 20 && gesture.vy > 0.8)) {
        offset.setValue(0);
        close();
      } else Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start(),
  });
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <Animated.View style={[styles.sheet, { transform: [{ translateY: offset }] }]} accessibilityViewIsModal onAccessibilityEscape={close}>
        <View style={styles.chrome} {...(draggable ? drag.panHandlers : {})} testID="sheet-drag-handle">
          <View style={styles.handle} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Close ${label}`} onPress={close} style={styles.close}>
            <MaterialCommunityIcons name="close" size={22} color={themeColors.muted} />
          </Pressable>
        </View>
        {children}
      </Animated.View>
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
