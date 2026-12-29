import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useDaySessions } from "@/hooks/useDaySessions";
import { getDaySessionState, loadDaySessions, resetDaySessionStores } from "@/services/daySessions";
import type { GuestDraft } from "@/services/guestWorkouts";
import type { LoggerExercise } from "@/services/mattLogger";
import { dayOfWeekOf, isoDate, weekDates } from "@/utils/weekdays";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/services/daySessionAPI", () => ({
  daySessionAPI: {
    list: jest.fn().mockResolvedValue([]),
    save: jest.fn((clientId: string, payload: { startedAt: number; status: string }) => Promise.resolve({
      ...payload, clientId, live: payload.status === "LIVE", editing: false, finishBy: payload.startedAt + 12 * 3_600_000,
    })),
    reset: jest.fn().mockResolvedValue(undefined),
    count: jest.fn(),
  },
}));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { userPrefix: (name: string) => `user:${name}:` } }));
jest.mock("@/services/resourceCache", () => ({ invalidateCached: jest.fn() }));
const mockSave = jest.fn();
const mockReplace = jest.fn();
const mockDiscard = jest.fn();
jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({ saveWorkoutSessions: mockSave, replaceWorkoutSessions: mockReplace, discardPendingSessions: mockDiscard }),
}));
let mockDraft: GuestDraft | null = null;
const mockFinishGuest = jest.fn();
const mockReplaceGuest = jest.fn();
const mockDeleteGuest = jest.fn();
const mockSaveDraft = jest.fn();
jest.mock("@/services/guestWorkouts", () => ({
  useGuestData: () => ({ ready: true, draft: mockDraft }),
  finishGuestWorkout: (...args: unknown[]) => mockFinishGuest(...args),
  replaceGuestWorkout: (...args: unknown[]) => mockReplaceGuest(...args),
  deleteGuestSessions: (...args: unknown[]) => mockDeleteGuest(...args),
  saveGuestDraft: (...args: unknown[]) => mockSaveDraft(...args),
}));

const tuesday = isoDate(weekDates(new Date())[1]);
const blocks = (loggedAt?: number): LoggerExercise[] => [{
  key: "plan-2", exerciseId: 11, name: "Pulldown", muscle: "Back", mode: "WEIGHT_REPS", hasPreviousSets: false,
  rows: [{ key: 1, reps: 10, weightLbs: 40, loggedAt }],
}];

beforeEach(async () => {
  resetDaySessionStores();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockDraft = null;
  mockSave.mockResolvedValue(undefined);
  mockReplace.mockResolvedValue(undefined);
  mockDiscard.mockResolvedValue(undefined);
  mockFinishGuest.mockResolvedValue(undefined);
  mockReplaceGuest.mockResolvedValue(undefined);
  mockDeleteGuest.mockResolvedValue(undefined);
  mockSaveDraft.mockResolvedValue(undefined);
});

afterEach(() => resetDaySessionStores());

async function renderSessions(owner: string | null) {
  const view = renderHook(() => useDaySessions(owner));
  await act(async () => { await loadDaySessions(owner); });
  return view;
}

it("saves a guest's finished sets in the guest database, and Reset deletes them", async () => {
  const { result } = await renderSessions(null);
  act(() => { result.current.actions.start({ id: "day-g1", date: tuesday, dayOfWeek: 2, blocks: blocks() }); });
  act(() => {
    result.current.actions.update(tuesday, (session) => ({ ...session, blocks: blocks(Date.now()) }));
  });
  expect(result.current.live?.id).toBe("day-g1");

  await act(async () => { await result.current.actions.finish(tuesday); });
  expect(mockFinishGuest).toHaveBeenCalledWith([expect.objectContaining({
    clientSessionId: "day-g1-plan-2", exerciseId: 11, setDetails: [{ weightLbs: 40, reps: 10 }],
  })]);
  expect(mockSave).not.toHaveBeenCalled();
  expect(result.current.state.sessions[tuesday].status).toBe("COMPLETE");
  expect(result.current.live).toBeUndefined();

  await act(async () => { await result.current.actions.reset(tuesday); });
  expect(mockDeleteGuest).toHaveBeenCalledWith("day-g1-");
  expect(result.current.state.sessions).toEqual({});
  expect(result.current.state.count).toBe(0);
});

