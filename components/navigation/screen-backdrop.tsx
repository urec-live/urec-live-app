import { BackgroundArt } from "@/components/display/BackgroundArt";
import { useDisplay } from "@/contexts/DisplayContext";
import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";

/** Each sliding page must cover the previous page, including its transparent areas. */
export function ScreenBackdrop({ children, options }: {
  children: ReactNode;
  options: NativeStackNavigationOptions;
}) {
  const { colors, preferences, dark } = useDisplay();
  const frame = useRef<View>(null);
  const { width, height } = useWindowDimensions();
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  if (options.presentation?.includes("Transparent") || options.presentation === "transparentModal") {
    return <>{children}</>;
  }
  return (
    <View ref={frame} style={styles.page} onLayout={() => {
      frame.current?.measureInWindow((x, y) => {
        setOrigin(previous => previous.x === x && previous.y === y ? previous : { x, y });
      });
    }}>
      {/* Align every opaque page with the root canvas, including the area behind the tabs. */}
      <LinearGradient colors={colors.canvasGradient} locations={[0, 0.48, 1]}
        start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }} pointerEvents="none"
        style={{ position: 'absolute', width, height, left: -origin.x, top: -origin.y }}>
        <BackgroundArt pattern={preferences.background} color={colors.green} dark={dark} />
      </LinearGradient>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, overflow: 'hidden' } });
