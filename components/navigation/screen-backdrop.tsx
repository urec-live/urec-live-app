import { BackgroundArt } from "@/components/display/BackgroundArt";
import { useDisplay } from "@/contexts/DisplayContext";
import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

/** Each sliding page must cover the previous page, including its transparent areas. */
export function ScreenBackdrop({ children, options }: {
  children: ReactNode;
  options: NativeStackNavigationOptions;
}) {
  const { colors, preferences, dark } = useDisplay();
  if (options.presentation?.includes("Transparent") || options.presentation === "transparentModal") {
    return <>{children}</>;
  }
  return (
    <LinearGradient colors={colors.canvasGradient} locations={[0, 0.48, 1]}
      start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }} style={styles.page}>
      <BackgroundArt pattern={preferences.background} color={colors.green} dark={dark} />
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
