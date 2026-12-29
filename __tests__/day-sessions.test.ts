import AsyncStorage from "@react-native-async-storage/async-storage";
import { AxiosError, type AxiosResponse } from "axios";

import { daySessionAPI, type DaySessionPayload, type DaySessionRecord } from "@/services/daySessionAPI";
import {
  daySessionCount, editDaySession, FINISH_ACTIVITY_MS, finishedSession, flushDaySessions, getDaySessionState, historyRequests,
  isExpired, isLive, lastActivity, liveSession, loadDaySessions, refreshDaySessions, removeDaySession,
  resetDaySessionStores, resumeDaySession, startDaySession, syncDaySessions, updateDaySession, wasResumed,
  type DaySession,
} from "@/services/daySessions";
import type { LoggerExercise } from "@/services/mattLogger";
import { invalidateCached } from "@/services/resourceCache";
import { isoDate } from "@/utils/weekdays";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/services/daySessionAPI", () => ({
  daySessionAPI: { list: jest.fn(), save: jest.fn(), reset: jest.fn(), count: jest.fn() },
}));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { userPrefix: (name: string) => `user:${name}:` } }));
jest.mock("@/services/resourceCache", () => ({ invalidateCached: jest.fn() }));

const api = daySessionAPI as jest.Mocked<typeof daySessionAPI>;
const MEMBER = "alice";
const HOUR = 3_600_000;

const pulldown = (rows: LoggerExercise["rows"]): LoggerExercise => ({
  key: "plan-2", exerciseId: 11, name: "Pulldown", muscle: "Back", mode: "WEIGHT_REPS", rows, hasPreviousSets: false,
});

function workout(date: string, overrides: Partial<DaySession> = {}): DaySession {
  const startedAt = overrides.startedAt ?? Date.now();
  return {
    id: `day-${date}`, date, dayOfWeek: 2, status: "LIVE", startedAt, finishBy: startedAt + FINISH_ACTIVITY_MS,
    finishedAt: null, timer: { elapsedMs: 0, runningSince: startedAt },
    blocks: [pulldown([{ key: 1, reps: 10, weightLbs: 40 }])], rest: {}, activeRest: null, updatedAt: startedAt,
    ...overrides,
  };
}

// The record the backend sends back for what it was sent
const record = (clientId: string, payload: DaySessionPayload): DaySessionRecord => ({
  ...payload, clientId, live: payload.status === "LIVE", editing: false, finishBy: payload.startedAt + FINISH_ACTIVITY_MS,
});

const httpError = (status: number, data: unknown = {}) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, { status, data } as AxiosResponse);

beforeEach(async () => {
  resetDaySessionStores();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  api.save.mockImplementation(async (clientId, payload) => record(clientId, payload));
  api.reset.mockResolvedValue(undefined);
  api.list.mockResolvedValue([]);
  await loadDaySessions(MEMBER);
  await loadDaySessions(null);
});

afterEach(() => {
  resetDaySessionStores();
  jest.useRealTimers();
});

