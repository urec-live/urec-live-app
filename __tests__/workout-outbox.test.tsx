import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AxiosError, type AxiosResponse } from "axios";
import { WorkoutProvider, useWorkout } from "@/contexts/WorkoutContext";
import { sessionAPI } from "@/services/sessionAPI";
let mockAccount = { username: "alice", email: "alice@example.com" };
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isSignedIn: true, user: mockAccount }),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/services/sessionAPI", () => ({
  sessionAPI: { postSession: jest.fn(), replaceWorkoutSessions: jest.fn() },
}));
let workout: ReturnType<typeof useWorkout>;
function Probe() {
  workout = useWorkout();
  return null;
}
describe("Account-scoped completed workout outbox", () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAccount = { username: "alice", email: "alice@example.com" };
    (sessionAPI.postSession as jest.Mock).mockRejectedValue(
      new Error("offline"),
    );
    (sessionAPI.replaceWorkoutSessions as jest.Mock).mockRejectedValue(
      new Error("offline"),
    );
  });
  afterEach(() => jest.useRealTimers());
  it("keeps the same retry ID, retains pending sessions after reset, and never replays them as another account", async () => {
    const { rerender } = render(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    act(() => workout.checkIn("Plank", undefined, "Core", 51, "DURATION"));
    await act(async () => {
      await workout.checkOut({ setDetails: [{ durationSeconds: 45 }] });
    });
    const saved = JSON.parse(
      (await AsyncStorage.getItem("pending_workout_sessions:alice")) || "[]",
    );
    expect(saved).toHaveLength(1);
    expect(saved[0].ownerUsername).toBe("alice");
    expect(saved[0].machineCode).toBeUndefined();
    act(() => workout.resetWorkout());
    expect(
      JSON.parse(
        (await AsyncStorage.getItem("pending_workout_sessions:alice")) || "[]",
      ),
    ).toHaveLength(1);
    (sessionAPI.postSession as jest.Mock).mockClear();
    mockAccount = { username: "bob", email: "bob@example.com" };
    rerender(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    expect(sessionAPI.postSession).not.toHaveBeenCalled();
    mockAccount = { username: "alice", email: "alice@example.com" };
    (sessionAPI.postSession as jest.Mock).mockResolvedValue({ id: 1 });
    rerender(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    await waitFor(() =>
      expect(sessionAPI.postSession).toHaveBeenCalledWith(
        expect.objectContaining({
          clientSessionId: saved[0].clientSessionId,
          ownerUsername: "alice",
        }),
      ),
    );
    expect(
      JSON.parse(
        (await AsyncStorage.getItem("pending_workout_sessions:alice")) || "[]",
      ),
    ).toEqual([]);
  });
  it("drops a reset workout's queued sessions before they're sent, and keeps the others", async () => {
    render(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    const request = (clientSessionId: string) => ({
      clientSessionId, exerciseName: "Row", muscleGroup: "Back", startTime: 0, endTime: 60_000, durationSeconds: 60,
    });
    await act(async () => {
      await workout.saveWorkoutSessions([request("day-a-plan-1"), request("day-ab-plan-1"), request("day-a-added-30")]);
    });
    await act(async () => {
      await workout.discardPendingSessions("day-a-");
    });
    const saved = JSON.parse(
      (await AsyncStorage.getItem("pending_workout_sessions:alice")) || "[]",
    );
    expect(saved.map((item: { clientSessionId: string }) => item.clientSessionId)).toEqual(["day-ab-plan-1"]);
  });
  // Finish after Resume on Today's workout
  const row = (clientSessionId: string, reps = 5) => ({
    clientSessionId, exerciseName: "Row", muscleGroup: "Back", startTime: 0, endTime: 60_000, durationSeconds: 60,
    setDetails: [{ reps }],
  });
  const stored = async (key: string) => JSON.parse((await AsyncStorage.getItem(`${key}:alice`)) || "[]");
  const ids = (requests: { clientSessionId: string }[]) => requests.map((request) => request.clientSessionId);
  it("swaps a resumed workout's History rows in one request, replacing its rows still waiting", async () => {
    render(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    // Offline: the first Finish's rows wait, and so does the swap, which takes the workout's rows' place
    await act(async () => {
      await workout.saveWorkoutSessions([row("day-a-plan-1"), row("day-a-plan-2"), row("day-b-plan-1")]);
      await workout.replaceWorkoutSessions("day-a", [row("day-a-plan-1", 8)]);
      await workout.flushPendingSessions();
    });
    expect(ids(await stored("pending_workout_sessions"))).toEqual(["day-b-plan-1"]);
    expect(await stored("pending_workout_replacements")).toEqual([{
      workoutId: "day-a", sessions: [expect.objectContaining({ clientSessionId: "day-a-plan-1", ownerUsername: "alice", setDetails: [{ reps: 8 }] })],
    }]);
    // A newer swap of the same workout replaces the waiting one
    await act(async () => {
      await workout.replaceWorkoutSessions("day-a", [row("day-a-plan-1", 9), row("day-a-added-4")]);
      await workout.flushPendingSessions();
    });
    expect((await stored("pending_workout_replacements")).map((item: { sessions: { clientSessionId: string }[] }) =>
      ids(item.sessions))).toEqual([["day-a-plan-1", "day-a-added-4"]]);

    // Back online: the other workout's row goes first, then the swap
    (sessionAPI.postSession as jest.Mock).mockClear().mockResolvedValue({ id: 1 });
    (sessionAPI.replaceWorkoutSessions as jest.Mock).mockClear().mockResolvedValue([]);
    await act(async () => {
      await workout.flushPendingSessions();
    });
    expect((sessionAPI.postSession as jest.Mock).mock.calls.map(([request]) => request.clientSessionId)).toEqual(["day-b-plan-1"]);
    expect(sessionAPI.replaceWorkoutSessions).toHaveBeenCalledTimes(1);
    expect(sessionAPI.replaceWorkoutSessions).toHaveBeenCalledWith("day-a", [
      expect.objectContaining({ clientSessionId: "day-a-plan-1", setDetails: [{ reps: 9 }] }),
      expect.objectContaining({ clientSessionId: "day-a-added-4" }),
    ]);
    expect(await stored("pending_workout_sessions")).toEqual([]);
    expect(await stored("pending_workout_replacements")).toEqual([]);
  });
  it("saves the rows one by one on a backend from before Resume, and drops a reset workout's swap", async () => {
    render(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    (sessionAPI.replaceWorkoutSessions as jest.Mock).mockRejectedValue(
      new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, { status: 404, data: {} } as AxiosResponse),
    );
    (sessionAPI.postSession as jest.Mock).mockResolvedValue({ id: 1 });
    await act(async () => {
      await workout.replaceWorkoutSessions("day-a", [row("day-a-plan-1"), row("day-a-added-4")]);
      await workout.flushPendingSessions();
    });
    expect((sessionAPI.postSession as jest.Mock).mock.calls.map(([request]) => request.clientSessionId))
      .toEqual(["day-a-plan-1", "day-a-added-4"]);
    expect(await stored("pending_workout_replacements")).toEqual([]);

    // Offline, then Reset: the waiting swap is dropped along with the workout's rows
    (sessionAPI.replaceWorkoutSessions as jest.Mock).mockRejectedValue(new Error("offline"));
    await act(async () => {
      await workout.replaceWorkoutSessions("day-c", [row("day-c-plan-1")]);
      await workout.replaceWorkoutSessions("day-cd", [row("day-cd-plan-1")]);
      await workout.discardPendingSessions("day-c-");
    });
    expect((await stored("pending_workout_replacements")).map((item: { workoutId: string }) => item.workoutId))
      .toEqual(["day-cd"]);
  });
  it("does not assign an unowned legacy queue to the signed-in user", async () => {
    await AsyncStorage.setItem(
      "pending_workout_sessions",
      JSON.stringify([{ exerciseName: "Unknown owner" }]),
    );
    render(
      <WorkoutProvider>
        <Probe />
      </WorkoutProvider>,
    );
    await act(async () => {});
    expect(sessionAPI.postSession).not.toHaveBeenCalled();
    expect(
      await AsyncStorage.getItem("pending_workout_sessions"),
    ).not.toBeNull();
  });
});
