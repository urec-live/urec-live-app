import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";
import { Alert, type AlertButton } from "react-native";

import WorkoutSplits from "@/screens/workout-splits";
import type { SplitList, WorkoutPlanResponse } from "@/services/planAPI";
import { clearCache } from "@/services/resourceCache";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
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
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
const mockRefreshPlan = jest.fn().mockResolvedValue(undefined);
jest.mock("@/contexts/PlanContext", () => ({
  usePlan: () => ({ refreshActivePlan: mockRefreshPlan, refreshTodayPlan: mockRefreshPlan }),
}));
const mockGetSplits = jest.fn();
const mockActivate = jest.fn();
const mockDelete = jest.fn();
jest.mock("@/services/planAPI", () => ({
  planAPI: {
    getSplits: (...args: unknown[]) => mockGetSplits(...args),
    activatePlan: (...args: unknown[]) => mockActivate(...args),
    deletePlan: (...args: unknown[]) => mockDelete(...args),
  },
}));

const split = (id: number, name: string, active: boolean, labels: (string | null)[] = []) => ({
  id, name, active, visibility: "PRIVATE", createdAt: "", updatedAt: "",
  days: labels.map((label, index) => ({ id: id * 10 + index, dayOfWeek: index + 1, label, items: [] })),
}) as WorkoutPlanResponse;
const ppl = split(1, "Push Pull Legs", true, ["Push", "Pull", "Legs", null]);
const upperLower = split(2, "Upper Lower", false, ["Upper", "Lower"]);
const custom = split(3, "My summer split", false, [null, null]);
const listOf = (...splits: WorkoutPlanResponse[]): SplitList => ({ limit: 10, splits, switches: [] });

const config = { headers: new AxiosHeaders() };
const offline = () => new AxiosError("Network Error", "ERR_NETWORK", config, {});
const notFound = () => new AxiosError("Not found", "ERR_BAD_REQUEST", config, null,
  { status: 404, statusText: "", headers: {}, config, data: {} });

const lastButtons = (prompt: jest.SpyInstance) => prompt.mock.lastCall![2] as AlertButton[];
const press = (buttons: AlertButton[], text: string) => act(async () => { buttons.find((b) => b.text === text)!.onPress?.(); });

beforeEach(async () => {
  jest.clearAllMocks();
  await clearCache();
  // mockReset, so answers queued with mockResolvedValueOnce don't carry over to the next test
  mockGetSplits.mockReset().mockResolvedValue(listOf(ppl, upperLower, custom));
  mockActivate.mockReset().mockResolvedValue({ ...upperLower, active: true });
  mockDelete.mockReset().mockResolvedValue(undefined);
});

it("lists the splits with a dot on the current one, and the day names only where given", async () => {
  render(<WorkoutSplits />);
  expect(await screen.findByRole("button", { name: "Push Pull Legs, current split, Push · Pull · Legs" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Upper Lower, Upper · Lower" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "My summer split" })).toBeTruthy();
  expect(screen.getByText("3 of 10 splits")).toBeTruthy();
  // Every visit fetches this week's switches too
  expect(mockGetSplits).toHaveBeenCalledTimes(1);

  // A green circle on the current one, a grey hollow one on each of the others
  expect(screen.getAllByTestId("current-circle")).toHaveLength(1);
  expect(within(screen.getByRole("button", { name: /^Push Pull Legs, current split/ })).getByTestId("current-circle")).toBeTruthy();
  expect(screen.getAllByTestId("hollow-circle")).toHaveLength(2);

  fireEvent.press(screen.getByRole("button", { name: "Add a split" }));
  expect(mockRouter.push).toHaveBeenCalledWith("/(tabs)/(workout)/workout-splits/new");
  fireEvent.press(screen.getByRole("button", { name: "Go back" }));
  expect(mockRouter.back).toHaveBeenCalled();
});

it("opens the plan of the split whose list icon is tapped, without switching to it", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  render(<WorkoutSplits />);
  fireEvent.press(await screen.findByRole("button", { name: "Open the plan of Upper Lower" }));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/workout-splits/[id]", params: { id: "2" } });
  fireEvent.press(screen.getByRole("button", { name: "Open the plan of Push Pull Legs" }));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/workout-splits/[id]", params: { id: "1" } });
  expect(prompt).not.toHaveBeenCalled();
  expect(mockActivate).not.toHaveBeenCalled();
  prompt.mockRestore();
});

it("hides the circles and the list icons in remove mode, and brings them back after", async () => {
  render(<WorkoutSplits />);
  fireEvent.press(await screen.findByRole("button", { name: "Remove splits" }));
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  expect(screen.queryByTestId("current-circle")).toBeNull();
  expect(screen.queryByTestId("hollow-circle")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Open the plan of/ })).toBeNull();
  // The icon's room stays empty, so the names keep their width and the boxes their height
  expect(screen.getAllByRole("checkbox")[0]).toHaveStyle({ paddingRight: 52 });

  fireEvent.press(screen.getByRole("button", { name: "Stop removing splits" }));
  expect(screen.getAllByTestId("current-circle")).toHaveLength(1);
  expect(screen.getAllByTestId("hollow-circle")).toHaveLength(2);
  expect(screen.getAllByRole("button", { name: /^Open the plan of/ })).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Open the plan of Upper Lower" })).toHaveStyle({ width: 52 });
});

