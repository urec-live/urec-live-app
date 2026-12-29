import "react-native-gesture-handler/jestSetup";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";

import SplitPlan from "@/screens/workout-splits/[id]";
import type { SplitList, WorkoutPlanResponse } from "@/services/planAPI";
import { clearCache, peekCached, writeCached } from "@/services/resourceCache";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockId = "2";
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: mockId }) }));
jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => false,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@/components/PlanExercisePicker", () => ({ __esModule: true, default: () => null }));

const plan = (id: number, name: string, active: boolean, label: string) => ({
  id, name, active, visibility: "PRIVATE", createdAt: "", updatedAt: "",
  days: [{ id: id * 10, dayOfWeek: 1, label, items: [
    { id: id * 100, exerciseId: id * 5, exerciseName: `${label} press`, muscleGroup: "Chest", equipmentType: "BARBELL", targetCount: 1, sortOrder: 0, plannedSets: 3 },
  ] }],
}) as WorkoutPlanResponse;
const ppl = plan(1, "Push Pull Legs", true, "Push");
const upperLower = plan(2, "Upper Lower", false, "Upper");
const listOf = (...splits: WorkoutPlanResponse[]): SplitList => ({ limit: 10, splits, switches: [] });
// The current split is another one: the page has to open the split it was asked for
jest.mock("@/contexts/PlanContext", () => {
  const refresh = jest.fn().mockResolvedValue(undefined);
  return { usePlan: () => ({ activePlan: { id: 1, name: "Push Pull Legs", days: [] }, loading: false, refreshActivePlan: refresh, refreshTodayPlan: refresh }) };
});
const mockGetSplits = jest.fn();
const mockUpdate = jest.fn();
const mockCreate = jest.fn();
jest.mock("@/services/planAPI", () => ({ planAPI: {
  getSplits: (...args: unknown[]) => mockGetSplits(...args),
  updatePlan: (...args: unknown[]) => mockUpdate(...args),
  createPlan: (...args: unknown[]) => mockCreate(...args),
} }));

const KEY = "user:sam:splits";
const offline = () => new AxiosError("Network Error", "ERR_NETWORK", { headers: new AxiosHeaders() }, {});

beforeEach(async () => {
  jest.clearAllMocks();
  await clearCache();
  mockId = "2";
  mockGetSplits.mockReset().mockResolvedValue(listOf(ppl, upperLower));
  mockUpdate.mockReset();
});

it("opens the split it was asked for, not the current one, and saves to that split", async () => {
  mockUpdate.mockImplementation((id: number, request: { name: string }) => Promise.resolve({ ...upperLower, id, name: request.name }));
  render(<SplitPlan />);
  expect(screen.getByLabelText("Loading this split")).toBeTruthy();
  const name = await screen.findByLabelText("Plan name");
  expect(name).toHaveDisplayValue("Upper Lower");
  expect(mockGetSplits).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByText("Monday"));
  expect(screen.getByText("Upper press")).toBeTruthy();
  // Opening it changes nothing
  expect(mockUpdate).not.toHaveBeenCalled();

  fireEvent.changeText(name, "Upper Lower 4x");
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(2, {
    name: "Upper Lower 4x",
    days: [{ dayOfWeek: 1, label: "Upper", items: [{ exerciseId: 10, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3 }] }],
  }));
  expect(mockCreate).not.toHaveBeenCalled();
  // The Workout Splits page has the new name before it refetches, and the editor stays open
  await waitFor(() => expect(peekCached<SplitList>(KEY)?.data.splits.map((split) => split.name)).toEqual(["Push Pull Legs", "Upper Lower 4x"]));
  expect(await screen.findByText("Changes save automatically")).toBeTruthy();
  expect(screen.getByLabelText("Plan name")).toHaveDisplayValue("Upper Lower 4x");
});

it("waits for the server's copy instead of opening an older saved one", async () => {
  writeCached(KEY, listOf(ppl, { ...upperLower, name: "Old name" }));
  let answer!: (list: SplitList) => void;
  mockGetSplits.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  render(<SplitPlan />);
  expect(screen.getByLabelText("Loading this split")).toBeTruthy();
  expect(screen.queryByLabelText("Plan name")).toBeNull();
  answer(listOf(ppl, upperLower));
  expect(await screen.findByLabelText("Plan name")).toHaveDisplayValue("Upper Lower");
});

it("says it can't reach the server, and opens the split on Try again", async () => {
  mockGetSplits.mockRejectedValueOnce(offline());
  render(<SplitPlan />);
  expect(await screen.findByRole("alert")).toHaveTextContent(/^Couldn’t load this split\. Can't reach RackHaven right now/);
  fireEvent.press(screen.getByRole("button", { name: "Go back" }));
  expect(mockRouter.back).toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByLabelText("Plan name")).toHaveDisplayValue("Upper Lower");
});

it("says so when the split was deleted on another phone", async () => {
  mockId = "9";
  render(<SplitPlan />);
  expect(await screen.findByRole("alert")).toHaveTextContent("This split was deleted. Go back to see the ones you have.");
  expect(screen.queryByLabelText("Plan name")).toBeNull();
});