describe("rules on the phone", () => {
  it("keeps one workout per day and one live workout at a time", () => {
    expect(startDaySession(MEMBER, workout("2026-12-15"))).toBe(true);
    // The same day again, or another day while this one is live
    expect(startDaySession(MEMBER, workout("2026-12-15", { id: "day-again" }))).toBe(false);
    expect(startDaySession(MEMBER, workout("2026-12-16"))).toBe(false);
    expect(liveSession(getDaySessionState(MEMBER), Date.now())?.date).toBe("2026-12-15");

    // Once it's finished, another day can start
    updateDaySession(MEMBER, "2026-12-15", (session) => finishedSession(session, Date.now()));
    expect(startDaySession(MEMBER, workout("2026-12-16"))).toBe(true);
    expect(liveSession(getDaySessionState(MEMBER), Date.now())?.date).toBe("2026-12-16");
  });

  it("refuses to start before the phone's copy has been read", () => {
    resetDaySessionStores();
    expect(startDaySession(MEMBER, workout("2026-12-15"))).toBe(false);
    expect(getDaySessionState(MEMBER).sessions).toEqual({});
  });

  it("stops counting a workout as live 12 hours after Start", () => {
    const session = workout("2026-12-15", { startedAt: 0 });
    expect(isLive(session, 12 * HOUR - 1)).toBe(true);
    expect(isLive(session, 12 * HOUR)).toBe(false);
    expect(isExpired(session, 12 * HOUR)).toBe(true);
    // A finished workout is never "expired": there's nothing left to finish
    expect(isExpired(finishedSession(session, 1_000), 13 * HOUR)).toBe(false);
  });

  it("stamps every change as newer than the last, even within the same millisecond", () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(50_000);
    try {
      startDaySession(MEMBER, workout("2026-12-15"));
      const stamps = [getDaySessionState(MEMBER).sessions["2026-12-15"].updatedAt];
      for (let i = 0; i < 3; i++) {
        updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, activeRest: null, rest: { [i]: { enabled: true, seconds: 60 } } }));
        stamps.push(getDaySessionState(MEMBER).sessions["2026-12-15"].updatedAt);
      }
      expect(stamps).toEqual([50_001, 50_002, 50_003, 50_004]);
    } finally {
      clock.mockRestore();
    }
  });

  it("counts a guest's workouts: Start adds one, Finish nothing, Reset takes one away", async () => {
    startDaySession(null, workout("2026-12-14", { dayOfWeek: 1 }));
    updateDaySession(null, "2026-12-14", (session) => finishedSession(session, Date.now()));
    startDaySession(null, workout("2026-12-15"));
    expect(await daySessionCount(null)).toBe(2);
    removeDaySession(null, "2026-12-15", "day-2026-12-15");
    expect(await daySessionCount(null)).toBe(1);
    // Guests have no backend copy to send
    expect(getDaySessionState(null).sessions["2026-12-14"].synced).toBe(true);
    expect(api.save).not.toHaveBeenCalled();
  });
});

describe("Resume", () => {
  it("makes a finished workout live again for 12 hours from the Resume, with its sets, timer and count", () => {
    const startedAt = Date.now() - 20 * HOUR;
    expect(startDaySession(null, workout("2026-12-15", { startedAt }))).toBe(true);
    updateDaySession(null, "2026-12-15", (session) => finishedSession(session, startedAt + HOUR));
    expect(wasResumed(getDaySessionState(null).sessions["2026-12-15"])).toBe(false);

    const now = Date.now();
    expect(resumeDaySession(null, "2026-12-15", now)).toBe(true);
    const resumed = getDaySessionState(null).sessions["2026-12-15"];
    expect(resumed).toMatchObject({
      id: "day-2026-12-15", status: "LIVE", startedAt, finishedAt: null, finishBy: now + FINISH_ACTIVITY_MS,
      // The timer goes on from the hour it showed at Finish
      timer: { elapsedMs: HOUR, runningSince: now },
      resumes: [{ finishedAt: startedAt + HOUR, resumedAt: now }],
    });
    expect(resumed.blocks).toEqual(workout("2026-12-15").blocks);
    expect(isLive(resumed, now)).toBe(true);
    expect(wasResumed(resumed)).toBe(true);
    // Still the one workout: the count doesn't change
    expect(getDaySessionState(null).count).toBe(1);

    // Finished and resumed again: every gap is kept, oldest first
    updateDaySession(null, "2026-12-15", (session) => finishedSession(session, now + HOUR));
    expect(resumeDaySession(null, "2026-12-15", now + 2 * HOUR)).toBe(true);
    expect(getDaySessionState(null).sessions["2026-12-15"].resumes).toEqual([
      { finishedAt: startedAt + HOUR, resumedAt: now }, { finishedAt: now + HOUR, resumedAt: now + 2 * HOUR },
    ]);
  });

  it("refuses while another workout is live, and for a day whose workout isn't finished", () => {
    startDaySession(null, workout("2026-12-15"));
    updateDaySession(null, "2026-12-15", (session) => finishedSession(session, Date.now()));
    startDaySession(null, workout("2026-12-16"));
    expect(resumeDaySession(null, "2026-12-15")).toBe(false);
    expect(resumeDaySession(null, "2026-12-16")).toBe(false);
    expect(resumeDaySession(null, "2026-12-17")).toBe(false);
    expect(getDaySessionState(null).sessions["2026-12-15"].status).toBe("COMPLETE");
  });

  it("sends the backend the last Resume, so its 12 hours count from there, and keeps the gaps in the draft", async () => {
    const startedAt = Date.now() - 20 * HOUR;
    startDaySession(MEMBER, workout("2026-12-15", { startedAt }));
    updateDaySession(MEMBER, "2026-12-15", (session) => finishedSession(session, startedAt + HOUR));
    const now = Date.now();
    resumeDaySession(MEMBER, "2026-12-15", now);
    await syncDaySessions(MEMBER);
    expect(api.save).toHaveBeenLastCalledWith("day-2026-12-15", expect.objectContaining({
      status: "LIVE", startedAt, resumedAt: now, finishedAt: null,
    }));
    expect(JSON.parse(api.save.mock.lastCall![1].draft).resumes).toEqual([{ finishedAt: startedAt + HOUR, resumedAt: now }]);
  });
});

