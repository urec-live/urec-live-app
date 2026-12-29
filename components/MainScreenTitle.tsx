import { Image } from "expo-image";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useAppColors } from "@/contexts/DisplayContext";

/** Figma's in-app RH mark and compact, vertically centered main heading. */
export function MainScreenTitle({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const colors = useAppColors();
  return (
    <View style={[styles.row, style]}>
      <Image source={require("@/assets/branding/rh-logo.svg")} style={styles.logo}
        contentFit="contain" tintColor={colors.green} accessible={false} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.forest }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1, minHeight: 29 },
  logo: { width: 28.28, height: 28.28 },
  title: { fontSize: 23, lineHeight: 30, fontWeight: "700", flexShrink: 1 },
});
