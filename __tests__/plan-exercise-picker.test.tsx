import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import PlanExercisePicker from "@/components/PlanExercisePicker";
import { fetchPlanCatalog } from "@/services/cachedResources";
import { exerciseAPI, Exercise } from "@/services/exerciseAPI";
import { BACKEND_ORIGIN } from "@/services/networkConfig";

jest.mock("react-native-safe-area-context", () =>
  jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("expo-image", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return { Image: (props: object) => createElement(View, { ...props, testID: "thumbnail" }) };
});
jest.mock("@/services/exerciseAPI", () => ({ exerciseAPI: { list: jest.fn() } }));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: () => ({
  data: mockCatalog, loading: false, error: null, refresh: jest.fn(),
}) }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));
const mockCatalog: Exercise[] = [
  { id: 1, name: "Bench Press", muscleGroup: "Chest", equipmentType: "BARBELL", instructions: "Press with control." },
  { id: 2, name: "Chest Fly", muscleGroup: "Chest", equipmentType: "CABLE" },
  { id: 3, name: "Cable Row", muscleGroup: "Back", equipmentType: "CABLE" },
  { id: 4, name: "Chest Press", muscleGroup: "Chest", equipmentType: "OTHER" },
  { id: 20, name: "Incline Chest Press", muscleGroup: "Chest", equipmentType: "OTHER" },
  { id: 21, name: "Incline Chest Press Machine", muscleGroup: "Chest", equipmentType: "MACHINE" },
  { id: 5, name: "Machine Chest Press", muscleGroup: "Chest", equipmentType: "MACHINE" },
].map(item => ({
  custom: false,
  trainingType: "STRENGTH",
  loggingMode: "WEIGHT_REPS",
  gifUrl: null,
  ...item,
  instructions: item.instructions ?? null,
}));

it("combines search and both filters, retaining selections when results change", () => {
  const onAdd = jest.fn();
  render(<PlanExercisePicker existingIds={[1]} dayName="Monday" onAdd={onAdd} onClose={jest.fn()} />);
  fireEvent.press(screen.getByText("Equipment ▾"));
  fireEvent.press(screen.getByText("Cable"));
  fireEvent.press(screen.getByText("Muscle focus ▾"));
  fireEvent.press(screen.getByText("Chest"));
  expect(screen.queryByText("Cable Row")).toBeNull();
  expect(screen.queryByText("Bench Press")).toBeNull();
  fireEvent.press(screen.getByLabelText("Chest Fly"));
  fireEvent.changeText(screen.getByLabelText("Search exercises"), "missing");
  expect(screen.getByText(/No exercises match/)).toBeTruthy();
  fireEvent.press(screen.getByText("Add to day"));
  expect(onAdd).toHaveBeenCalledWith([mockCatalog[1]]);
});

it("keeps existing exercises selected and cancels without applying new choices", () => {
  const onClose = jest.fn();
  const onAdd = jest.fn();
  render(<PlanExercisePicker existingIds={[1]} dayName="Monday" onAdd={onAdd} onClose={onClose} />);
  expect(screen.getByLabelText("Bench Press").props.accessibilityState).toEqual({ checked: true, disabled: true });
  fireEvent.press(screen.getByLabelText("Chest Fly"));
  fireEvent.press(screen.getByLabelText("Close exercise library"));
  expect(onClose).toHaveBeenCalled();
  expect(onAdd).not.toHaveBeenCalled();
});

it("opens a separate filter panel, preserves the choice on dismissal, and allows clearing it", () => {
  const onClose = jest.fn();
  render(<PlanExercisePicker existingIds={[]} dayName="Monday" onAdd={jest.fn()} onClose={onClose} />);
  fireEvent.press(screen.getByText("Equipment ▾"));
  expect(screen.getByText("Choose equipment")).toBeTruthy();
  fireEvent.press(screen.getByText("Cable"));
  expect(screen.queryByText("Choose equipment")).toBeNull();
  expect(screen.queryByLabelText("Bench Press")).toBeNull();

  fireEvent.press(screen.getByText("Cable ▾"));
  expect(screen.getByRole("radio", { name: "Cable" }).props.accessibilityState.selected).toBe(true);
  fireEvent.press(screen.getByLabelText("Close filter options"));
  expect(screen.getByText("Cable ▾")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.press(screen.getByText("Cable ▾"));
  fireEvent.press(screen.getByText("All equipment"));
  expect(screen.getByLabelText("Bench Press")).toBeTruthy();
  fireEvent.press(screen.getByText("Muscle focus ▾"));
  expect(screen.getByText("Choose muscle focus")).toBeTruthy();
  // The backdrop remains tappable but is outside the screen-reader modal.
  fireEvent.press(screen.getByLabelText("Dismiss filter options", { includeHiddenElements: true }));
  expect(screen.queryByText("Choose muscle focus")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

it("loads beyond the first catalog page", async () => {
  jest.mocked(exerciseAPI.list).mockResolvedValueOnce({ content: [mockCatalog[0]], totalPages: 2, totalElements: 2 })
    .mockResolvedValueOnce({ content: [mockCatalog[2]], totalPages: 2, totalElements: 2 });
  expect(await fetchPlanCatalog()).toEqual([mockCatalog[0], mockCatalog[2]]);
  expect(exerciseAPI.list).toHaveBeenLastCalledWith({ page: 1, size: 200 });
});


it("only offers specific chest presses for new selections, even with the overview in the saved day", () => {
  const onAdd = jest.fn();
  render(<PlanExercisePicker existingIds={[4]} dayName="Monday" onAdd={onAdd} onClose={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText("Search exercises"), "chest press");

  expect(screen.queryByLabelText("Chest Press", { exact: true })).toBeNull();
  expect(screen.queryByLabelText("Incline Chest Press", { exact: true })).toBeNull();
  expect(screen.getByLabelText("Incline Chest Press Machine", { exact: true })).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Machine Chest Press"));
  fireEvent.press(screen.getByText("Add to day"));
  expect(onAdd).toHaveBeenCalledWith([expect.objectContaining({ id: 5, name: "Machine Chest Press" })]);
});

it("shows a 3D demo's still picture in the list, never the loop", () => {
  const view = (name: string) => ({ view: name, label: name, url: `/api/exercise-demos/bench/${name}.webp`, posterUrl: `/api/exercise-demos/bench/${name}-poster.webp` });
  mockCatalog[0].demo = { lead: "side", loopMs: 7000, views: [view("front"), view("side"), view("top")] };
  mockCatalog[1].gifUrl = "https://example.com/fly.gif";
  try {
    render(<PlanExercisePicker existingIds={[]} dayName="Monday" onAdd={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getAllByTestId("thumbnail").map(picture => picture.props.source.uri))
      .toEqual([`${BACKEND_ORIGIN}/api/exercise-demos/bench/side-poster.webp`, "https://example.com/fly.gif"]);
  } finally {
    delete mockCatalog[0].demo;
    mockCatalog[1].gifUrl = null;
  }
});