it("saves a member's finished sets once, even when Finish is pressed twice", async () => {
  let saved = () => {};
  mockSave.mockImplementation(() => new Promise<void>((resolve) => { saved = resolve; }));
  const { result } = await renderSessions("alice");
  act(() => { result.current.actions.start({ id: "day-m1", date: tuesday, dayOfWeek: 2, blocks: blocks(Date.now()) }); });

  let results: boolean[] = [];
  await act(async () => {
    const both = Promise.all([result.current.actions.finish(tuesday), result.current.actions.finish(tuesday)]);
    saved();
    results = await both;
  });
  expect(results).toEqual([true, false]);
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(result.current.state.sessions[tuesday].status).toBe("COMPLETE");
});

it("swaps a member's History rows when a resumed workout is finished again", async () => {
  const { result } = await renderSessions("alice");
  act(() => { result.current.actions.start({ id: "day-r1", date: tuesday, dayOfWeek: 2, blocks: blocks(Date.now()) }); });
  await act(async () => { await result.current.actions.finish(tuesday); });
  expect(mockSave).toHaveBeenCalledWith([expect.objectContaining({ clientSessionId: "day-r1-plan-2" })]);

  act(() => { expect(result.current.actions.resume(tuesday)).toBe(true); });
  expect(result.current.state.sessions[tuesday].status).toBe("LIVE");
  await act(async () => { await result.current.actions.finish(tuesday); });
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("day-r1", [expect.objectContaining({ clientSessionId: "day-r1-plan-2" })]);
  expect(result.current.state.sessions[tuesday].status).toBe("COMPLETE");
});

it("swaps a guest's saved sets when a resumed workout is finished again, even with none left", async () => {
  const { result } = await renderSessions(null);
  act(() => { result.current.actions.start({ id: "day-r2", date: tuesday, dayOfWeek: 2, blocks: blocks(Date.now()) }); });
  await act(async () => { await result.current.actions.finish(tuesday); });
  act(() => { result.current.actions.resume(tuesday); });
  // Every set was deleted after resuming: History loses the workout's rows
  act(() => { result.current.actions.update(tuesday, (session) => ({ ...session, blocks: [] })); });
  await act(async () => { await result.current.actions.finish(tuesday); });
  expect(mockFinishGuest).toHaveBeenCalledTimes(1);
  expect(mockReplaceGuest).toHaveBeenCalledWith("day-r2-", []);
  expect(result.current.state.count).toBe(1);
});

it("keeps changes made before Start on the phone, uncounted, and Reset drops them without touching History", async () => {
  const { result } = await renderSessions(null);
  act(() => { expect(result.current.actions.edit({ id: "day-e1", date: tuesday, dayOfWeek: 2, blocks: blocks() })).toBe(true); });
  expect(result.current.state.sessions[tuesday]).toMatchObject({ status: "EDITING", timer: { elapsedMs: 0, runningSince: null } });
  expect(result.current.live).toBeUndefined();
  expect(result.current.state.count).toBe(0);
  await act(async () => { expect(await result.current.actions.reset(tuesday)).toBe(true); });
  expect(mockDeleteGuest).not.toHaveBeenCalled();
  expect(result.current.state.sessions[tuesday]).toBeUndefined();
});

