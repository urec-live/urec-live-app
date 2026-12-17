import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AxiosError, AxiosHeaders } from "axios";
import OnboardingSplit from "@/app/onboarding/split";
import { cacheKeys } from "@/services/cachedResources";
import { exerciseAPI, type Exercise } from "@/services/exerciseAPI";
import { planAPI } from "@/services/planAPI";
import { clearCache, peekCached } from "@/services/resourceCache";
import { pushPullLegsPlan, searchSplits, SPLITS } from "@/services/splits";

jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam", email: "sam@example.com" } }) }));
const mockRefreshActivePlan = jest.fn();
const mockRefreshTodayPlan = jest.fn();
jest.mock("@/contexts/PlanContext", () => ({
  usePlan: () => ({ refreshActivePlan: mockRefreshActivePlan, refreshTodayPlan: mockRefreshTodayPlan }),
}));
jest.mock("@/services/exerciseAPI", () => ({ exerciseAPI: { list: jest.fn() } }));
jest.mock("@/services/planAPI", () => ({ planAPI: { createPlan: jest.fn() } }));

const exercise = (id: number, name: string, muscleGroup: string, custom = false): Exercise => ({
  id, name, muscleGroup, custom, equipmentType: "OTHER", trainingType: "STRENGTH", loggingMode: "WEIGHT_REPS", instructions: null, gifUrl: null,
});
// The names the team's exercise catalog uses today
const CATALOG = [
  exercise(1, "Decline Push Up", "Chest"),
  exercise(2, "Bench Press", "Chest"),
  exercise(3, "Dumbbell Fly", "Chest"),
  exercise(4, "Machine Shoulder Press", "Shoulders"),
  exercise(5, "Dumbbell Shoulder Press", "Shoulders"),
  exercise(6, "Cable Lateral Raise", "Shoulders"),
  exercise(7, "Triceps Pushdown", "Triceps"),
  exercise(8, "Parallel Bar Dip", "Triceps"),
  exercise(9, "Back Squat", "Legs"),
];
const answered = (status: number) =>
  new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", { headers: new AxiosHeaders() }, null,
    { status, statusText: "", data: {}, headers: {}, config: { headers: new AxiosHeaders() } });

beforeEach(async () => {
  await clearCache(); await AsyncStorage.clear(); jest.clearAllMocks();
  jest.mocked(exerciseAPI.list).mockResolvedValue({ content: CATALOG, totalPages: 1, totalElements: CATALOG.length });
  jest.mocked(planAPI.createPlan).mockResolvedValue({} as never);
});

it("recommends Push Pull Legs at the top, ends with Custom Split, and is page 4 with Skip but no Back", () => {
  render(<OnboardingSplit />);
  const options = screen.getAllByRole("radio");
  expect(options).toHaveLength(6);
  expect(within(options[0]).getByText("Push Pull Legs")).toBeTruthy();
  expect(within(options[0]).getByText("Recommended")).toBeTruthy();
  expect(options[0].props.accessibilityState.selected).toBe(true);
  expect(within(options[5]).getByText("Custom Split")).toBeTruthy();
  expect(screen.getByLabelText("Page 4 of 4")).toBeTruthy();
  expect(screen.getByText("Skip")).toBeTruthy();
  expect(screen.queryByText("Back")).toBeNull();
});

it("search narrows the list, also by nicknames like PPL", () => {
  render(<OnboardingSplit />);
  const search = screen.getByLabelText("Search splits");
  fireEvent.changeText(search, "upper");
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(screen.getByText("Upper Lower")).toBeTruthy();
  fireEvent.changeText(search, " PPL ");
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(screen.getByText("Push Pull Legs")).toBeTruthy();
  fireEvent.changeText(search, "yoga");
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.getByText("No splits match “yoga”.")).toBeTruthy();
  fireEvent.changeText(search, "");
  expect(screen.getAllByRole("radio")).toHaveLength(6);
});

