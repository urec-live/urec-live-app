import { SplitNavigationContext } from "@/components/navigation/split-navigation-context";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Switch } from "react-native";

import Profile from "@/app/(tabs)/(profile)/profile";
import SessionSettings from "@/app/(tabs)/(profile)/profile/sessions";
import ProfileSettings from "@/app/(tabs)/(profile)/profile/settings";
import NewSplit from "@/screens/workout-splits/new";
import { clearCache } from "@/services/resourceCache";

jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => mockRouter,
    // Behave like a first focus: run the effect once on mount
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => false }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const mockMember = { username: "jdoe", email: "jdoe@example.com" };
let mockUser: typeof mockMember | null = mockMember;
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ signOut: jest.fn(), user: mockUser }),
}));
jest.mock("@/components/GuestSignIn", () => ({ __esModule: true, default: () => null }));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ resetWorkout: jest.fn(), workoutHistory: [], flushPendingSessions: jest.fn() }) }));
let mockActivePlan: { name: string } | null = null;
jest.mock("@/contexts/PlanContext", () => ({ usePlan: () => ({ activePlan: mockActivePlan }) }));

// The stats widgets aren't under test here
jest.mock("@/components/StatsCard", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/StreakDisplay", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/WeeklyChart", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/PRList", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/BadgeGrid", () => ({ __esModule: true, default: () => null }));
jest.mock("@/services/sessionAPI", () => ({
  sessionAPI: {
    getMyHistory: () => Promise.resolve({ content: [], totalPages: 1 }),
    getMyStats: () => Promise.resolve(null),
    getMyPRs: () => Promise.resolve([]),
    getCalendar: () => Promise.resolve({ workoutDates: [] }),
  },
}));
jest.mock("@/services/badgeAPI", () => ({ badgeAPI: { getMyBadges: () => Promise.resolve({ earned: [] }) } }));

const mockDeleteAccount = jest.fn();
jest.mock("@/services/authAPI", () => ({
  authAPI: { deleteAccount: () => mockDeleteAccount() },
}));

const mockUpdateMyProfile = jest.fn();
jest.mock("@/services/socialAPI", () => ({
  socialAPI: { updateMyProfile: (...args: unknown[]) => mockUpdateMyProfile(...args) },
}));

const switchNamed = (label: string) =>
  screen.UNSAFE_getAllByType(Switch).find((s) => s.props.accessibilityLabel === label)!;
const publicSwitch = () => switchNamed("Public profile");

describe("Profile settings", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockUser = mockMember;
    mockActivePlan = null;
    // Saved profile data would otherwise carry over from the previous test
    await clearCache();
  });

  function renderSettings() {
    return render(<ProfileSettings />);
  }

  it("has the workout plan in Settings, not in Your Progress", async () => {
    const profile = render(<Profile />);
    expect(await screen.findByRole("header", { name: "Workout Calendar" })).toBeTruthy();
    expect(screen.getByText("Weekly goal streak")).toBeTruthy();
    expect(screen.getByText("Your Progress")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Training progress" })).toBeTruthy();
    expect(screen.queryByText("Workout plan")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Settings" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/profile/settings");
    expect(screen.queryByText("UREC AI")).toBeNull();
    await act(async () => {});
    profile.unmount();

    renderSettings();
    expect(screen.getByText("My gym")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Workout splits" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/(tabs)/(profile)/workout-splits");
    expect(screen.getByText("Set your weekly workout schedule")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Workout plan" }));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/profile/plan");
    expect(screen.getByText("Public profile")).toBeTruthy();
    expect(screen.getByText("My equipment reports")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
    expect(screen.queryByText("UREC AI")).toBeNull();
  });

  it("names the current split under Workout plan", () => {
    mockActivePlan = { name: "Push Pull Legs" };
    renderSettings();
    expect(screen.getByRole("button", { name: "Workout plan" })).toHaveTextContent(/Push Pull Legs/);
  });

  it("keeps the workout plan on a guest's Profile, since guests have no Settings", () => {
    mockUser = null;
    render(<Profile />);
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Workout plan" }));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/profile/plan");
  });

  it("opens the Sessions placeholder, which has a way back", () => {
    const settings = renderSettings();
    fireEvent.press(screen.getByRole("button", { name: "Sessions" }));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/profile/sessions");
    settings.unmount();

    render(<SessionSettings />);
    expect(screen.getByRole("header", { name: "Sessions" })).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("previews the chosen split from Workout Splits without onboarding steps, and goes back there", () => {
    render(<SplitNavigationContext.Provider value="profile"><NewSplit /></SplitNavigationContext.Provider>);
    expect(screen.getByRole("header", { name: "Add a split" })).toBeTruthy();
    const preview = screen.getByRole("button", { name: "Preview weekly draft" });
    expect(preview).toBeDisabled();
    expect(screen.queryByText(/Step [0-9] of/)).toBeNull();
    fireEvent.press(screen.getByRole("radio", { name: /Upper Lower/ }));
    fireEvent.press(preview);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/(tabs)/(profile)/workout-splits/draft",
      params: { split: "upper-lower" },
    });
    fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/(tabs)/(profile)/workout-splits");
  });

  it("requires confirmation and lets the user retry a failed deletion", async () => {
    mockDeleteAccount.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
    renderSettings();
    fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
    const submit = () => screen.getByRole("button", { name: "Permanently delete account" });
    fireEvent.press(submit());
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await act(async () => { fireEvent.press(submit()); });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(submit()); });
    expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace).toHaveBeenCalledWith("/workout");
  });

  it("opens My equipment reports", () => {
    renderSettings();

    fireEvent.press(screen.getByText("My equipment reports"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(tabs)/(profile)/my-reports");
  });

  it("saves the Public Profile switch", async () => {
    mockUpdateMyProfile.mockResolvedValue({});
    const settings = renderSettings();
    expect(publicSwitch().props.value).toBe(false);

    await act(async () => {
      fireEvent(publicSwitch(), "valueChange", true);
    });

    expect(mockUpdateMyProfile).toHaveBeenCalledWith({ profileVisibility: "PUBLIC" });
    expect(publicSwitch().props.value).toBe(true);
    settings.unmount();
    renderSettings();
    expect(publicSwitch().props.value).toBe(true);
  });

  it("puts the Public Profile switch back if saving fails", async () => {
    mockUpdateMyProfile.mockRejectedValue(new Error("offline"));
    renderSettings();

    await act(async () => {
      fireEvent(publicSwitch(), "valueChange", true);
    });

    expect(publicSwitch().props.value).toBe(false);
  });
});
