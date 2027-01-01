import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { resolveMediaUrl } from "@/components/chat/chatUtils";
import type { AppColors } from "@/constants/displayTheme";
import { useThemedStyles } from "@/contexts/DisplayContext";
import type { ExerciseDemo } from "@/services/exerciseAPI";
import { leadView } from "@/utils/exerciseMedia";

/**
 * An exercise's 3D demo: one view at a time, looping over its still picture, with a button per view.
 * Views change by tapping, since the carousels it sits in use swipes.
 */
export default function ExerciseDemoViews({ demo, name, slidesAway = 0 }: {
  demo: ExerciseDemo;
  name: string;
  /**
   * In a carousel, how far its slide is from the one on screen. Only that one plays, the ones beside
   * it show their still, and the rest load nothing: a machine can have dozens of exercises.
   */
  slidesAway?: number;
}) {
  const s = useThemedStyles(createStyles);
  const loop = useRef<Image>(null);
  const [chosen, setChosen] = useState(demo.lead);
  // A loop has loaded, so the other views can too without slowing it down
  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(useReducedMotion());
  // Paused part-way: the loop stays, stopped. A pause without it shows the still.
  const [frozen, setFrozen] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  const onScreen = focused && slidesAway === 0;
  if (frozen && !onScreen) setFrozen(false);

  // The space it takes, so a carousel keeps its height
  if (slidesAway > 1) return <View style={s.player}><View style={s.panel} /><View style={s.views} /></View>;

  const view = demo.views.find(item => item.view === chosen) ?? leadView(demo);
  const still = paused && !frozen;
  const broken = failed.includes(still ? view.posterUrl : view.url);

  const choose = (next: string) => {
    if (next === view.view) return;
    setChosen(next);
    setFrozen(false);
  };
  const toggle = () => {
    // On Android playing again starts the repetition over; expo-image can't go on from a pose.
    if (!paused) loop.current?.stopAnimating().catch(() => {});
    else if (frozen) loop.current?.startAnimating().catch(() => {});
    setFrozen(!paused);
    setPaused(!paused);
  };
  const fail = (url: string) => setFailed(urls => [...urls, url]);
  const fetchOthers = () => {
    if (loaded) return;
    setLoaded(true);
    Image.prefetch(demo.views.filter(item => item !== view).map(item => resolveMediaUrl(item.url)!)).catch(() => {});
  };

  return (
    <View style={s.player}>
      <View style={s.panel}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${name} demonstration, ${view.label.toLowerCase()} view`}
          style={StyleSheet.absoluteFill}
        >
          {/* The other views' stills wait hidden, so a tap shows the new view at once */}
          {demo.views.map(item => (item === view || (loaded && onScreen)) && !failed.includes(item.posterUrl) && (
            <Image
              key={item.view}
              testID={item === view ? "demo-still" : "demo-still-waiting"}
              source={{ uri: resolveMediaUrl(item.posterUrl) }}
              contentFit="cover"
              style={[StyleSheet.absoluteFill, item !== view && s.waiting]}
              onError={() => fail(item.posterUrl)}
            />
          ))}
          {onScreen && !still && !broken && (
            <Image
              key={view.view}
              ref={loop}
              testID="demo-loop"
              source={{ uri: resolveMediaUrl(view.url) }}
              contentFit="cover"
              // Read when the loop has loaded, for a pause while it was loading
              autoplay={!paused}
              style={StyleSheet.absoluteFill}
              onLoad={fetchOthers}
              onError={() => fail(view.url)}
            />
          )}
          <View style={s.label}>
            <View style={s.dot} />
            <Text style={s.labelText}>{view.label} view</Text>
          </View>
        </View>
        {broken ? (
          // Its own key: on Android the pause button's label would stay on it
          <Pressable key="retry" accessibilityRole="button" onPress={() => setFailed([])} style={s.retry}>
            <Text style={s.retryText}>Retry demonstration</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? "Play demonstration" : "Pause demonstration"}
            onPress={toggle}
            style={s.pause}
          >
            <MaterialCommunityIcons name={paused ? "play" : "pause"} size={22} color={ON_PANEL} />
          </Pressable>
        )}
      </View>
      <View accessibilityRole="tablist" style={s.views}>
        {demo.views.map(item => {
          const selected = item === view;
          return (
            <Pressable
              key={item.view}
              accessibilityRole="tab"
              accessibilityLabel={`${item.label} view`}
              accessibilityState={{ selected }}
              onPress={() => choose(item.view)}
              style={[s.view, selected && s.selectedView]}
            >
              <Text style={[s.viewText, selected && s.selectedViewText]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// On the picture, whose dark green is the same in every theme
const PANEL = "#15372F";
const ON_PANEL = "#F4F7F2";
const CHIP = "rgba(35, 76, 64, 0.85)";

const createStyles = (c: AppColors) => StyleSheet.create({
  player: { gap: 8 },
  panel: { width: "100%", aspectRatio: 1, borderRadius: 16, borderCurve: "continuous", overflow: "hidden", backgroundColor: PANEL },
  waiting: { opacity: 0 },
  // In the corner: in the middle it would cover the feet
  label: { position: "absolute", left: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: CHIP },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#CEEC9C" },
  labelText: { color: ON_PANEL, fontSize: 11, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase" },
  pause: { position: "absolute", right: 8, bottom: 8, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: CHIP },
  retry: { position: "absolute", alignSelf: "center", top: "44%", minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: 22, backgroundColor: CHIP },
  retryText: { color: ON_PANEL, fontSize: 14, fontWeight: "700" },
  views: { flexDirection: "row", gap: 3, minHeight: 44 },
  view: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  selectedView: { backgroundColor: c.green },
  viewText: { color: c.muted, fontSize: 13, fontWeight: "600" },
  selectedViewText: { color: c.canvas },
});
