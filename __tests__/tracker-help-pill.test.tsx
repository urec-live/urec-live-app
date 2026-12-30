import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import ActiveExerciseTracker from "@/components/ActiveExerciseTracker";
import type { HelpRequest } from "@/services/helpRequestAPI";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
let mockPathname = "/workout";
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, usePathname: () => mockPathname }));

let mockSession: { exerciseName: string; machineCode: string; muscleGroup: string; startTime: number } | null = null;
jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({
    currentSession: mockSession,
    exerciseStartTime: mockSession?.startTime ?? null,
    restStartTime: null,
    startRest: jest.fn(),
    endRest: jest.fn(),
    checkOut: jest.fn(),
  }),
}));

const mockContext = {
  activeRequest: null as HelpRequest | null,
  callStaff: jest.fn(),
};
jest.mock("@/contexts/HelpRequestContext", () => ({ useHelpRequest: () => mockContext }));

jest.mock("@/services/machineAPI", () => ({ machineAPI: { checkOut: jest.fn() } }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);


const pill = (name: string) => screen.getByRole("button", { name });

describe("Workout tracker: call staff", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockPathname = "/workout";
    // machineId holds the machine's QR code (see WorkoutContext)
    mockSession = { exerciseName: "Leg Press", machineCode: "LP01", muscleGroup: "Legs", startTime: Date.now() };
    mockContext.activeRequest = null;
    mockContext.callStaff.mockResolvedValue({ id: 7 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("calls staff to the machine in use, by its QR code, with the exercise", async () => {
    render(<ActiveExerciseTracker />);

    fireEvent.press(pill("Call staff for help"));

    await screen.findByRole("button", { name: "Call staff for help" });
    expect(mockContext.callStaff).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(tabs)/(workout)/help-request", params: { equipmentCode: "LP01", exerciseName: "Leg Press" } });
  });

  it("shows the open request's status and opens it without calling again", () => {
    mockContext.activeRequest = { id: 7, status: "TOO_BUSY" } as HelpRequest;
    render(<ActiveExerciseTracker />);

    expect(screen.getByText("Help: Too busy")).toBeTruthy();
    fireEvent.press(pill("View your help request"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(tabs)/(workout)/help-request");
    expect(mockContext.callStaff).not.toHaveBeenCalled();
  });



  it.each(["/help-request", "/demo-player"])("hides on %s", (pathname) => {
    mockPathname = pathname;
    render(<ActiveExerciseTracker />);

    expect(screen.toJSON()).toBeNull();
  });

  it("keeps entered sets while hidden on the help screen", () => {
    const { rerender } = render(<ActiveExerciseTracker />);
    fireEvent.changeText(screen.getAllByPlaceholderText("—")[0], "10");

    mockPathname = "/help-request";
    rerender(<ActiveExerciseTracker />);
    expect(screen.toJSON()).toBeNull();

    mockPathname = "/workout";
    rerender(<ActiveExerciseTracker />);
    expect(screen.getByDisplayValue("10")).toBeTruthy();
  });
});
