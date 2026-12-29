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

  const { dark } = useDisplay();
  const { user } = useAuth();
  const { gym } = useGym();
  const iconBackground = (focused: boolean) => ({
    width: 40, height: 30, borderRadius: 10, alignItems: "center" as const, justifyContent: "center" as const,
    backgroundColor: focused && !dark ? mixColor(themeColors.paper, themeColors.green, 0.12) : "transparent",
  });
  return (
    <Tabs
      initialRouteName="(workout)"
      screenOptions={{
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
            navigation.dispatch({
              ...CommonActions.navigate("(workout)", { state: { routes: [{ name: "workout", state: { routes: [{ name: "index" }] } }] } }),
              target: navigation.getState().key,
            });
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
            navigation.dispatch({
              ...CommonActions.navigate("(profile)", { state: { routes: [{ name: "profile", state: { routes: [{ name: "index" }] } }] } }),
              target: navigation.getState().key,
            });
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
  );
}
