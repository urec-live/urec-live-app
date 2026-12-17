import { render } from "@testing-library/react-native";
import { CommonActions, StackActions, StackRouter, TabRouter } from "@react-navigation/routers";
import React from "react";
import { Platform, StyleSheet, type ViewStyle } from "react-native";

import TabLayout from "@/app/(tabs)/_layout";

type ScreenProps = {
  name: string;
  options?: { href?: string | null };
  listeners?: (props: {
    navigation: { getState: () => unknown; dispatch: jest.Mock };
  }) => { tabPress: (event: { preventDefault: () => void }) => void };
};
let mockTabs: { screenOptions: { tabBarStyle: ViewStyle }; screens: ScreenProps[] };
let mockGym: { id: number; name: string } | null = null;

jest.mock("expo-router", () => {
  const ReactActual = jest.requireActual("react");
  function Tabs({ screenOptions, children }: { screenOptions: { tabBarStyle: ViewStyle }; children?: React.ReactNode }) {
    const screens: ScreenProps[] = [];
    ReactActual.Children.forEach(children, (child: React.ReactElement<ScreenProps>) => screens.push(child.props));
    mockTabs = { screenOptions, screens };
    return null;
  }
  Tabs.Screen = function Screen() {
    return null;
  };
  return { Tabs };
});
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: mockGym }) }));
jest.mock("expo-blur", () => ({ BlurView: () => null }));

// What React Navigation 7's BottomTabBar does: its own height and safe-area inset first, the app's
// tabBarStyle last, so a key in tabBarStyle wins even when its value is undefined
const tabBarAsDrawn = (): ViewStyle =>
  StyleSheet.flatten([{ height: 83, paddingBottom: 34 }, mockTabs.screenOptions.tabBarStyle]);

const asPlatform = (os: typeof Platform.OS) => jest.replaceProperty(Platform, "OS", os);

beforeEach(() => {
  mockGym = null;
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("tab bar", () => {
  it.each(["android", "ios"] as const)("keeps React Navigation's height and bottom inset on %s", (os) => {
    asPlatform(os);
    render(<TabLayout />);

    // #24 set both to undefined on phones, and the bar collapsed to nothing: no way to reach Profile
    expect(tabBarAsDrawn()).toMatchObject({ height: 83, paddingBottom: 34 });
  });

  it("is a fixed 64 px with its own padding on web", () => {
    asPlatform("web");
    render(<TabLayout />);

    expect(tabBarAsDrawn()).toMatchObject({ height: 64, paddingBottom: 8 });
  });

  it("always shows Workout, History, League and Profile; AI for every member and Equipment only with a gym", () => {
    asPlatform("android");
    render(<TabLayout />);
    const shown = () => mockTabs.screens.filter((s) => s.options?.href !== null).map((s) => s.name);

    expect(shown()).toEqual(["workout", "history", "league", "ai", "profile"]);

    mockGym = { id: 1, name: "UREC" };
    render(<TabLayout />);
    expect(shown()).toEqual(["workout", "equipment", "history", "league", "ai", "profile"]);
  });

  it.each(["index", "settings"] as const)(
    "returns from Workout to Profile home with Settings open and %s as the Profile stack root",
    (initialRouteName) => {
      render(<TabLayout />);
      const profile = mockTabs.screens.find(({ name }) => name === "profile")!;
      const profileRouter = StackRouter({ initialRouteName });
      const profileOptions = { routeNames: ["index", "settings"], routeParamList: {}, routeGetIdList: {} };
      const profileRoot = profileRouter.getInitialState(profileOptions);
      const settingsStack = initialRouteName === "settings" ? profileRoot
        : profileRouter.getRehydratedState(
          profileRouter.getStateForAction(profileRoot, StackActions.push("settings"), profileOptions)!,
          profileOptions,
        );

      const tabRouter = TabRouter({ initialRouteName: "profile" });
      const tabOptions = { routeNames: ["workout", "profile"], routeParamList: {}, routeGetIdList: {} };
      const tabs = tabRouter.getInitialState(tabOptions);
      const profileRoute = { ...tabs.routes[1], state: settingsStack };
      const workout = tabRouter.getStateForAction(
        { ...tabs, routes: [tabs.routes[0], profileRoute] },
        CommonActions.navigate("workout"),
        tabOptions,
      )!;
      if (workout.stale !== false) throw new Error("Expected the Workout tab to be active");
      expect(workout.routes[workout.index].name).toBe("workout");
      expect(profileRoute.state.routes[profileRoute.state.index].name).toBe("settings");

      const dispatch = jest.fn();
      const preventDefault = jest.fn();
      profile.listeners!({ navigation: { dispatch, getState: () => workout } }).tabPress({ preventDefault });
      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenCalledTimes(1);
      const action = dispatch.mock.calls[0][0];
      expect(action.target).toBe(workout.key);
      const returned = tabRouter.getStateForAction(workout, action, tabOptions)!;
      if (returned.stale !== false) throw new Error("Expected the Profile tab to be active");
      const active = returned.routes[returned.index];
      expect(active.name).toBe("profile");
      const params = active.params as { state: { routes: { name: string }[] } };
      const profileHome = profileRouter.getStateForAction(
        settingsStack, CommonActions.reset(params.state), profileOptions,
      );
      expect(profileHome?.routes.map(({ name }) => name)).toEqual(["index"]);
    },
  );
});

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "sam" } }),
}));