it("swaps History rows for what's left when logged sets are taken away after Finish", async () => {
  const { result } = await renderSessions("alice");
  const twoSets = (): LoggerExercise[] => [{ ...blocks()[0], rows: [
    { key: 1, reps: 10, weightLbs: 40, loggedAt: Date.now() }, { key: 2, reps: 8, weightLbs: 45, loggedAt: Date.now() + 1 },
  ] }];
  act(() => { result.current.actions.start({ id: "day-h1", date: tuesday, dayOfWeek: 2, blocks: twoSets() }); });
  // Live, History has nothing from it yet: there's nothing to swap
  await act(async () => { expect(await result.current.actions.rewriteHistory(tuesday, [])).toBe(false); });
  await act(async () => { await result.current.actions.finish(tuesday); });

  const oneSet = [{ ...twoSets()[0], rows: [twoSets()[0].rows[0]] }];
  await act(async () => { expect(await result.current.actions.rewriteHistory(tuesday, oneSet)).toBe(true); });
  expect(mockReplace).toHaveBeenCalledWith("day-h1", [
    expect.objectContaining({ clientSessionId: "day-h1-plan-2", setDetails: [{ reps: 10, weightLbs: 40 }] }),
  ]);
  // The workout itself is the screen's to change, once History has
  expect(result.current.state.sessions[tuesday].blocks[0].rows).toHaveLength(2);
});

it("keeps a member's workout live when its sets couldn't be saved, so Finish can be pressed again", async () => {
  mockSave.mockRejectedValueOnce(new Error("Storage full"));
  const { result } = await renderSessions("alice");
  act(() => { result.current.actions.start({ id: "day-m2", date: tuesday, dayOfWeek: 2, blocks: blocks(Date.now()) }); });

  await act(async () => {
    await expect(result.current.actions.finish(tuesday)).rejects.toThrow("Storage full");
  });
  expect(result.current.state.sessions[tuesday].status).toBe("LIVE");
  await act(async () => { await result.current.actions.finish(tuesday); });
  expect(result.current.state.sessions[tuesday].status).toBe("COMPLETE");
});

it("removes a member's queued sets before the workout itself on Reset", async () => {
  const { result } = await renderSessions("alice");
  act(() => { result.current.actions.start({ id: "day-m3", date: tuesday, dayOfWeek: 2, blocks: blocks() }); });
  await act(async () => { await result.current.actions.reset(tuesday); });
  expect(mockDiscard).toHaveBeenCalledWith("day-m3-");
  expect(getDaySessionState("alice").deleted).toEqual(["day-m3"]);
  expect(result.current.state.sessions).toEqual({});
});

it("turns a guest's started workout from before this update into that day's live workout", async () => {
  const startedAt = Date.now() - 3_600_000;
  const dayOfWeek = dayOfWeekOf(new Date(startedAt));
  mockDraft = { id: "guest-old", dayOfWeek, blocks: blocks(startedAt + 60_000), startedAt, rest: {}, activeRest: null };
  const { result } = await renderSessions(null);

  await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledWith(null));
  const session = result.current.state.sessions[isoDate(new Date(startedAt))];
  expect(session).toMatchObject({ id: "guest-old", status: "LIVE", startedAt, dayOfWeek });
  expect(session.blocks[0].rows[0].loggedAt).toBe(startedAt + 60_000);
  expect(mockFinishGuest).not.toHaveBeenCalled();
});

it("finishes a guest's old workout straight away when its 12 hours are up, at its last set", async () => {
  const startedAt = Date.now() - 13 * 3_600_000;
  mockDraft = { id: "guest-older", dayOfWeek: dayOfWeekOf(new Date(startedAt)), blocks: blocks(startedAt + 600_000), startedAt };
  const { result } = await renderSessions(null);

  await waitFor(() => expect(mockFinishGuest).toHaveBeenCalledWith([
    expect.objectContaining({ clientSessionId: "guest-older-plan-2", startTime: startedAt, endTime: startedAt + 600_000 }),
  ]));
  await waitFor(() => expect(result.current.state.sessions[isoDate(new Date(startedAt))]).toMatchObject({
    status: "COMPLETE", finishedAt: startedAt + 600_000, timer: { elapsedMs: 600_000, runningSince: null },
  }));
});

it("drops a guest's old workout that was never started", async () => {
  mockDraft = { id: "guest-unstarted", dayOfWeek: 2, blocks: blocks(), startedAt: null };
  const { result } = await renderSessions(null);
  await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledWith(null));
  expect(result.current.state.sessions).toEqual({});
});