it("asks before switching, then switches and moves the dot", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  mockGetSplits.mockResolvedValueOnce(listOf(ppl, upperLower, custom))
    .mockResolvedValueOnce(listOf({ ...ppl, active: false }, { ...upperLower, active: true }, custom));
  render(<WorkoutSplits />);

  // Tapping the current split does nothing
  fireEvent.press(await screen.findByRole("button", { name: /^Push Pull Legs, current split/ }));
  expect(prompt).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole("button", { name: /^Upper Lower/ }));
  expect(prompt).toHaveBeenLastCalledWith("Switch to Upper Lower?", "Today and the days after will use it.", expect.any(Array));
  await press(lastButtons(prompt), "Cancel");
  expect(mockActivate).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole("button", { name: /^Upper Lower/ }));
  await press(lastButtons(prompt), "Switch");
  expect(mockActivate).toHaveBeenCalledWith(2);
  expect(await screen.findByRole("button", { name: "Upper Lower, current split, Upper · Lower" })).toBeTruthy();
  const old = screen.getByRole("button", { name: "Push Pull Legs, Push · Pull · Legs" });
  expect(within(old).getByTestId("hollow-circle")).toBeTruthy();
  // The week and the Workout tab pick up the new split
  expect(mockRefreshPlan).toHaveBeenCalled();
  prompt.mockRestore();
});

it("leaves everything as it was when the switch can't reach the server", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  mockActivate.mockRejectedValueOnce(offline());
  render(<WorkoutSplits />);
  fireEvent.press(await screen.findByRole("button", { name: /^Upper Lower/ }));
  await press(lastButtons(prompt), "Switch");
  expect(await screen.findByRole("alert")).toHaveTextContent(/Can't reach RackHaven right now/);
  expect(screen.getByRole("button", { name: /^Push Pull Legs, current split/ })).toBeTruthy();
  prompt.mockRestore();
});

