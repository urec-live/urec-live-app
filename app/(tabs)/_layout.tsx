import { useEffect, useState } from "react";
import { FADE_DURATION_MS, TabResetFadeContext } from "@/components/navigation/transitions";
import { useAppColors, useDisplay } from '@/contexts/DisplayContext';
import { useAuth } from "@/contexts/AuthContext";
// urec-live-app/app/(tabs)/_layout.tsx

import { CommonActions } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import { Platform, StyleSheet, View } from "react-native";

import { MattAvatar } from "@/components/matt/MattAvatar";
import { useGym } from "@/contexts/GymContext";
import { mixColor } from "@/constants/displayTheme";

export const unstable_settings = { initialRouteName: "(workout)" };

type RouteState = {
  index?: number;
  routes: readonly { name: string; state?: RouteState }[];
};

function tabHasHome(state: RouteState, tab: string, home: string) {
  const route = state.routes.find(({ name }) => name === tab);
  if (!route) return false;
  // An uninitialized tab will use its declared initial route.
  if (!route.state) return true;
  const page = route.state.routes[route.state.index ?? 0];
  if (page?.name !== home) return false;
  const screen = page.state?.routes[page.state.index ?? 0];
  return !screen || screen.name === "index";
}

function isTabHome(state: RouteState, tab: string, home: string) {
  const selectedTab = state.routes[state.index ?? 0];
  if (selectedTab?.name !== tab) return false;
  const page = selectedTab.state?.routes[selectedTab.state.index ?? 0];
  if (page?.name !== home) return false;
  const screen = page.state?.routes[page.state.index ?? 0];
  return !screen || screen.name === "index";
}

