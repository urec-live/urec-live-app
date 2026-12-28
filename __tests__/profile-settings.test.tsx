import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Switch } from "react-native";

import Profile from "@/app/(tabs)/(profile)/profile";
import ProfileSettings from "@/app/(tabs)/(profile)/profile/settings";
import NewSplit from "@/app/workout-splits/new";
import { clearCache } from "@/services/resourceCache";

jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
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

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ signOut: jest.fn(), user: { username: "jdoe", email: "jdoe@example.com" } }),
}));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ resetWorkout: jest.fn(), workoutHistory: [], flushPendingSessions: jest.fn() }) }));
jest.mock("@/contexts/PlanContext", () => ({ usePlan: () => ({ activePlan: null }) }));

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
    // Saved profile data would otherwise carry over from the previous test
    await clearCache();
  });

  function renderSettings() {
    return render(<ProfileSettings />);
  }

  it("opens the workout plan from Your Progress and keeps it out of Settings", async () => {
    const profile = render(<Profile />);
    expect(await screen.findByRole("header", { name: "Workout Calendar" })).toBeTruthy();
    expect(screen.getByText("Weekly goal streak")).toBeTruthy();
    expect(screen.getByText("Your Progress")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Workout plan" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/settings/plan");
    fireEvent.press(screen.getByRole("button", { name: "Settings" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/profile/settings");
    expect(screen.queryByText("UREC AI")).toBeNull();
    await act(async () => {});
    profile.unmount();

    renderSettings();
    expect(screen.getByText("My gym")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Workout splits" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/workout-splits");
    expect(screen.getByText("Public profile")).toBeTruthy();
    expect(screen.getByText("My equipment reports")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
    expect(screen.queryByText("Workout plan")).toBeNull();
    expect(screen.queryByText("UREC AI")).toBeNull();
  });

  it("previews the chosen split from Workout Splits without onboarding steps, and goes back there", () => {
    render(<NewSplit />);
    expect(screen.getByRole("header", { name: "Add a split" })).toBeTruthy();
    const preview = screen.getByRole("button", { name: "Preview weekly draft" });
    expect(preview).toBeDisabled();
    expect(screen.queryByText(/Step [0-9] of/)).toBeNull();
    fireEvent.press(screen.getByRole("radio", { name: /Upper Lower/ }));
    fireEvent.press(preview);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/workout-splits/draft",
      params: { split: "upper-lower" },
    });
    fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout-splits");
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