describe("changes made with Edit before Start (EDITING)", () => {
  const editing = (date: string, overrides: Partial<DaySession> = {}) =>
    workout(date, { status: "EDITING", timer: { elapsedMs: 0, runningSince: null }, ...overrides });

  it("stay on the phone, unsent, until Start makes them live with the changes", async () => {
    expect(editDaySession(MEMBER, editing("2026-12-15"))).toBe(true);
    // One workout per day still
    expect(editDaySession(MEMBER, editing("2026-12-15", { id: "day-again" }))).toBe(false);
    updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, blocks: [pulldown([{ key: 1 }, { key: 2 }])] }));
    await syncDaySessions(MEMBER);
    expect(api.save).not.toHaveBeenCalled();
    const edited = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(edited.status).toBe("EDITING");
    expect(isLive(edited, Date.now())).toBe(false);
    expect(liveSession(getDaySessionState(MEMBER), Date.now())).toBeUndefined();

    // Start with another id is refused; with its own it goes live, keeping the changes
    expect(startDaySession(MEMBER, workout("2026-12-15", { id: "day-other" }))).toBe(false);
    expect(startDaySession(MEMBER, workout("2026-12-15", { blocks: edited.blocks }))).toBe(true);
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"]).toMatchObject({ status: "LIVE", synced: false });
    await syncDaySessions(MEMBER);
    expect(api.save).toHaveBeenCalledWith("day-2026-12-15", expect.objectContaining({ status: "LIVE" }));
    expect(JSON.parse(api.save.mock.calls[0][1].draft).blocks[0].rows).toHaveLength(2);
  });

  it("count as a guest's session only from Start, and Reset drops them without a trace", async () => {
    editDaySession(null, editing("2026-12-15"));
    expect(getDaySessionState(null).count).toBe(0);
    expect(removeDaySession(null, "2026-12-15", "day-2026-12-15")).toBe(true);
    expect(getDaySessionState(null)).toMatchObject({ sessions: {}, count: 0 });
    editDaySession(null, editing("2026-12-16"));
    startDaySession(null, workout("2026-12-16"));
    expect(getDaySessionState(null).count).toBe(1);

    // The backend never had a member's, so there's nothing for it to delete
    editDaySession(MEMBER, editing("2026-12-17"));
    removeDaySession(MEMBER, "2026-12-17", "day-2026-12-17");
    expect(getDaySessionState(MEMBER)).toMatchObject({ sessions: {}, deleted: [] });
    await syncDaySessions(MEMBER);
    expect(api.reset).not.toHaveBeenCalled();
  });

  it("give way to a workout started for that day on another phone, and stay when there's none", async () => {
    editDaySession(MEMBER, editing("2026-12-15"));
    editDaySession(MEMBER, editing("2026-12-16"));
    api.list.mockResolvedValue([record("day-other-phone", {
      workoutDate: "2026-12-16", dayOfWeek: 3, status: "LIVE", startedAt: 1_000, finishedAt: null, timerElapsedMs: 0,
      timerRunningSince: 1_000, draft: JSON.stringify({ blocks: [], rest: {}, activeRest: null }), updatedAt: 1_000,
    })]);
    await refreshDaySessions(MEMBER, "2026-12-14", "2026-12-20");
    const { sessions } = getDaySessionState(MEMBER);
    expect(sessions["2026-12-15"].status).toBe("EDITING");
    expect(sessions["2026-12-16"]).toMatchObject({ id: "day-other-phone", status: "LIVE", synced: true });
  });

  it("are dropped from the phone once they're more than 35 days old", async () => {
    const old = isoDate(new Date(Date.now() - 40 * 24 * HOUR));
    await AsyncStorage.setItem(`day_sessions:member:${MEMBER}`, JSON.stringify({
      version: 1, deleted: [], count: 0, sessions: { [old]: { ...editing(old), synced: false } },
    }));
    resetDaySessionStores();
    await loadDaySessions(MEMBER);
    expect(getDaySessionState(MEMBER).sessions).toEqual({});
  });
});

