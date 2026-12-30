import { CanvasArtwork } from "@/components/display/BackgroundCanvas";
import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** Each sliding page covers the previous page with the same root canvas crop. */
export function ScreenBackdrop({ children, options }: {
  children: ReactNode;
  options: NativeStackNavigationOptions;
}) {
  if (options.presentation?.includes("Transparent") || options.presentation === "transparentModal") {
    return <>{children}</>;
  }
  return <View style={styles.page}>
    <CanvasArtwork />
    {children}
  </View>;
}

const styles = StyleSheet.create({ page: { flex: 1, overflow: 'hidden' } });
