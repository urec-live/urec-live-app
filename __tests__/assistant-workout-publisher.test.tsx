import { act, render } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React from "react";
import AssistantWorkoutPublisher from "@/components/AssistantWorkoutPublisher";
import { assistantWorkoutRevision, readAssistantWorkout } from "@/services/assistantWorkout";
import {
  FINISH_ACTIVITY_MS, finishedSession, loadDaySessions, resetDaySessionStores, startDaySession, updateDaySession, type DaySession,
} from "@/services/daySessions";
import { startTimer } from "@/utils/sessionTimer";

jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@/services/daySessionAPI", () => ({ daySessionAPI: { save: jest.fn(() => new Promise(() => {})) } }));

const DATE = "2026-12-28";
const live = (): DaySession => {
  const now = Date.now();
  return {
    id: "day-1", date: DATE, dayOfWeek: 1, status: "LIVE", startedAt: now, finishBy: now + FINISH_ACTIVITY_MS, finishedAt: null,
    timer: startTimer(now), rest: {}, activeRest: null, updatedAt: now,
    blocks: [{ key: "a", exerciseId: 11, name: "Lat Pulldown", muscle: "Back", mode: "WEIGHT_REPS", rows: [{ key: 1, reps: 10 }] }] as unknown as DaySession["blocks"],
  };
};

beforeEach(async () => { resetDaySessionStores(); await AsyncStorage.clear(); await loadDaySessions("sam"); });
afterEach(() => resetDaySessionStores());

it("gives the AI tab the live workout from Start to Finish, on any screen", () => {
  render(<AssistantWorkoutPublisher username="sam" />);
  expect(readAssistantWorkout("sam")).toBeUndefined();

  act(() => { startDaySession("sam", live()); });
  expect(readAssistantWorkout("sam")).toMatchObject({
    sessionId: "day-1", phase: "in_progress", source: "plan_logger",
    exercises: [{ exerciseId: 11, name: "Lat Pulldown", muscle: "Back", loggingMode: "WEIGHT_REPS", rows: [{ reps: 10 }] }],
  });
  expect(readAssistantWorkout("alex")).toBeUndefined();

  // Pausing the timer isn't a change to the workout: a question being answered stays valid
  const revision = assistantWorkoutRevision();
  act(() => { updateDaySession("sam", DATE, session => ({ ...session, timer: { elapsedMs: 5, runningSince: null } })); });
  expect(assistantWorkoutRevision()).toBe(revision);

  act(() => { updateDaySession("sam", DATE, session => finishedSession(session, Date.now())); });
  expect(readAssistantWorkout("sam")).toBeUndefined();
});