it("deletes the ticked splits after Confirm, the current one included, and leaves remove mode", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  render(<WorkoutSplits />);
  fireEvent.press(await screen.findByRole("button", { name: "Remove splits" }));

  // Remove mode: tick boxes, + greyed, and the delete button greyed until something is ticked
  expect(screen.getByRole("button", { name: "Add a split" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Delete split drafts" })).toBeDisabled();
  fireEvent.press(screen.getByRole("checkbox", { name: /^Push Pull Legs/ }));
  fireEvent.press(screen.getByRole("checkbox", { name: /^My summer split/ }));
  expect(screen.getByRole("checkbox", { name: /^Push Pull Legs/ })).toBeChecked();

  mockGetSplits.mockResolvedValue(listOf(upperLower));
  fireEvent.press(screen.getByRole("button", { name: "Delete split drafts (2)" }));
  expect(prompt).toHaveBeenLastCalledWith("Delete 2 splits?",
    "Push Pull Legs is your current split, so your week will have no split until you pick or add one. "
      + "Workouts you’ve started or logged keep their exercises and sets.", expect.any(Array));
  await press(lastButtons(prompt), "Dismiss");
  expect(mockDelete).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole("button", { name: "Delete split drafts (2)" }));
  await press(lastButtons(prompt), "Confirm");
  expect(mockDelete.mock.calls).toEqual([[1], [3]]);
  await waitFor(() => expect(screen.queryByRole("checkbox")).toBeNull());
  expect(screen.getByRole("button", { name: "Upper Lower, Upper · Lower" })).toBeTruthy();
  expect(screen.queryByText(/Push Pull Legs/)).toBeNull();
  expect(mockRefreshPlan).toHaveBeenCalled();
  prompt.mockRestore();
});

it("keeps a split that couldn't be deleted ticked, and counts one deleted elsewhere as done", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  render(<WorkoutSplits />);
  fireEvent.press(await screen.findByRole("button", { name: "Remove splits" }));
  fireEvent.press(screen.getByRole("checkbox", { name: /^Upper Lower/ }));
  fireEvent.press(screen.getByRole("checkbox", { name: /^My summer split/ }));
  // Upper Lower was deleted on another phone; the connection drops before My summer split
  mockDelete.mockRejectedValueOnce(notFound()).mockRejectedValueOnce(offline());
  mockGetSplits.mockRejectedValue(offline());
  fireEvent.press(screen.getByRole("button", { name: "Delete split drafts (2)" }));
  await press(lastButtons(prompt), "Confirm");

  expect(await screen.findByRole("alert")).toHaveTextContent(/^Couldn’t delete 1 split\. Can't reach RackHaven right now/);
  expect(screen.queryByText("Upper Lower")).toBeNull();
  expect(screen.getByRole("checkbox", { name: /^My summer split/ })).toBeChecked();
  expect(screen.getByRole("button", { name: "Delete split drafts (1)" })).toBeEnabled();
  // The current split stayed, so the week doesn't need reloading
  expect(mockRefreshPlan).not.toHaveBeenCalled();

  // The trash icon again leaves remove mode without deleting
  fireEvent.press(screen.getByRole("button", { name: "Stop removing splits" }));
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(mockDelete).toHaveBeenCalledTimes(2);
  prompt.mockRestore();
});

it("greys + at 10 splits and says why for three seconds when it's tapped", async () => {
  const ten = Array.from({ length: 10 }, (_, index) => split(index + 1, `Split ${index + 1}`, index === 0));
  mockGetSplits.mockResolvedValue({ limit: 10, splits: ten, switches: [] });
  render(<WorkoutSplits />);
  expect(await screen.findByText("10 of 10 splits. Delete one to add another.")).toBeTruthy();
  const add = screen.getByRole("button", { name: "Add a split" });
  expect(add.props.accessibilityState.disabled).toBe(true);

  jest.useFakeTimers();
  try {
    fireEvent.press(add);
    expect(screen.getByText("10 of 10 splits. Remove one to add more.")).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(2900); });
    expect(screen.getByText("10 of 10 splits. Remove one to add more.")).toBeTruthy();
    act(() => { jest.advanceTimersByTime(200); });
    expect(screen.queryByText("10 of 10 splits. Remove one to add more.")).toBeNull();
  } finally {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  }
});

it("shows how to start when there are no splits, without the trash icon", async () => {
  mockGetSplits.mockResolvedValue(listOf());
  render(<WorkoutSplits />);
  expect(await screen.findByText("No splits yet. Tap + to add one.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Remove splits" })).toBeNull();
  expect(screen.getByRole("button", { name: "Add a split" })).toBeEnabled();
});

it("says it can't reach the server, and loads the list on Try again", async () => {
  mockGetSplits.mockRejectedValueOnce(offline());
  render(<WorkoutSplits />);
  expect(await screen.findByText(/^Couldn’t load your splits\. Can't reach RackHaven right now/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add a split" })).toBeDisabled();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: /^Push Pull Legs, current split/ })).toBeTruthy();
});
