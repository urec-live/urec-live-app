import "react-native-gesture-handler/jestSetup";
import React from "react";
import { Modal } from "react-native";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import PlanEditor from "@/app/settings/plan";
import DraftPlanEditor from "@/components/workout/PlanEditor";
import ProfileSplitDraft from "@/app/(tabs)/profile/split-draft";

const mockBack = jest.fn();
const mockDismiss = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockRefresh = jest.fn().mockResolvedValue(undefined);
let mockActivePlan: unknown = null;
let mockAddExerciseId: string | undefined;
const mockCatalog = [{ id: 31, name: "Goblet Squat", muscleGroup: "Quads", equipmentType: "DUMBBELL" }];
const mockGetExercise = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, dismissTo: mockDismiss }),
  useLocalSearchParams: () => ({ addExerciseId: mockAddExerciseId, split: "full-body" }),
}));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: () => ({ data: mockCatalog }) }));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { planCatalog: () => "catalog" }, STALE_MS: {} }));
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

it("keeps onboarding edits local, then saves the edited week on Finalize and allows retry", async () => {
  mockCreate.mockRejectedValueOnce(new Error("Offline"));
  render(<DraftPlanEditor draftSetup={{
    step: 6,
    onFinalized: () => mockDismiss("/workout"),
    plan: {
      name: "Full Body",
      days: [{ dayOfWeek: 1, label: "Full Body", items: [
        { exerciseId: 12, exerciseName: "Bench Press", muscleGroup: "Chest", equipmentType: "BARBELL", targetCount: 1 },
      ] }],
    },
  }} />);

  expect(screen.getByText("Sunday")).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText("Plan name"), "My first week");
  fireEvent.press(screen.getByText("Monday"));
  fireEvent.changeText(screen.getByLabelText("Monday label"), "Upper Body");
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(mockCreate).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole("button", { name: "Finalize plan" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/Your draft is still here./);
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Plan name")).toHaveDisplayValue("My first week");

  fireEvent.press(screen.getByRole("button", { name: "Finalize plan" }));
  await waitFor(() => expect(mockDismiss).toHaveBeenCalledWith("/workout"));
  expect(mockCreate).toHaveBeenLastCalledWith({
    name: "My first week",
    days: [{ dayOfWeek: 1, label: "Upper Body", items: [
      { exerciseId: 12, muscleGroup: "Chest", targetCount: 1, sortOrder: 0 },
    ] }],
  });
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("uses a new split draft from Profile without editing the active plan, then returns to Settings", async () => {
  mockActivePlan = { id: 7, name: "Existing plan", days: [{ dayOfWeek: 2, label: "Original day", items: [] }] };
  render(<ProfileSplitDraft />);

  expect(screen.getByLabelText("Plan name")).toHaveDisplayValue("Full Body");
  expect(screen.queryByText("Original day")).toBeNull();
  expect(screen.queryByText("Step 6 of 6")).toBeNull();
  fireEvent.changeText(screen.getByLabelText("Plan name"), "Next training block");
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole("button", { name: "Finalize plan" }));
  await waitFor(() => expect(mockDismiss).toHaveBeenCalledWith("/profile/settings"));
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(mockCreate).toHaveBeenCalledWith({
    name: "Next training block",
    days: [1, 3, 5].map(dayOfWeek => ({
      dayOfWeek, label: "Full Body",
      items: [{ exerciseId: 31, muscleGroup: "Quads", targetCount: 1, sortOrder: 0, plannedSets: 3 }],
    })),
  });
  expect(mockUpdate).not.toHaveBeenCalled();
});