export default function TabLayout() {
  const themeColors = useAppColors();
  const [tabReset, setTabReset] = useState<{ navigate: () => void } | null>(null);
  useEffect(() => {
    if (!tabReset) return;
    // The descendants have committed their fade options before navigation runs.
    let frame: number;
    let timer: ReturnType<typeof setTimeout> | undefined;
    frame = requestAnimationFrame(() => {
      // Allow native screen options to reach UIKit before changing stack state.
      frame = requestAnimationFrame(() => {
        tabReset.navigate();
        timer = setTimeout(() => setTabReset(null), FADE_DURATION_MS + 100);
      });
    });
    return () => { cancelAnimationFrame(frame); if (timer) clearTimeout(timer); };
  }, [tabReset]);
  const resetWithFade = (navigate: () => void) => setTabReset({ navigate });

  const { dark } = useDisplay();
  const { user } = useAuth();
  const { gym } = useGym();
  const iconBackground = (focused: boolean) => ({
    width: 40, height: 30, borderRadius: 10, alignItems: "center" as const, justifyContent: "center" as const,
    backgroundColor: focused && !dark ? mixColor(themeColors.paper, themeColors.green, 0.12) : "transparent",
  });
  return (
    <TabResetFadeContext.Provider value={tabReset !== null}>
    <Tabs
      initialRouteName="(workout)"
      // Keep nested native stacks attached while their scene opacity animates.
      detachInactiveScreens={false}
      screenListeners={({ navigation, route }) => ({
        tabPress: (event) => {
          // Workout/Profile handle their two nested stacks below. Other tabs keep
          // their details on switches, but reselecting their tab returns home.
          if (route.name === "(workout)" || route.name === "(profile)") return;
          const state = navigation.getState();
          const selected = state.routes[state.index];
          if (selected.key !== route.key) return;
          event.preventDefault();
          const home = route.name.replace(/[()]/g, "");
          if (tabHasHome(state, route.name, home)) return;
          resetWithFade(() => navigation.dispatch({
            ...CommonActions.navigate(route.name, { state: { routes: [{ name: home }] } }),
            target: state.key,
          }));
        },
      })}
      screenOptions={{
        // Mount tab stacks before the first fade so their native content is ready.
        lazy: false,
        animation: "fade",
        transitionSpec: { animation: "timing", config: { duration: FADE_DURATION_MS } },
        headerShown: false,
        tabBarStyle: {
          backgroundColor: themeColors.paper,
          borderTopWidth: 1,
          borderTopColor: themeColors.line,
          elevation: 0,
          paddingTop: 7,
          // Web only. On a phone, even `height: undefined` here replaces the height and bottom inset
          // React Navigation works out, and the tab bar collapses to nothing.
          ...(Platform.OS === "web" && { height: 64, paddingBottom: 8 }),
        },
        tabBarBackground: () => (
          <BlurView
            intensity={60}
            tint={dark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        ),
        tabBarActiveTintColor: themeColors.green,
        tabBarInactiveTintColor: themeColors.muted,
        tabBarLabelPosition: "below-icon",
        tabBarIconStyle: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: "600", textAlign: "center", marginTop: 2 },
      }}
    >
      <Tabs.Screen
        name="index" // This is the redirect file
        options={{
          title: "Home Redirect", // Temporary title for clarity
          href: null, // FIX: This hides the tab from the tab bar.
        }}
      />
      <Tabs.Screen
        name="(workout)"
        listeners={({ navigation }) => ({
          tabPress: (event) => {
            event.preventDefault();
            if (isTabHome(navigation.getState(), "(workout)", "workout")) return;
            // Return home through both Workout stacks, including library/equipment pages.
            const state = navigation.getState();
            const atHome = tabHasHome(state, "(workout)", "workout");
            const navigate = () => navigation.dispatch({
              ...CommonActions.navigate("(workout)", atHome ? undefined : { state: { routes: [{ name: "workout", state: { routes: [{ name: "index" }] } }] } }),
              target: state.key,
            });
            if (atHome) navigate();
            else resetWithFade(navigate);
          },
        })}
        options={{
          title: "Workout",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={iconBackground(focused)}>
            <MaterialCommunityIcons name="dumbbell" size={size} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(equipment)"
        options={{
          title: "Explore",
          href: !user || gym ? undefined : null,
          tabBarIcon: ({ color, size, focused }) => (
            <View style={iconBackground(focused)}>
            <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <MaterialCommunityIcons name="compass-outline" size={size} color={color} />
              <View style={{ position: "absolute", right: -3, bottom: -1, backgroundColor: themeColors.paper, borderRadius: 7, padding: 1 }}>
                <MaterialCommunityIcons name="dumbbell" size={12} color={color} />
              </View>
            </View>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(history)"
        options={{
          title: "History",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={iconBackground(focused)}>
            <MaterialCommunityIcons name="history" size={size} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(league)"
        options={{
          title: "League",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={iconBackground(focused)}>
            <MaterialCommunityIcons name="trophy" size={size} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(ai)"
        options={{
          title: "AI",
          tabBarHideOnKeyboard: false,
          tabBarIcon: ({ focused, size }) => (
            <View style={iconBackground(focused)}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ opacity: focused ? 1 : 0.65 }}>
              <MattAvatar size={size + 4} />
            </View>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(profile)"
        listeners={({ navigation }) => ({
          tabPress: (event) => {
            event.preventDefault();
            if (isTabHome(navigation.getState(), "(profile)", "profile")) return;
            // Select Profile and reset its nested stack in the same action.
            const state = navigation.getState();
            const atHome = tabHasHome(state, "(profile)", "profile");
            const navigate = () => navigation.dispatch({
              ...CommonActions.navigate("(profile)", atHome ? undefined : { state: { routes: [{ name: "profile", state: { routes: [{ name: "index" }] } }] } }),
              target: state.key,
            });
            if (atHome) navigate();
            else resetWithFade(navigate);
          },
        })}
        options={() => ({
          title: "Profile",
          popToTopOnBlur: true,
          tabBarIcon: ({ color, size, focused }) => (
            <View style={iconBackground(focused)}>
            <MaterialCommunityIcons
              name="account-circle"
              size={size}
              color={color}
            />
            </View>
          ),
        })}
      />
    </Tabs>
    </TabResetFadeContext.Provider>
  );
}