describe("the phone's saved copy", () => {
  it("is read back after the app closes, without finished workouts more than 35 days old", async () => {
    const old = isoDate(new Date(Date.now() - 40 * 24 * HOUR));
    const older = isoDate(new Date(Date.now() - 41 * 24 * HOUR));
    const oldest = isoDate(new Date(Date.now() - 42 * 24 * HOUR));
    const today = isoDate(new Date());
    await AsyncStorage.setItem(`day_sessions:member:${MEMBER}`, JSON.stringify({
      version: 1, deleted: ["day-reset"], count: 0, sessions: {
        // Finished and on the backend: dropped
        [oldest]: { ...finishedSession(workout(oldest), Date.now()), synced: true },
        // Finished but never sent: kept until it is
        [older]: { ...finishedSession(workout(older), Date.now()), synced: false },
        // Still marked live (the 12-hour check finishes it): kept
        [old]: { ...workout(old), synced: true },
        [today]: { ...finishedSession(workout(today), Date.now()), synced: true },
      },
    }));
    resetDaySessionStores();
    await loadDaySessions(MEMBER);

    const state = getDaySessionState(MEMBER);
    expect(Object.keys(state.sessions).sort()).toEqual([older, old, today].sort());
    expect(state.deleted).toEqual(["day-reset"]);
  });

  it("keeps every change, written a moment after it's made", async () => {
    jest.useFakeTimers();
    startDaySession(MEMBER, workout("2026-12-15"));
    updateDaySession(MEMBER, "2026-12-15", (session) => ({
      ...session, blocks: [pulldown([{ key: 1, reps: 12, weightLbs: 45, loggedAt: Date.now() }])],
    }));
    expect(await AsyncStorage.getItem(`day_sessions:member:${MEMBER}`)).toBeNull();
    await jest.advanceTimersByTimeAsync(300);
    await flushDaySessions(MEMBER);

    resetDaySessionStores();
    await loadDaySessions(MEMBER);
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].blocks[0].rows[0]).toMatchObject({ reps: 12, weightLbs: 45 });
  });

  it("starts empty when the saved copy is damaged", async () => {
    await AsyncStorage.setItem(`day_sessions:member:${MEMBER}`, "{not json");
    resetDaySessionStores();
    await loadDaySessions(MEMBER);
    expect(getDaySessionState(MEMBER)).toMatchObject({ ready: true, sessions: {}, deleted: [] });
  });
});