it("Skip, and Create with any other split, go to the Workout tab without making a plan", () => {
  render(<OnboardingSplit />);
  fireEvent.press(screen.getByText("Skip"));
  expect(mockRouter.dismissTo).toHaveBeenLastCalledWith("/workout");
  fireEvent.press(screen.getByRole("radio", { name: /Full Body/ }));
  fireEvent.press(screen.getByText("Create"));
  expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2);
  expect(planAPI.createPlan).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it("Create with Push Pull Legs makes today a Push day and opens Today's workout", async () => {
  render(<OnboardingSplit />);
  fireEvent.press(screen.getByText("Create"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/workout-session"));
  const plan = jest.mocked(planAPI.createPlan).mock.calls[0][0];
  expect(plan.name).toBe("Push Pull Legs");
  expect(plan.days).toHaveLength(1);
  expect(plan.days[0]).toMatchObject({ dayOfWeek: new Date().getDay() || 7, label: "Push" });
  expect(plan.days[0].items.map(item => [item.exerciseId, item.plannedSets])).toEqual([
    [1, 3], [2, 3], [3, 2], [4, 3], [5, 3], [6, 3], [7, 3], [8, 2],
  ]);
  // The plan is reloaded before leaving, and the Workout tab sits under Today's workout
  expect(mockRefreshActivePlan).toHaveBeenCalled();
  expect(mockRefreshTodayPlan).toHaveBeenCalled();
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout");
  expect(jest.mocked(mockRouter.dismissTo).mock.invocationCallOrder[0]).toBeLessThan(mockRouter.push.mock.invocationCallOrder[0]);
  // Today's workout reuses the exercise list instead of loading it again
  expect(peekCached(cacheKeys.planCatalog("sam"))?.data).toEqual(CATALOG);
});

it("says why the plan wasn't made and stays on the page", async () => {
  jest.mocked(planAPI.createPlan).mockRejectedValueOnce(answered(500)).mockRejectedValueOnce(answered(503));
  render(<OnboardingSplit />);
  fireEvent.press(screen.getByText("Create"));
  expect(await screen.findByText("Couldn't create your plan. Try again, or tap Skip.")).toBeTruthy();
  fireEvent.press(screen.getByText("Create"));
  expect(await screen.findByText("UREC Live isn't responding right now. Try again in a minute.")).toBeTruthy();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});

it("names an exercise that's missing from the exercise list", async () => {
  jest.mocked(exerciseAPI.list).mockResolvedValue({ content: CATALOG.filter(e => e.name !== "Bench Press"), totalPages: 1, totalElements: 8 });
  render(<OnboardingSplit />);
  fireEvent.press(screen.getByText("Create"));
  expect(await screen.findByText("Couldn't find Bench Press in the exercise list.")).toBeTruthy();
  expect(planAPI.createPlan).not.toHaveBeenCalled();
});

it("Android's back button skips instead of returning to page 2", () => {
  const listen = jest.spyOn(BackHandler, "addEventListener");
  render(<OnboardingSplit />);
  const onBack = listen.mock.calls[listen.mock.calls.length - 1][1] as () => boolean;
  expect(onBack()).toBe(true);
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout");
  listen.mockRestore();
});

it("finds the push exercises under their older names too, preferring the team's over a member's own", () => {
  const older = [
    exercise(11, "Decline Push Up", "Chest"), exercise(12, "Bench Press", "Chest", true), exercise(13, "Bench Press", "Chest"),
    exercise(14, "Chest Fly", "Chest"), exercise(15, "Machine Shoulder Press", "Shoulders"), exercise(16, "Shoulder Press", "Shoulders"),
    exercise(17, "Cable Lateral Raise", "Shoulders"), exercise(18, "Tricep Pushdown", "Triceps"), exercise(19, "Tricep Dips", "Triceps"),
  ];
  const plan = pushPullLegsPlan(older, 3);
  expect(plan.days[0].dayOfWeek).toBe(3);
  expect(plan.days[0].items.map(item => item.exerciseId)).toEqual([11, 13, 14, 15, 16, 17, 18, 19]);
});

it("keeps the split list in the order asked for", () => {
  expect(SPLITS.map(split => split.name)).toEqual(["Push Pull Legs", "Full Body", "Upper Lower", "Push Pull", "Bro Split", "Custom Split"]);
  expect(searchSplits("  bro ").map(split => split.name)).toEqual(["Bro Split"]);
});
