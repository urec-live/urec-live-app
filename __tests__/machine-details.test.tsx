import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import MachineDetails from "@/app/(tabs)/(equipment)/machine/[id]";
import { cacheKeys } from "@/services/cachedResources";
import { clearCache, patchCachedMachine, writeCached } from "@/services/resourceCache";

let mockFromExerciseId: string | undefined;
const mockRouter = { push: jest.fn(), back: jest.fn() };

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({ id: "12", fromExerciseId: mockFromExerciseId }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const mockGetMachineById = jest.fn();
const mockGetExercises = jest.fn();
jest.mock("@/services/machineAPI", () => ({
  machineAPI: {
    getMachineById: (...args: unknown[]) => mockGetMachineById(...args),
    getExercisesByEquipmentId: (...args: unknown[]) => mockGetExercises(...args),
    updateMachineStatus: jest.fn(),
  },
}));

const mockGetMachineIssueStatus = jest.fn();
jest.mock("@/services/issueAPI", () => ({
  issueAPI: { getMachineIssueStatus: (...args: unknown[]) => mockGetMachineIssueStatus(...args) },
}));

// The machine page also shows the Call staff card, which reads the open help request
jest.mock("@/contexts/HelpRequestContext", () => ({
  useHelpRequest: () => ({ activeRequest: null, callStaff: jest.fn() }),
}));

jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const NOTHING_OPEN = { equipmentId: 12, openReportCount: 0, worstSeverity: null, status: null };

describe("Machine details screen", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockFromExerciseId = undefined;
    // Saved machine data would otherwise carry over from the previous test
    await clearCache();
    mockGetMachineById.mockResolvedValue({ id: 12, name: "Leg Press", status: "Available", exercise: "Leg Press" });
    mockGetExercises.mockResolvedValue([]);
  });

  it("warns members about open issues on the machine", async () => {
    mockGetMachineIssueStatus.mockResolvedValue({
      equipmentId: 12,
      openReportCount: 2,
      worstSeverity: "OUT_OF_ORDER",
      status: "IN_PROGRESS",
    });
    render(<MachineDetails />);

    expect(await screen.findByText("Reported not working")).toBeTruthy();
    expect(screen.getByText("2 reports · Repair in progress")).toBeTruthy();
    expect(mockGetMachineIssueStatus).toHaveBeenCalledWith(12);
  });

  it("shows no warning when nothing is open", async () => {
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);

    await screen.findByText("Leg Press");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("still shows the machine when the issue summary can't be loaded", async () => {
    mockGetMachineIssueStatus.mockRejectedValue(new Error("offline"));
    render(<MachineDetails />);

    expect(await screen.findByText("Leg Press")).toBeTruthy();
    expect(screen.getByText("Report a problem")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a notice when the machine is out of order", async () => {
    mockGetMachineById.mockResolvedValue({ id: 12, name: "Leg Press", status: "Out of Order", exercise: "Leg Press" });
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);

    expect(
      await screen.findByText("Staff have taken this machine out of service.")
    ).toBeTruthy();
    expect(screen.queryByText("OUT OF ORDER")).toBeNull();
    expect(screen.queryByText("Scan QR to Check In")).toBeNull();
    // Members can still add a report about it
    expect(screen.getByText("Report a problem")).toBeTruthy();
  });

  it("shows the notice when staff take the machine out of service while it's open", async () => {
    // Live updates find machines by id among saved data that has a QR code, as the backend always sends
    mockGetMachineById.mockResolvedValue({ id: 12, code: "LP01", name: "Leg Press", status: "Available", exercise: "Leg Press" });
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);
    await screen.findByRole("header", { name: "Leg Press" });
    expect(screen.queryByText("AVAILABLE")).toBeNull();

    act(() => patchCachedMachine({ id: 12, code: "LP01", status: "Out of Order", exercise: "Leg Press" }));

    expect(
      screen.getByText("Staff have taken this machine out of service.")
    ).toBeTruthy();
    expect(screen.queryByText("Scan QR to Check In")).toBeNull();
    expect(mockGetMachineById).toHaveBeenCalledTimes(1);
  });

  it("shows the notice straight away when the Equipment tab's saved list has the machine out of order", async () => {
    writeCached(cacheKeys.machines, [
      { id: 12, code: "LP01", name: "Leg Press", status: "Out of Order", exercise: "Leg Press", exerciseNames: ["Leg Press"], muscleGroups: ["Quads"] },
    ]);
    mockGetMachineById.mockReturnValue(new Promise(() => {}));
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);

    expect(screen.queryByText("Loading machine details...")).toBeNull();
    expect(
      screen.getByText("Staff have taken this machine out of service.")
    ).toBeTruthy();
    // The issue banner still loads on its own
    await act(async () => {});
    expect(mockGetMachineIssueStatus).toHaveBeenCalledWith(12);
  });

  it("uses the equipment name in the header without an availability badge or QR check-in", async () => {
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);

    await screen.findByRole("header", { name: "Leg Press" });
    expect(screen.queryByText("AVAILABLE")).toBeNull();
    expect(screen.queryByText("Back")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(screen.queryByText("Scan QR to Check In")).toBeNull();
    expect(screen.queryByText("Staff have taken this machine out of service.")).toBeNull();
  });

  it("opens each exercise by ID even when the machine summary already includes exercise names", async () => {
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    mockGetMachineById.mockResolvedValue({
      id: 12, name: "Flat Bench Press 1", status: "Available",
      exerciseNames: ["Bench Press"], muscleGroups: ["Chest"],
    });
    mockGetExercises.mockResolvedValue([
      { id: 7, name: "Bench Press", muscleGroup: "Chest", gifUrl: "https://example.com/bench.gif" },
      { id: 18, name: "Incline Press", muscleGroup: "Chest" },
    ]);
    render(<MachineDetails />);
    fireEvent.press(await screen.findByRole("link", { name: "View Bench Press" }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(tabs)/(equipment)/exercise/[id]", params: { id: 7, fromMachineId: "12" } });
    expect(screen.getByLabelText("Bench Press demonstration")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Linked exercises" })).toBeTruthy();
    expect(screen.getByText("Muscle groups")).toBeTruthy();
    expect(screen.getByText("Chest")).toBeTruthy();
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(screen.getByText("No demonstration available yet.")).toBeTruthy();
    fireEvent.press(screen.getByRole("link", { name: "View Incline Press" }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(equipment)/exercise/[id]", params: { id: 18, fromMachineId: "12" } });
  });

  it("opens the report form for this machine", async () => {
    mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
    render(<MachineDetails />);

    fireEvent.press(await screen.findByText("Report a problem"));

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/report-issue", params: { id: "12" } });
  });
});

it("disables the source exercise while leaving other linked exercises available", async () => {
  jest.clearAllMocks();
  await clearCache();
  mockFromExerciseId = "7";
  mockGetMachineIssueStatus.mockResolvedValue(NOTHING_OPEN);
  mockGetMachineById.mockResolvedValue({ id: 12, name: "Bench", status: "Available" });
  mockGetExercises.mockResolvedValue([
    { id: 18, name: "Incline Press", muscleGroup: "Chest" },
    { id: 7, name: "Bench Press", muscleGroup: "Chest" },
  ]);
  render(<MachineDetails />);
  const source = await screen.findByRole("link", { name: "View Bench Press" });
  expect(screen.getAllByRole("link")[0]).toBe(source);
  expect(source.props.accessibilityState.disabled).toBe(true);
  fireEvent.press(source);
  expect(mockRouter.push).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("link", { name: "View Incline Press" }));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(tabs)/(equipment)/exercise/[id]", params: { id: 18, fromMachineId: "12" } });
  mockFromExerciseId = undefined;
});