describe("sending to the backend", () => {
  it("sends resets first, then finished workouts, then the live one", async () => {
    const calls: string[] = [];
    api.reset.mockImplementation(async (id) => { calls.push(`reset ${id}`); });
    api.save.mockImplementation(async (id, payload) => { calls.push(`${payload.status} ${id}`); return record(id, payload); });

    startDaySession(MEMBER, workout("2026-12-13", { dayOfWeek: 7 }));
    removeDaySession(MEMBER, "2026-12-13", "day-2026-12-13");
    startDaySession(MEMBER, workout("2026-12-14", { dayOfWeek: 1 }));
    updateDaySession(MEMBER, "2026-12-14", (session) => finishedSession(session, Date.now()));
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);

    expect(calls).toEqual(["reset day-2026-12-13", "COMPLETE day-2026-12-14", "LIVE day-2026-12-15"]);
    const state = getDaySessionState(MEMBER);
    expect(state.deleted).toEqual([]);
    expect(Object.values(state.sessions).every((session) => session.synced)).toBe(true);
    // History, stats and the league are reloaded once the reset reaches the backend
    expect(invalidateCached).toHaveBeenCalledWith(`user:${MEMBER}:`);
    // Nothing left to send
    await syncDaySessions(MEMBER);
    expect(calls).toHaveLength(3);
  });

  it("sends the whole workout with its timer, and the 12-hour limit isn't the phone's to set", async () => {
    startDaySession(MEMBER, workout("2026-12-15", { startedAt: 1_000 }));
    await syncDaySessions(MEMBER);
    const [id, payload] = api.save.mock.lastCall!;
    expect(id).toBe("day-2026-12-15");
    expect(payload).toMatchObject({
      workoutDate: "2026-12-15", dayOfWeek: 2, status: "LIVE", startedAt: 1_000, finishedAt: null,
      timerElapsedMs: 0, timerRunningSince: 1_000,
    });
    expect(payload).not.toHaveProperty("finishBy");
    expect(JSON.parse(payload.draft).blocks[0].name).toBe("Pulldown");
  });

  it("keeps a refused workout on the phone, says why, and sends it again only once it changes", async () => {
    api.save.mockRejectedValueOnce(httpError(409));
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);

    let saved = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(saved).toMatchObject({ synced: false, status: "LIVE" });
    expect(saved.refusal).toBe(
      "Saved on this phone only: your account already has a live workout, or a workout for this day, from another phone.");
    await syncDaySessions(MEMBER);
    expect(api.save).toHaveBeenCalledTimes(1);

    // The server's own words when it gives some
    api.save.mockRejectedValueOnce(httpError(400, { message: "Pick a date near today." }));
    updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, rest: { a: { enabled: false, seconds: 120 } } }));
    await syncDaySessions(MEMBER);
    saved = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(saved.refusal).toBe("Saved on this phone only: Pick a date near today.");

    // Accepted once it changes again: the note goes away
    updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, rest: {} }));
    await syncDaySessions(MEMBER);
    saved = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(api.save).toHaveBeenCalledTimes(3);
    expect(saved).toMatchObject({ synced: true, refusal: undefined, refusedAt: undefined });
  });

  it("keeps workouts on the phone without a warning when the backend predates day sessions", async () => {
    api.save.mockRejectedValue(httpError(404));
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);
    const saved = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(saved.synced).toBe(false);
    expect(saved.refusal).toBeUndefined();
    // Sent again only once it changes, not on every sync
    await syncDaySessions(MEMBER);
    expect(api.save).toHaveBeenCalledTimes(1);
    updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, rest: {} }));
    await syncDaySessions(MEMBER);
    expect(api.save).toHaveBeenCalledTimes(2);
  });

  it("tries again in 30 seconds when the backend can't be reached", async () => {
    jest.useFakeTimers();
    api.save.mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);
    // Not refused: nothing to show, and it's still waiting to be sent
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].synced).toBe(false);
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].refusal).toBeUndefined();

    await jest.advanceTimersByTimeAsync(30_000);
    expect(api.save).toHaveBeenCalledTimes(2);
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].synced).toBe(true);
  });

  it("sends changes a moment after typing pauses, not on every key", async () => {
    jest.useFakeTimers();
    startDaySession(MEMBER, workout("2026-12-15"));
    for (const reps of [1, 12]) {
      updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, blocks: [pulldown([{ key: 1, reps }])] }));
      await jest.advanceTimersByTimeAsync(1_000);
    }
    expect(api.save).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(500);
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(JSON.parse(api.save.mock.lastCall![1].draft).blocks[0].rows[0].reps).toBe(12);
  });

  it("uses the backend's copy when it kept a newer one", async () => {
    api.save.mockImplementationOnce(async (id, payload) => record(id, {
      ...payload, status: "COMPLETE", finishedAt: payload.startedAt + 60_000, timerRunningSince: null,
      timerElapsedMs: 60_000, updatedAt: payload.updatedAt + 5_000,
      draft: JSON.stringify({ blocks: [pulldown([{ key: 1, reps: 8, weightLbs: 50, loggedAt: 5 }])], rest: {}, activeRest: null }),
    }));
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);

    const saved = getDaySessionState(MEMBER).sessions["2026-12-15"];
    expect(saved).toMatchObject({ status: "COMPLETE", synced: true, timer: { elapsedMs: 60_000, runningSince: null } });
    expect(saved.blocks[0].rows[0]).toMatchObject({ reps: 8, weightLbs: 50 });
  });

  it("doesn't mark a workout sent when it changed while the copy was on its way", async () => {
    let answer = () => {};
    api.save.mockImplementationOnce((id, payload) => new Promise((resolve) => { answer = () => resolve(record(id, payload)); }));
    startDaySession(MEMBER, workout("2026-12-15"));
    const sending = syncDaySessions(MEMBER);
    for (let i = 0; i < 20 && !api.save.mock.calls.length; i++) await Promise.resolve();
    expect(api.save).toHaveBeenCalledTimes(1);
    updateDaySession(MEMBER, "2026-12-15", (session) => ({ ...session, rest: { a: { enabled: false, seconds: 90 } } }));
    answer();
    await sending;
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].synced).toBe(false);
  });
});

