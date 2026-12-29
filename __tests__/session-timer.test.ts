import {
  continueTimer, formatSessionTime, MAX_SET_TIME_MS, partsToMs, pauseTimer, restartTimer, setTimerTime, spokenSessionTime,
  startTimer, STOPPED_TIMER, timeParts, timerElapsed,
} from "@/utils/sessionTimer";

it("counts while running, holds still while paused, and goes on from where it stopped", () => {
  const started = startTimer(1_000);
  expect(timerElapsed(started, 6_000)).toBe(5_000);

  const paused = pauseTimer(started, 6_000);
  expect(paused).toEqual({ elapsedMs: 5_000, runningSince: null });
  expect(timerElapsed(paused, 60_000)).toBe(5_000);
  // Pausing twice changes nothing
  expect(pauseTimer(paused, 90_000)).toBe(paused);

  const continued = continueTimer(paused, 60_000);
  expect(timerElapsed(continued, 62_000)).toBe(7_000);
  // Continuing a running timer changes nothing
  expect(continueTimer(continued, 70_000)).toBe(continued);
  // A clock that moved back never makes the time go down
  expect(timerElapsed(continued, 50_000)).toBe(5_000);
});

it("restarts at 00:00, paused", () => {
  expect(restartTimer()).toEqual(STOPPED_TIMER);
  expect(timerElapsed(restartTimer(), 99_000)).toBe(0);
});

it("shows minutes and seconds, and hours once there are some", () => {
  expect(formatSessionTime(0)).toBe("00:00");
  expect(formatSessionTime(59_999)).toBe("00:59");
  expect(formatSessionTime(65_000)).toBe("01:05");
  expect(formatSessionTime(3_600_000 + 5 * 60_000 + 9_000)).toBe("01:05:09");
  expect(formatSessionTime(12 * 3_600_000)).toBe("12:00:00");
  expect(formatSessionTime(-5_000)).toBe("00:00");
});

it("says the time in words for screen readers", () => {
  expect(spokenSessionTime(0)).toBe("0 seconds");
  expect(spokenSessionTime(1_000)).toBe("1 second");
  expect(spokenSessionTime(65_000)).toBe("1 minute 5 seconds");
  expect(spokenSessionTime(3_600_000 + 1_000)).toBe("1 hour 1 second");
  expect(spokenSessionTime(2 * 3_600_000 + 2 * 60_000)).toBe("2 hours 2 minutes");
});

it("sets the time by hand, keeping a running timer running and a paused one paused", () => {
  const running = startTimer(1_000);
  const set = setTimerTime(running, 600_000, 50_000);
  expect(set).toEqual({ elapsedMs: 600_000, runningSince: 50_000 });
  expect(timerElapsed(set, 53_000)).toBe(603_000);

  const paused = pauseTimer(running, 9_000);
  expect(setTimerTime(paused, 65_000, 50_000)).toEqual({ elapsedMs: 65_000, runningSince: null });
  // Whole seconds only, never below 0, and never past 11:59:59
  expect(setTimerTime(paused, 65_400, 50_000).elapsedMs).toBe(65_000);
  expect(setTimerTime(paused, -5_000, 50_000).elapsedMs).toBe(0);
  expect(setTimerTime(paused, 13 * 3_600_000, 50_000).elapsedMs).toBe(MAX_SET_TIME_MS);
  expect(formatSessionTime(MAX_SET_TIME_MS)).toBe("11:59:59");
});

it("splits a time into the wheels' hours, minutes and seconds, and back", () => {
  expect(timeParts(3_600_000 + 5 * 60_000 + 9_400)).toEqual({ hours: 1, minutes: 5, seconds: 9 });
  expect(timeParts(-1)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
  expect(partsToMs({ hours: 1, minutes: 5, seconds: 9 })).toBe(3_909_000);
  expect(partsToMs(timeParts(MAX_SET_TIME_MS))).toBe(MAX_SET_TIME_MS);
});
