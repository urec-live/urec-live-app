import { MainScreenTitle } from "@/components/MainScreenTitle";
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";


type Icon = ComponentProps<typeof MaterialCommunityIcons>["name"];

export function ProfilePage({ title, subtitle, back, onBack, action, children, branded = false }: {
  title: string;
  branded?: boolean;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const focused = useIsFocused();

  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.page} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={styles.heading}>
        <View style={styles.headerRow}>
          {back && (
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.back}
              onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace("/profile"))}>
              <MaterialCommunityIcons name="chevron-left" size={26} color={themeColors.green} />
            </Pressable>
          )}
          {branded ? <MainScreenTitle style={{ flex: 1 }}>{title}</MainScreenTitle> : <Text accessibilityRole="header" style={[styles.title, back && styles.detailTitle]}>{title}</Text>}
          {action}
        </View>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {children}
    </ScrollView>
  );
}

export function ProfileGroup({ title, children }: { title: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.groupLabel}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

export function ProfileRow({ icon, title, description, separator, danger, external, trailing, onPress, radioSelected, valueLabel }: {
  icon: Icon;
  title: string;
  description: string;
  separator?: boolean;
  danger?: boolean;
  external?: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
  radioSelected?: boolean;
  valueLabel?: string;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const content = (
    <>
      <MaterialCommunityIcons name={icon} size={23} color={danger ? themeColors.error : themeColors.green} />
      <View style={[styles.rowBody, separator && styles.separator]}>
        <View style={styles.copy}>
          <Text style={[styles.rowTitle, danger && styles.danger]}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        {trailing ?? <MaterialCommunityIcons name={external ? "open-in-new" : "chevron-right"} size={22} color={themeColors.muted} />}
      </View>
    </>
  );
  return onPress
    ? <Pressable accessibilityRole={radioSelected === undefined ? (external ? "link" : "button") : "radio"}
        accessibilityState={radioSelected === undefined ? undefined : { checked: radioSelected }}
        accessibilityValue={valueLabel ? { text: valueLabel } : undefined} accessibilityLabel={title}
        accessibilityHint={description} onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>{content}</Pressable>
    : <View style={styles.row}>{content}</View>;
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, gap: 20 },
  heading: { gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontSize: 34, fontWeight: "800", color: themeColors.forest },
  detailTitle: { fontSize: 29 },
  back: { minHeight: 44, minWidth: 30, justifyContent: "center" },
  subtitle: { fontSize: 15, color: themeColors.muted },
  group: { gap: 10 },
  groupLabel: { fontSize: 11, fontWeight: "700", color: themeColors.muted, textTransform: "uppercase" },
  card: { backgroundColor: themeColors.paper, borderRadius: 21, borderWidth: 1, borderColor: themeColors.line, overflow: "hidden" },
  row: { paddingHorizontal: 15, flexDirection: "row", alignItems: "center", gap: 16 },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingVertical: 12 },
  separator: { borderBottomWidth: 1, borderBottomColor: themeColors.line },
  copy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: themeColors.forest },
  description: { fontSize: 13, color: themeColors.muted },
  danger: { color: themeColors.error },
  pressed: { backgroundColor: themeColors.canvas },
}));