describe("refreshing from the backend", () => {
  const remote = (date: string, overrides: Partial<DaySessionPayload> = {}, id = `day-${date}`) => record(id, {
    workoutDate: date, dayOfWeek: 2, status: "COMPLETE", startedAt: 1_000, finishedAt: 2_000, timerElapsedMs: 1_000,
    timerRunningSince: null, draft: JSON.stringify({ blocks: [], rest: {}, activeRest: null }), updatedAt: 9_000_000_000_000,
    ...overrides,
  });

  it("takes workouts from another phone, drops ones reset there, and keeps unsent changes", async () => {
    // On this phone: one sent workout (since reset on another phone), one sent and since finished
    // elsewhere, and one change the backend hasn't had yet
    for (const date of ["2026-12-14", "2026-12-15", "2026-12-16"]) {
      startDaySession(MEMBER, workout(date));
      updateDaySession(MEMBER, date, (session) => finishedSession(session, Date.now()));
    }
    await syncDaySessions(MEMBER);
    updateDaySession(MEMBER, "2026-12-16", (session) => ({ ...session, rest: { a: { enabled: false, seconds: 60 } } }));
    api.save.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    api.list.mockResolvedValue([
      remote("2026-12-15", { timerElapsedMs: 42_000 }),
      remote("2026-12-16", { timerElapsedMs: 7 }),
      remote("2026-12-17", { dayOfWeek: 4 }, "day-other-phone"),
    ]);

    // A minute later: only copies sent before the backend was asked can be out of date
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    try {
      await refreshDaySessions(MEMBER, "2026-12-14", "2026-12-20");
    } finally {
      clock.mockRestore();
    }

    const { sessions } = getDaySessionState(MEMBER);
    expect(Object.keys(sessions).sort()).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
    expect(sessions["2026-12-15"]).toMatchObject({ synced: true, timer: { elapsedMs: 42_000 } });
    expect(sessions["2026-12-16"]).toMatchObject({ synced: false, rest: { a: { enabled: false, seconds: 60 } } });
    expect(sessions["2026-12-17"]).toMatchObject({ id: "day-other-phone", synced: true });
    expect(api.list).toHaveBeenCalledWith("2026-12-14", "2026-12-20");
  });

  it("keeps the Resume gaps of a workout from another phone", async () => {
    api.list.mockResolvedValue([remote("2026-12-15", {
      status: "LIVE", resumedAt: 5_000,
      draft: JSON.stringify({ blocks: [], rest: {}, activeRest: null, resumes: [{ finishedAt: 2_000, resumedAt: 5_000 }, { oops: 1 }] }),
    })]);
    await refreshDaySessions(MEMBER, "2026-12-14", "2026-12-20");
    expect(getDaySessionState(MEMBER).sessions["2026-12-15"].resumes).toEqual([{ finishedAt: 2_000, resumedAt: 5_000 }]);
  });

  it("leaves days outside the dates asked about alone", async () => {
    startDaySession(MEMBER, workout("2026-12-01"));
    await syncDaySessions(MEMBER);
    await refreshDaySessions(MEMBER, "2026-12-14", "2026-12-20");
    expect(getDaySessionState(MEMBER).sessions["2026-12-01"]).toBeDefined();
  });

  it("doesn't bring back a workout that was reset here but not yet deleted there", async () => {
    startDaySession(MEMBER, workout("2026-12-15"));
    await syncDaySessions(MEMBER);
    removeDaySession(MEMBER, "2026-12-15", "day-2026-12-15");
    api.reset.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    api.list.mockResolvedValue([remote("2026-12-15")]);

    await refreshDaySessions(MEMBER, "2026-12-14", "2026-12-20");
    expect(getDaySessionState(MEMBER).sessions).toEqual({});
    expect(getDaySessionState(MEMBER).deleted).toEqual(["day-2026-12-15"]);
  });

  it("asks the backend for a member's session count", async () => {
    api.count.mockResolvedValue(5);
    expect(await daySessionCount(MEMBER)).toBe(5);
  });
});

