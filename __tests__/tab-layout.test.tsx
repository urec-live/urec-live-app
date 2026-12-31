import { act, render, waitFor } from "@testing-library/react-native";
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
let mockTabs: { screenOptions: { tabBarStyle: ViewStyle }; screens: ScreenProps[]; fadeOnReset: boolean };
let mockGym: { id: number; name: string } | null = null;

jest.mock("expo-router", () => {
  const ReactActual = jest.requireActual("react");
  function Tabs({ screenOptions, children }: { screenOptions: { tabBarStyle: ViewStyle }; children?: React.ReactNode }) {
    const screens: ScreenProps[] = [];
    ReactActual.Children.forEach(children, (child: React.ReactElement<ScreenProps>) => screens.push(child.props));
    const { TabResetFadeContext } = jest.requireActual("@/components/navigation/transitions");
    mockTabs = { screenOptions, screens, fadeOnReset: ReactActual.useContext(TabResetFadeContext) };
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

  it("hides League while keeping its route; shows Explore for members with a gym", () => {
    asPlatform("android");
    render(<TabLayout />);
    const shown = () => mockTabs.screens.filter((s) => s.options?.href !== null).map((s) => s.name.replace(/[()]/g, ""));

    expect(shown()).toEqual(["workout", "history", "ai", "profile"]);
    expect(mockTabs.screens.find((s) => s.name === "(league)")?.options?.href).toBeNull();

    mockGym = { id: 1, name: "UREC" };
    render(<TabLayout />);
    expect(shown()).toEqual(["workout", "equipment", "history", "ai", "profile"]);
  });

  it.each(["workout", "profile"])("does not navigate or reset when %s home is already selected", (home) => {
    render(<TabLayout />);
    const tab = mockTabs.screens.find(({ name }) => name === `(${home})`)!;
    const dispatch = jest.fn();
    const preventDefault = jest.fn();
    const state = { key: "tabs", index: 0, routes: [{ name: `(${home})`, state: {
      index: 0, routes: [{ name: home, state: { index: 0, routes: [{ name: "index", key: "existing-home" }] } }],
    } }] };
    tab.listeners!({ navigation: { dispatch, getState: () => state } }).tabPress({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each(["workout", "profile"])("allows an ordinary switch to %s without resetting its stack", (home) => {
    render(<TabLayout />);
    const tab = mockTabs.screens.find(({ name }) => name === `(${home})`)!;
    const dispatch = jest.fn();
    const state = { key: "tabs", index: 0, routes: [
      { name: "(history)" },
      { name: `(${home})`, state: { index: 0, routes: [
        { name: home, state: { index: 1, routes: [{ name: "index", key: "existing-home" }, { name: "details" }] } },
      ] } },
    ] };
    const preventDefault = jest.fn();
    tab.listeners!({ navigation: { dispatch, getState: () => state } }).tabPress({ preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("resets both Profile stacks when its native tab is pressed", async () => {
    render(<TabLayout />);
    const profile = mockTabs.screens.find(({ name }) => name === "(profile)")!;
    const dispatch = jest.fn();
    const preventDefault = jest.fn();
    act(() => { profile.listeners!({ navigation: { dispatch, getState: () => ({ key: "tabs", index: 0, routes: [{ name: "(profile)", state: { routes: [{ name: "settings/plan" }] } }] }) } }).tabPress({ preventDefault }); });
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    expect(mockTabs.fadeOnReset).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({
      target: "tabs",
      payload: expect.objectContaining({
        name: "(profile)",
        params: { state: { routes: [{ name: "profile", state: { routes: [{ name: "index" }] } }] } },
      }),
    }));
  });

  it("resets Workout only when its already-selected tab is tapped again", async () => {
    render(<TabLayout />);
    const workout = mockTabs.screens.find(({ name }) => name === "(workout)")!;
    const dispatch = jest.fn();
    const state = { key: "tabs", index: 1, routes: [
      { name: "(equipment)", key: "explore" },
      { name: "(workout)", key: "workout-tab", state: { key: "workout-stack", index: 0, routes: [
        { name: "workout", state: { index: 1, routes: [{ name: "index" }, { name: "library" }] } },
      ] } },
    ] };
    act(() => workout.listeners!({ navigation: { dispatch, getState: () => state } }).tabPress({ preventDefault: jest.fn() }));

    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    expect(dispatch.mock.calls[0][0]).toMatchObject({
      type: "NAVIGATE", target: "tabs", payload: {
        name: "(workout)", params: { state: { routes: [{ name: "workout", state: { routes: [{ name: "index" }] } }] } },
      },
    });
  });

});

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "sam" } }),
}));
