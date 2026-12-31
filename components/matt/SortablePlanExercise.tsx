import { useAppColors } from '@/contexts/DisplayContext';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, type ComponentRef, type ReactNode } from "react";
import { Keyboard, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  measure, scrollTo, useAnimatedStyle, useFrameCallback, useSharedValue,
  type AnimatedRef, type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

type RowLayout = { y: number; height: number };

interface Props {
  index: number;
  count: number;
  name: string;
  rows: SharedValue<Record<number, RowLayout>>;
  scrollRef: AnimatedRef<ComponentRef<typeof Animated.ScrollView>>;
  scrollY: SharedValue<number>;
  contentHeight: SharedValue<number>;
  onDragging: (dragging: boolean) => void;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
  children: (handle: ReactNode) => ReactNode;
}

export function SortablePlanExercise({
  index, count, name, rows, scrollRef, scrollY, contentHeight, onDragging, onMove, disabled = false, children,
}: Props) {
  const themeColors = useAppColors();

  const dragging = useSharedValue(false);
  const translation = useSharedValue(0);
  const initialScroll = useSharedValue(0);
  const pointerY = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: dragging.value ? 1 : 0,
    transform: [{ translateY: dragging.value ? translation.value + scrollY.value - initialScroll.value : 0 }],
    backgroundColor: dragging.value ? themeColors.pale : "transparent",
  }));

  const autoScroll = useCallback(() => {
    "worklet";
    if (!dragging.value) return;
    const viewport = measure(scrollRef);
    if (!viewport) return;
    const edge = 64;
    const top = pointerY.value - viewport.pageY;
    const bottom = viewport.height - top;
    const speed = top < edge ? -Math.min(16, (edge - top) / 4)
      : bottom < edge ? Math.min(16, (edge - bottom) / 4) : 0;
    if (!speed) return;
    const maximum = Math.max(0, contentHeight.value - viewport.height);
    const next = Math.max(0, Math.min(maximum, scrollY.value + speed));
    if (next !== scrollY.value) scrollTo(scrollRef, 0, next, false);
  }, [contentHeight, dragging, pointerY, scrollRef, scrollY]);
  const frame = useFrameCallback(autoScroll, false);

  const beginDrag = () => {
    Keyboard.dismiss();
    frame.setActive(true);
    onDragging(true);
  };

  const endDrag = () => {
    frame.setActive(false);
    onDragging(false);
  };

  const pan = Gesture.Pan()
    .enabled(count > 1 && !disabled)
    .activateAfterLongPress(180)
    .onStart((event) => {
      initialScroll.value = scrollY.value;
      pointerY.value = event.absoluteY;
      translation.value = 0;
      dragging.value = true;
      scheduleOnRN(beginDrag);
    })
    .onUpdate((event) => {
      translation.value = event.translationY;
      pointerY.value = event.absoluteY;
    })
    .onEnd((event, success) => {
      const origin = rows.value[index];
      if (!success || !origin) return;
      const shift = event.translationY + scrollY.value - initialScroll.value;
      const edge = origin.y + shift + (shift > 0 ? origin.height : 0);
      let destination = index;
      for (let i = 0; i < count; i++) {
        const row = rows.value[i];
        if (!row) continue;
        const middle = row.y + row.height / 2;
        if (shift > 0 && i > index && edge > middle) destination = i;
        if (shift < 0 && i < destination && edge < middle) destination = i;
      }
      if (destination !== index) scheduleOnRN(onMove, index, destination);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      scheduleOnRN(endDrag);
    });

  return (
    <Animated.View style={[{ borderRadius: 10 }, animatedStyle]} onLayout={({ nativeEvent: { layout } }) => {
      rows.modify((current) => {
        "worklet";
        current[index] = { y: layout.y, height: layout.height };
        return current;
      });
    }}>
      {children(count > 1 && !disabled && (
        <GestureDetector gesture={pan}>
          <View accessible accessibilityLabel={`Reorder ${name}`}
            accessibilityHint="Touch and hold, then drag"
            accessibilityActions={[
              ...(index > 0 ? [{ name: "moveEarlier", label: "Move earlier" }] : []),
              ...(index < count - 1 ? [{ name: "moveLater", label: "Move later" }] : []),
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === "moveEarlier") onMove(index, index - 1);
              if (nativeEvent.actionName === "moveLater") onMove(index, index + 1);
            }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <MaterialCommunityIcons name="drag-vertical" size={25} color={themeColors.green} />
          </View>
        </GestureDetector>
      ))}
    </Animated.View>
  );
}