describe("what Finish saves to History", () => {
  it("ends a forgotten workout at its last logged set, never past 12 hours", () => {
    const session = workout("2026-12-15", {
      startedAt: 1_000,
      blocks: [pulldown([{ key: 1, loggedAt: 61_000 }, { key: 2, loggedAt: 181_000 }, { key: 3 }])],
    });
    expect(lastActivity(session)).toBe(181_000);
    expect(lastActivity({ ...session, blocks: [] })).toBe(1_000);
    expect(lastActivity({ ...session, finishBy: 100_000 })).toBe(100_000);
    // Resumed and forgotten again: it ends at the later of its last set and the Resume
    expect(lastActivity({ ...session, resumes: [{ finishedAt: 200_000, resumedAt: 5 * HOUR }] })).toBe(5 * HOUR);
  });

  it("times each live stretch on its own, leaving out the time between a Finish and the Resume after it", () => {
    const session = workout("2026-12-15", {
      id: "day-x",
      startedAt: 0,
      resumes: [{ finishedAt: 100_000, resumedAt: 3_700_000 }],
      blocks: [
        pulldown([
          { key: 1, reps: 10, weightLbs: 40, loggedAt: 60_000 },
          { key: 2, reps: 8, weightLbs: 40, loggedAt: 3_760_000 },
        ]),
        { key: "added-30", exerciseId: 30, name: "Push-up", muscle: "Chest", mode: "REPS", hasPreviousSets: false,
          rows: [{ key: 3, reps: 12, loggedAt: 3_730_000 }] },
      ],
    });
    expect(historyRequests(session, 3_800_000)).toEqual([
      // Set 1 runs to the first Finish (100 s); set 2 from the push-ups to the second Finish (70 s)
      expect.objectContaining({
        clientSessionId: "day-x-plan-2", startTime: 0, endTime: 3_800_000, durationSeconds: 170,
        setDetails: [{ reps: 10, weightLbs: 40 }, { reps: 8, weightLbs: 40 }],
      }),
      // The push-ups came first after the Resume, so they start there rather than before the gap
      expect.objectContaining({
        clientSessionId: "day-x-added-30", startTime: 3_700_000, endTime: 3_730_000, durationSeconds: 30,
        setDetails: [{ reps: 12 }],
      }),
    ]);
  });

  it("saves one row per exercise with logged sets, timed from the set before, the last one to Finish", () => {
    const row = workout("2026-12-15", {
      id: "day-x",
      startedAt: 0,
      blocks: [
        pulldown([{ key: 1, reps: 10, weightLbs: 40, loggedAt: 60_000 }, { key: 2, reps: 6, weightLbs: 60 }]),
        { key: "plan-1", exerciseId: 10, name: "Row", muscle: "Back", mode: "WEIGHT_REPS", hasPreviousSets: false,
          notes: "Seat at 3", rows: [{ key: 3, reps: 8, weightLbs: 50, loggedAt: 150_000 }] },
        { key: "added-30", exerciseId: 30, name: "Push-up", muscle: "Chest", mode: "REPS", hasPreviousSets: false,
          rows: [{ key: 4, reps: 12 }] },
      ],
    });
    expect(historyRequests(row, 200_000)).toEqual([
      expect.objectContaining({
        clientSessionId: "day-x-plan-2", exerciseId: 11, startTime: 0, endTime: 60_000, durationSeconds: 60,
        setDetails: [{ reps: 10, weightLbs: 40 }],
      }),
      expect.objectContaining({
        clientSessionId: "day-x-plan-1", exerciseId: 10, startTime: 60_000, endTime: 200_000, durationSeconds: 140,
        notes: "Seat at 3", setDetails: [{ weightLbs: 50, reps: 8 }],
      }),
    ]);
  });
});
