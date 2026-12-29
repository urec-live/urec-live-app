import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { workoutColors as c } from "@/components/workout/palette";

type Icon = ComponentProps<typeof MaterialCommunityIcons>["name"];

export function ProfilePage({ title, subtitle, back, onBack, action, children }: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const focused = useIsFocused();

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {focused && <StatusBar style="dark" />}
      <View style={styles.heading}>
        <View style={styles.headerRow}>
          {back && (
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.back}
              onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace("/profile"))}>
              <MaterialCommunityIcons name="chevron-left" size={26} color={c.green} />
            </Pressable>
          )}
          <Text accessibilityRole="header" style={[styles.title, back && styles.detailTitle]}>{title}</Text>
          {action}
        </View>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {children}
    </ScrollView>
  );
}

export function ProfileGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.groupLabel}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

export function ProfileRow({ icon, title, description, separator, danger, external, trailing, onPress }: {
  icon: Icon;
  title: string;
  description: string;
  separator?: boolean;
  danger?: boolean;
  external?: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      <MaterialCommunityIcons name={icon} size={23} color={danger ? "#AD2C2C" : c.green} />
      <View style={[styles.rowBody, separator && styles.separator]}>
        <View style={styles.copy}>
          <Text style={[styles.rowTitle, danger && styles.danger]}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        {trailing ?? <MaterialCommunityIcons name={external ? "open-in-new" : "chevron-right"} size={22} color={c.muted} />}
      </View>
    </>
  );
  return onPress
    ? <Pressable accessibilityRole={external ? "link" : "button"} accessibilityLabel={title}
        accessibilityHint={description} onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>{content}</Pressable>
    : <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  // flexGrow: at least as tall as the screen, so a page can centre something in the space left
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, gap: 20 },
  heading: { gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontSize: 34, fontWeight: "800", color: c.forest },
  detailTitle: { fontSize: 29 },
  back: { minHeight: 44, minWidth: 30, justifyContent: "center" },
  subtitle: { fontSize: 15, color: c.muted },
  group: { gap: 10 },
  groupLabel: { fontSize: 11, fontWeight: "700", color: c.muted, textTransform: "uppercase" },
  card: { backgroundColor: c.paper, borderRadius: 21, borderWidth: 1, borderColor: c.line, overflow: "hidden" },
  row: { paddingHorizontal: 15, flexDirection: "row", alignItems: "center", gap: 16 },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingVertical: 12 },
  separator: { borderBottomWidth: 1, borderBottomColor: c.line },
  copy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: c.forest },
  description: { fontSize: 13, color: c.muted },
  danger: { color: "#AD2C2C" },
  pressed: { backgroundColor: c.canvas },
});
