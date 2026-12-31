import { CardAnimationContext } from "@react-navigation/stack";
import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

/** Route-backed bottom sheet: keeps its originating equipment screen mounted underneath. */
export default function EquipmentActionSheet({ children, label, onClose, draggable = false, expanded = false }: {
  children: ReactNode;
  label: string;
  onClose?: () => void;
  draggable?: boolean;
  /** Reserve the full form height while asynchronous content loads. */
  expanded?: boolean;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const animation = useContext(CardAnimationContext);
  const restingProgress = useRef(new Animated.Value(1)).current;
  const progress = animation?.current.progress ?? restingProgress;
  const { height: screenHeight } = useWindowDimensions();
  const [sheetHeight, setSheetHeight] = useState(screenHeight * 0.65);
  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    onClose?.();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/(equipment)/equipment");
  };
  const offset = useRef(new Animated.Value(0)).current;
  const translateY = useMemo(() => Animated.add(progress.interpolate({
    inputRange: [0, 1], outputRange: [sheetHeight, 0], extrapolate: "clamp",
  }), offset), [progress, sheetHeight, offset]);
  const scrimOpacity = useMemo(() => Animated.multiply(progress, offset.interpolate({
    inputRange: [0, sheetHeight], outputRange: [1, 0], extrapolate: "clamp",
  })), [progress, sheetHeight, offset]);
  const settle = () => Animated.spring(offset, {
    toValue: 0, damping: 28, stiffness: 220, mass: 1,
    overshootClamping: true, useNativeDriver: true,
  }).start();
  // Keep the responder attached while inputs, keyboard and network state update.
  const actions = useRef({ close, settle, draggable });
  actions.current = { close, settle, draggable };
  const drag = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => !closing.current && actions.current.draggable && Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderGrant: () => offset.stopAnimation(),
    onPanResponderMove: (_, gesture) => offset.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > 80 || (gesture.dy > 20 && gesture.vy > 0.8)) {
        actions.current.close();
      } else actions.current.settle();
    },
    onPanResponderTerminate: () => actions.current.settle(),
  }), [offset]);
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim, { opacity: scrimOpacity }]} />
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <Animated.View testID="equipment-action-sheet" onLayout={({ nativeEvent }) => setSheetHeight(nativeEvent.layout.height)} style={[styles.sheet, expanded && styles.expandedSheet, { transform: [{ translateY }] }]} accessibilityViewIsModal onAccessibilityEscape={close}>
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
  backdrop: { flex: 1, justifyContent: "flex-end", paddingTop: 36 },
  scrim: { backgroundColor: "rgba(19, 30, 43, 0.34)" },
  sheet: { maxHeight: "65%", flexShrink: 1, backgroundColor: themeColors.canvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  expandedSheet: { height: "65%" },
  chrome: { height: 56, flexShrink: 0, alignItems: "center" },
  handle: { width: 39, height: 4, borderRadius: 2, backgroundColor: themeColors.line, marginTop: 10 },
  close: { position: "absolute", right: 20, top: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
}));
