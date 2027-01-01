import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import DemoGif from "@/components/DemoGif";
import DemoVideo from "@/components/DemoVideo";
import ExerciseDemoViews from "@/components/exercise/ExerciseDemoViews";
import type { AppColors } from "@/constants/displayTheme";
import { useAppColors, useThemedStyles } from "@/contexts/DisplayContext";
import { DemoMedium, readDemoPlayerParams } from "@/utils/demoPlayer";

const MEDIA: { medium: DemoMedium; label: string; icon: "play-circle-outline" | "file-gif-box" }[] = [
  { medium: "video", label: "Video", icon: "play-circle-outline" },
  { medium: "gif", label: "GIF", icon: "file-gif-box" },
];

/**
 * Plays an exercise's how-to demo, opened from the help request screen
 * (/demo-player?title=…&video=…&gif=…&demo=…&show=video|gif). Switches between the video and the GIF,
 * or the 3D demo in the GIF's place, when there are both, and says when they are placeholders.
 */
export default function DemoPlayerScreen() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const media = readDemoPlayerParams(useLocalSearchParams());
  const [shown, setShown] = useState<DemoMedium>(media.show);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  const available = MEDIA.filter(({ medium }) => (medium === "video" ? media.videoUrl : media.demo ?? media.gifUrl));

  if (available.length === 0) {
    return (
      <View style={[styles.container, styles.centered]}>
        <MaterialCommunityIcons name="video-off-outline" size={48} color={themeColors.muted} />
        <Text style={styles.emptyTitle}>{"This demo isn't available"}</Text>
        <Text style={styles.emptyText}>{"Ask a staff member to show you how it's done."}</Text>
        <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={goBack}>
          <Text style={styles.primaryButtonText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const current = available.some(({ medium }) => medium === shown) ? shown : available[0].medium;
  const placeholder = current === "video" ? media.videoPlaceholder : media.gifPlaceholder;

  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable accessibilityRole="button" onPress={goBack} style={styles.backButton}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>

      <Text style={styles.title}>{media.title}</Text>
      <Text style={styles.subtitle}>How-to demo</Text>

      {available.length > 1 && (
        <View style={styles.tabs} accessibilityRole="tablist">
          {available.map(({ medium, label, icon }) => {
            const selected = medium === current;
            const demo3d = medium === "gif" && !!media.demo;
            return (
              <Pressable
                key={medium}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                style={[styles.tab, selected && styles.tabSelected]}
                onPress={() => setShown(medium)}
              >
                <MaterialCommunityIcons name={demo3d ? "rotate-3d-variant" : icon} size={18} color={selected ? themeColors.onPrimary : themeColors.forest} />
                <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{demo3d ? "3D demo" : label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {current === "video" ? (
        <DemoVideo url={media.videoUrl!} title={media.title} />
      ) : media.demo ? (
        <ExerciseDemoViews demo={media.demo} name={media.title} />
      ) : (
        <DemoGif url={media.gifUrl!} title={media.title} />
      )}

      {placeholder && (
        <View style={styles.notice} testID="placeholder-notice">
          <MaterialCommunityIcons name="information-outline" size={20} color={themeColors.warning} />
          <Text style={styles.noticeText}>
            {`Placeholder ${current === "video" ? "video" : "GIF"}: the real how-to demo for ${media.title} is coming soon.`}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (c: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  container: { flexGrow: 1, backgroundColor: "transparent", padding: 20, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  backButton: { marginBottom: 20 },
  backText: { color: c.green, fontWeight: "700", fontSize: 16 },
  title: { color: c.forest, fontSize: 26, fontWeight: "800", textAlign: "center" },
  subtitle: { color: c.muted, fontSize: 15, textAlign: "center", marginTop: 4, marginBottom: 20 },
  tabs: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: c.paper,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.line,
    padding: 4,
    marginBottom: 16,
  },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 18 },
  tabSelected: { backgroundColor: c.primary },
  tabText: { color: c.forest, fontWeight: "700", fontSize: 15 },
  tabTextSelected: { color: c.onPrimary },
  notice: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: c.warningFill,
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
  },
  noticeText: { flex: 1, color: c.warning, fontSize: 14, lineHeight: 20 },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: c.forest, marginTop: 12 },
  emptyText: { fontSize: 14, color: c.muted, textAlign: "center", marginVertical: 12 },
  primaryButton: {
    backgroundColor: c.primary,
    borderRadius: 30,
    paddingVertical: 14,
    paddingHorizontal: 30,
    minWidth: "70%",
    alignItems: "center",
  },
  primaryButtonText: { color: c.onPrimary, fontWeight: "800", fontSize: 16 },
});
