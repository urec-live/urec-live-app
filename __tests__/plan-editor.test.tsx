import "react-native-gesture-handler/jestSetup";
import React from "react";
import { Modal } from "react-native";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import PlanEditor from "@/app/(tabs)/(workout)/settings/plan";

const mockBack = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockRefresh = jest.fn().mockResolvedValue(undefined);
let mockActivePlan: unknown = null;
let mockAddExerciseId: string | undefined;
const mockGetExercise = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack }),
  useLocalSearchParams: () => ({ addExerciseId: mockAddExerciseId }),
}));
jest.mock("@/services/exerciseAPI", () => ({
  exerciseAPI: { get: (id: number) => mockGetExercise(id) },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));
jest.mock("@/contexts/PlanContext", () => ({ usePlan: () => ({
  activePlan: mockActivePlan, loading: false, refreshActivePlan: mockRefresh, refreshTodayPlan: mockRefresh,
}) }));
jest.mock("@/services/planAPI", () => ({ planAPI: {
  createPlan: (...args: unknown[]) => mockCreate(...args),
  updatePlan: (...args: unknown[]) => mockUpdate(...args),
} }));
jest.mock("@/components/PlanExercisePicker", () => {
  const { Pressable, Text } = require("react-native");
  return { __esModule: true, default: ({ onAdd }: { onAdd: (items: unknown[]) => void }) =>
    <Pressable onPress={() => onAdd([
      { id: 12, name: "Bench Press", muscleGroup: "Chest", equipmentType: "BARBELL" },
      { id: 13, name: "Chest Fly", muscleGroup: "Chest", equipmentType: "CABLE" },
    ])}><Text>Select exercises</Text></Pressable> };
});

beforeEach(() => { jest.clearAllMocks(); mockActivePlan = null; mockAddExerciseId = undefined; mockCreate.mockResolvedValue({ id: 7 });
  mockUpdate.mockResolvedValue({ id: 7 }); });

it("saves specific exercises from the picker with their day and order", async () => {
  render(<PlanEditor />);
  fireEvent.press(screen.getByText("Monday"));
  fireEvent.press(screen.getByText("+ Add Exercises"));
  fireEvent.press(screen.getByText("Select exercises"));
  fireEvent(screen.getByLabelText("Reorder Chest Fly"), "accessibilityAction", { nativeEvent: { actionName: "moveEarlier" } });
  expect(screen.queryByText("Reps")).toBeNull();
  expect(screen.queryByText("Rest between sets (sec)")).toBeNull();
  await waitFor(() => expect(mockCreate).toHaveBeenCalledWith({
    name: "My Plan", days: [{ dayOfWeek: 1, label: undefined, items: [
      { exerciseId: 13, muscleGroup: "Chest", targetCount: 1, sortOrder: 0 },
      { exerciseId: 12, muscleGroup: "Chest", targetCount: 1, sortOrder: 1 },
    ] }],
  }));
  expect(mockBack).not.toHaveBeenCalled();
  expect(screen.queryByText("Save Plan")).toBeNull();
});

it("reloads a mixed existing plan and preserves its legacy goal", async () => {
  mockActivePlan = { id: 7, name: "Existing plan", visibility: "PRIVATE", days: [
    { dayOfWeek: 1, label: "Push", items: [
      { exerciseId: 12, exerciseName: "Chest Press", muscleGroup: "Chest", targetCount: 1, plannedSets: 3 },
      { muscleGroup: "Back", targetCount: 2 },
    ] },
  ] };
  render(<PlanEditor />);
  fireEvent.press(screen.getByText("Monday"));
  expect(screen.getByText("Chest Press")).toBeTruthy();
  expect(screen.getByText("Muscle goal · 2 exercises")).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(screen.queryByText("Update Plan")).toBeNull();
  expect(screen.queryByText("Delete Plan")).toBeNull();
  fireEvent.changeText(screen.getByLabelText("Plan name"), "Renamed plan");
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ name: "Renamed plan", days: [expect.objectContaining({
    items: expect.arrayContaining([expect.objectContaining({ exerciseId: 12, plannedSets: 3 })]),
  })] })));
});

it("keeps the draft visible when saving fails", async () => {
  mockCreate.mockRejectedValueOnce(new Error("offline"));
  render(<PlanEditor />);
  fireEvent.press(screen.getByText("Monday"));
  fireEvent.press(screen.getByText("+ Add Exercises"));
  fireEvent.press(screen.getByText("Select exercises"));
  await screen.findByText(/Your changes are still here/);
  expect(screen.getByText("Bench Press")).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText(/Tap to retry/));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
});

it("queues edits during the first save and updates the created plan ID", async () => {
  let finishCreate!: (plan: { id: number }) => void;
  mockCreate.mockReturnValueOnce(new Promise(resolve => { finishCreate = resolve; }));
  render(<PlanEditor />);
  fireEvent.changeText(screen.getByLabelText("Plan name"), "First name");
  await waitFor(() => expect(mockCreate).toHaveBeenCalledWith({ name: "First name", days: [] }));
  fireEvent.changeText(screen.getByLabelText("Plan name"), "Latest name");
  expect(mockUpdate).not.toHaveBeenCalled();
  await act(async () => { finishCreate({ id: 29 }); });
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(29, { name: "Latest name", days: [] }));
  expect(mockCreate).toHaveBeenCalledTimes(1);
});

it("saves removal of the last exercise without deleting the plan", async () => {
  mockActivePlan = { id: 7, name: "Existing plan", days: [
    { dayOfWeek: 1, items: [{ exerciseId: 12, exerciseName: "Bench Press", muscleGroup: "Chest", targetCount: 1 }] },
  ] };
  render(<PlanEditor />);
  fireEvent.press(screen.getByText("Monday"));
  fireEvent.press(screen.getByLabelText("Remove Bench Press"));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(7, { name: "Existing plan", days: [] }));
});

it("adds the opened exercise to the chosen day and preserves the rest of the plan", async () => {
  const exercise = { id: 20, name: "Incline Chest Press Machine", muscleGroup: "Chest", equipmentType: "MACHINE" };
  mockAddExerciseId = "20";
  mockGetExercise.mockResolvedValueOnce(exercise);
  mockActivePlan = { id: 7, name: "Existing plan", days: [{
    dayOfWeek: 1, label: "Push", items: [{ exerciseId: 20, exerciseName: exercise.name, muscleGroup: "Chest", targetCount: 1, plannedSets: 3 }],
  }] };
  render(<PlanEditor />);

  expect(await screen.findByRole("button", { name: "Monday · Already in plan" })).toBeDisabled();
  fireEvent.press(within(screen.UNSAFE_getByType(Modal)).getByRole("button", { name: "Tuesday" }));
  expect(screen.getByText(exercise.name)).toBeTruthy();
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(7, {
    name: "Existing plan",
    days: [
      { dayOfWeek: 1, label: "Push", items: [{ exerciseId: 20, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3 }] },
      { dayOfWeek: 2, label: undefined, items: [{ exerciseId: 20, muscleGroup: "Chest", targetCount: 1, sortOrder: 0 }] },
    ],
  }));
});

jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
