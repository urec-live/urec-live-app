import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import WeeklyWorkoutGoal from "../components/WeeklyWorkoutGoal";
import { workoutFriendsAPI } from "../services/workoutFriendsAPI";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock("@react-navigation/native", () => {
  const navigation = { addListener: jest.fn(() => () => {}) };
  return { useNavigation: () => navigation };
});
jest.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "Alex" } }) }));
jest.mock("../contexts/WorkoutContext", () => ({ useWorkout: () => ({ workoutHistory: [] }) }));
jest.mock("../hooks/useCachedResource", () => {
  const revalidate = jest.fn();
  return { useCachedResource: () => ({ data: [], revalidate }) };
});
jest.mock("../services/cachedResources", () => ({ cacheKeys: { user: jest.fn() }, STALE_MS: {} }));
jest.mock("../services/workoutFriendsAPI", () => ({ workoutFriendsAPI: { syncTarget: jest.fn() } }));
jest.mock("../components/WorkoutFriends", () => () => null);

it("discards a selection on close and applies it only when Save goal is pressed", async () => {
  render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 400, height: 850 },
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    }}>
      <WeeklyWorkoutGoal />
    </SafeAreaProvider>,
  );

  const edit = await screen.findByRole("button", { name: "Edit target" });
  fireEvent.press(edit);
  fireEvent.press(screen.getByRole("button", { name: "4 workout days per week" }));
  expect(screen.getByText("4 days a week")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Close weekly workout goal" }));
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();

  fireEvent.press(edit);
  expect(screen.getByRole("button", { name: "4 workout days per week", selected: false })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "4 workout days per week" }));
  fireEvent.press(screen.getByRole("button", { name: "Save goal" }));

  expect(await screen.findByText("0 of 4 workout days this week")).toBeTruthy();
  expect(AsyncStorage.setItem).toHaveBeenCalledWith("weekly_workout_targets:Alex", expect.stringContaining(":4"));
  expect(workoutFriendsAPI.syncTarget).toHaveBeenCalledWith(4);
});
