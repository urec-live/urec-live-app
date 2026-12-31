import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from 'react-native';
import React from "react";

import RootLayout from "@/app/_layout";
import * as SplashScreen from "expo-splash-screen";
import { cacheKeys, setCacheGymScope } from "@/services/cachedResources";

let mockUser: { username: string } | null = null;
let mockGym: { id: number; name: string } | null = null;
let mockGymLoading = false;
let mockAuthLoading = false;
let mockPathname = "/";
const mockLiveUpdates = jest.fn();
const mockNavigate = jest.fn();

const passThrough = ({ children }: { children?: React.ReactNode }) => <>{children}</>;

jest.mock("expo-router", () => {
  const { Text: RNText } = jest.requireActual("react-native");
  const Stack = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  function Screen({ name }: { name: string }) {
    return <RNText>{`screen:${name}`}</RNText>;
  }
  function Protected({ guard, children }: { guard: boolean; children?: React.ReactNode }) {
    return guard ? <>{children}</> : null;
  }
  Stack.Screen = Screen;
  Stack.Protected = Protected;
  return {
    Stack,
    router: { navigate: mockNavigate },
    usePathname: () => mockPathname,
    useSegments: () => mockPathname.startsWith('/onboarding') ? ['onboarding'] : ['(tabs)'],
    Link: ({ children }: { children?: React.ReactNode }) => <RNText>{children}</RNText>,
  };
});
jest.mock("../contexts/AuthContext", () => ({
  AuthProvider: passThrough,
  useAuth: () => ({ loading: mockAuthLoading, user: mockUser }),
}));
jest.mock("@/contexts/GymContext", () => ({
  GymProvider: passThrough,
  useGym: () => ({ gym: mockGym, loading: mockGymLoading }),
}));
jest.mock("../contexts/WorkoutContext", () => ({ WorkoutProvider: passThrough }));
jest.mock("../contexts/PlanContext", () => ({ PlanProvider: passThrough }));
jest.mock("../contexts/HelpRequestContext", () => ({ HelpRequestProvider: passThrough }));
jest.mock("@/hooks/useLiveMachineUpdates", () => ({
  useLiveMachineUpdates: (...args: unknown[]) => mockLiveUpdates(...args),
}));
jest.mock("../components/BackendUnreachableNotice", () =>
  function BackendUnreachableNotice() {
    const { Text: RNText } = jest.requireActual("react-native");
    return <RNText>backend notice</RNText>;
  },
);
jest.mock("../components/HelpRequestBanner", () => () => null);
jest.mock("../components/DailyWorkoutSummary", () => () => null);
jest.mock("../components/ActiveExerciseTracker", () => () => null);
jest.mock("react-native-reanimated", () => ({}));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("expo-splash-screen", () => ({
  setOptions: jest.fn(),
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaProvider: passThrough, SafeAreaView: passThrough }));
jest.mock("@/hooks/use-color-scheme", () => ({ useColorScheme: () => "light" }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

/** The root layout after merging main's gym settings (#24) with this branch */
describe("Root layout", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    mockUser = { username: "sam" };
    mockGym = { id: 7, name: "UREC" };
    mockGymLoading = false;
    mockAuthLoading = false;
    mockPathname = "/";
    setCacheGymScope(null);
  });
  afterEach(() => jest.restoreAllMocks());

  it("keys saved machine data by the member's gym", async () => {
    render(<RootLayout />);
    await act(async () => {});
    expect(cacheKeys.machines).toBe("machines@7");

    mockGym = null;
    render(<RootLayout />);
    await act(async () => {});
    expect(cacheKeys.machines).toBe("machines@none");
  });

  it("keeps machine statuses live for a signed-in member", async () => {
    render(<RootLayout />);
    await act(async () => {});
    expect(mockLiveUpdates).toHaveBeenLastCalledWith(true);
  });

  it("puts only onboarding above the tabs", async () => {
    render(<RootLayout />);
    await act(async () => {});
    expect(screen.getAllByText(/^screen:/).map(node => node.props.children)).toEqual(["screen:(tabs)", "screen:onboarding"]);

    mockUser = null;
    screen.rerender(<RootLayout />);
    expect(screen.getAllByText(/^screen:/).map(node => node.props.children)).toEqual(["screen:(tabs)", "screen:onboarding"]);
  });

  it("keeps Matt available without letting a saved preference override startup", async () => {
    await AsyncStorage.setItem("matt:enabled:sam", "true");
    try {
      render(<RootLayout />);
    await act(async () => {});
      await act(async () => {});
      expect(screen.getByText("screen:(tabs)")).toBeTruthy();
      expect(screen.queryByText("screen:matt")).toBeNull();
      expect(mockNavigate).not.toHaveBeenCalled();
    } finally {
      await AsyncStorage.removeItem("matt:enabled:sam");
    }
  });

  it("shows the unreachable notice on the sign-in screen", async () => {
    mockUser = null;
    render(<RootLayout />);
    await act(async () => {});

    expect(screen.getByText("backend notice")).toBeTruthy();
    expect(screen.getByText("screen:(tabs)")).toBeTruthy();
    expect(mockLiveUpdates).toHaveBeenLastCalledWith(false);
  });

  it("keeps the tab navigator mounted when a gym is missing", async () => {
    mockGym = null;
    mockPathname = "/equipment";
    render(<RootLayout />);
    await act(async () => {});

    expect(screen.getByText("screen:(tabs)")).toBeTruthy();
    expect(screen.getByText("backend notice")).toBeTruthy();
  });

  it("waits for session and gym restoration before mounting the tab navigator", async () => {
    mockUser = null;
    mockAuthLoading = true;
    mockGym = null;
    mockGymLoading = true;
    render(<RootLayout />);
    await act(async () => {});

    expect(screen.queryByText("screen:(tabs)")).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    mockUser = { username: "sam" };
    mockAuthLoading = false;
    screen.rerender(<RootLayout />);
    expect(screen.queryByText("screen:(tabs)")).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    mockGym = { id: 7, name: "UREC" };
    mockGymLoading = false;
    screen.rerender(<RootLayout />);
    expect(screen.getByText("screen:(tabs)")).toBeTruthy();
    expect(cacheKeys.machines).toBe("machines@7");
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    fireEvent(screen.getByTestId('startup-reveal'), 'layout');
    await waitFor(() => expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1));
  });

  it.each([null, { username: "sam" }])("shows home after restoration resolves without a gym for %p", async user => {
    mockUser = user;
    mockGym = null;
    mockGymLoading = true;
    render(<RootLayout />);
    await act(async () => {});
    expect(screen.queryByText("screen:(tabs)")).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    mockGymLoading = false;
    screen.rerender(<RootLayout />);
    expect(screen.getByText("screen:(tabs)")).toBeTruthy();
    expect(cacheKeys.machines).toBe("machines@none");
    fireEvent(screen.getByTestId('startup-reveal'), 'layout');
    await waitFor(() => expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1));
  });

  it('reveals without motion when Reduce Motion is enabled and ignores repeated layouts', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    render(<RootLayout />);
    await act(async () => {});
    fireEvent(screen.getByTestId('startup-reveal'), 'layout');
    await waitFor(() => expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1));
    expect(timing).not.toHaveBeenCalled();
    fireEvent(screen.getByTestId('startup-reveal'), 'layout');
    await act(async () => {});
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });
});

jest.mock("@/components/profile/GuestBackup", () => ({ GuestBackupWorker: () => null }));

jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
