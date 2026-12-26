import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import ExerciseMachines from "@/app/(tabs)/(workout)/workout/equipment/[exercise]";
import { clearCache, patchCachedMachine } from "@/services/resourceCache";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ exercise: "Leg Press", muscle: "Legs" }),
}));

jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({ checkIn: jest.fn(), checkOut: jest.fn(), currentSession: null }),
}));
// The picker keys the member's saved history by username
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));

const mockGetByExercise = jest.fn();
const mockGetFloorPlans = jest.fn();
jest.mock("@/services/machineAPI", () => ({
  machineAPI: {
    getByExercise: (...args: unknown[]) => mockGetByExercise(...args),
    getFloorPlans: () => mockGetFloorPlans(),
    getFloorPlan: () => Promise.reject(new Error("no floor plan")),
    checkIn: jest.fn(),
    checkOut: jest.fn(),
  },
}));

jest.mock("@/services/sessionAPI", () => ({ sessionAPI: { getMyHistory: jest.fn() } }));
jest.mock("@/services/websocketService", () => ({
  __esModule: true,
  default: { subscribe: () => () => {} },
}));
jest.mock("@/components/MapModal", () => () => null);
jest.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: { children?: unknown }) => children,
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

describe("Machines for an exercise", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await clearCache();
    mockGetByExercise.mockResolvedValue([]);
    mockGetFloorPlans.mockResolvedValue([]);
  });

  it("offers Locate for a machine with a copy placed on a floor", async () => {
    mockGetByExercise.mockResolvedValue([
      { id: 1, code: "LPA", name: "Leg Press A", status: "Available", exercise: "Leg Press" },
      { id: 2, code: "LPB", name: "Leg Press B", status: "Available", exercise: "Leg Press" },
    ]);
    mockGetFloorPlans.mockResolvedValue([
      {
        id: 7, name: "Level 1", width: 800, height: 600, floorNumber: 1, imageUrl: null,
        equipment: [
          { id: -1002, typeId: 1, copy: 2, code: "LPA", name: "Leg Press A #2", status: "No live status",
            exercise: "Leg Press", floorPlanId: 7, floorX: 100, floorY: 100 },
        ],
      },
    ]);
    render(<ExerciseMachines />);
    expect(await screen.findByLabelText("Locate Leg Press A on the map")).toBeTruthy();
    expect(screen.queryByLabelText("Locate Leg Press B on the map")).toBeNull();
  });

  it("returns to the previous screen when navigation history exists", async () => {
    mockRouter.canGoBack.mockReturnValue(true);
    render(<ExerciseMachines />);
    await screen.findByText("Leg Press Machines");
    fireEvent.press(screen.getByLabelText("Go back"));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("returns to the workout library when opened without history", async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    render(<ExerciseMachines />);
    await screen.findByText("Leg Press Machines");
    fireEvent.press(screen.getByLabelText("Go back"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/workout/library");
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it("offers a direct route to the workout library", async () => {
    render(<ExerciseMachines />);
    await screen.findByText("Leg Press Machines");
    fireEvent.press(screen.getByLabelText("Go to workout library"));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout/library");
  });

  it("shows out-of-order machines as unavailable, with no Start button", async () => {
    mockGetByExercise.mockResolvedValue([
      { id: 1, code: "LPA", name: "Leg Press A", status: "Out of Order", exercise: "Leg Press" },
      { id: 2, code: "LPB", name: "Leg Press B", status: "Available", exercise: "Leg Press" },
    ]);
    render(<ExerciseMachines />);

    expect(await screen.findByText("Leg Press A")).toBeTruthy();
    expect(screen.getByText("Out of order")).toBeTruthy();
    expect(screen.getByText("Leg Press A")).toBeDisabled();
    expect(screen.getByText("Leg Press B")).not.toBeDisabled();
    expect(screen.queryByText("Start")).toBeNull();
    expect(screen.queryByText("Available")).toBeNull();
  });

  it("disables a machine staff take out of service while the list is open", async () => {
    mockGetByExercise.mockResolvedValue([
      { id: 2, code: "LPB", name: "Leg Press B", status: "Available", exercise: "Leg Press" },
    ]);
    render(<ExerciseMachines />);
    expect(await screen.findByText("Leg Press B")).not.toBeDisabled();

    act(() => patchCachedMachine({ id: 2, code: "LPB", status: "Out of Order", exercise: "Leg Press" }));

    expect(screen.getByText("Out of order")).toBeTruthy();
    expect(screen.getByText("Leg Press B")).toBeDisabled();
    expect(screen.queryByText("Start")).toBeNull();
    expect(mockGetByExercise).toHaveBeenCalledTimes(1);
  });
});
