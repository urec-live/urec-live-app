// The session timer on Today's workout: a stopwatch the member can pause, continue and restart.
// It's stored as "time counted before the last pause" plus "when it was last started", never as a
// ticking number, so it stays right while the app is closed or the phone is locked.
export type SessionTimer = {
  elapsedMs: number;
  // When it was last started or continued; null while it's paused or stopped
  runningSince: number | null;
};

export const STOPPED_TIMER: SessionTimer = { elapsedMs: 0, runningSince: null };

export function timerElapsed(timer: SessionTimer, now: number) {
  return timer.elapsedMs + (timer.runningSince == null ? 0 : Math.max(0, now - timer.runningSince));
}

export function startTimer(now: number): SessionTimer {
  return { elapsedMs: 0, runningSince: now };
}

// Pause, and also stopping at Finish: what has been counted so far is kept
export function pauseTimer(timer: SessionTimer, at: number): SessionTimer {
  if (timer.runningSince == null) return timer;
  return { elapsedMs: timerElapsed(timer, at), runningSince: null };
}

export function continueTimer(timer: SessionTimer, now: number): SessionTimer {
  return timer.runningSince == null ? { ...timer, runningSince: now } : timer;
}

// Restart only touches the time: it goes back to 00:00 and stays paused until Continue
export function restartTimer(): SessionTimer {
  return STOPPED_TIMER;
}

// The most the time can be set to by hand: 11:59:59, since a live workout finishes by itself 12 hours
// after Start
export const MAX_SET_TIME_MS = 12 * 60 * 60 * 1000 - 1000;

// Setting the time by hand (press and hold the time): from now on the timer shows `ms`, in whole
// seconds. A running timer keeps running from there, and a paused one stays paused. Like Restart,
// it changes only the timer: History's times come from when each set was logged.
export function setTimerTime(timer: SessionTimer, ms: number, now: number): SessionTimer {
  const elapsedMs = Math.min(MAX_SET_TIME_MS, Math.max(0, Math.floor(ms / 1000) * 1000));
  return { elapsedMs, runningSince: timer.runningSince == null ? null : now };
}

// A time split into the three wheels that set it: 3,909,000 ms is 1 hour, 5 minutes and 9 seconds
export type TimeParts = { hours: number; minutes: number; seconds: number };

export function timeParts(ms: number): TimeParts {
  const total = Math.floor(Math.max(0, ms) / 1000);
  return { hours: Math.floor(total / 3600), minutes: Math.floor(total / 60) % 60, seconds: total % 60 };
}

export function partsToMs({ hours, minutes, seconds }: TimeParts) {
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

// "01:05" under an hour, "01:05:09" from an hour on. Every part has two digits.
export function formatSessionTime(ms: number) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const parts = [Math.floor(total / 60) % 60, total % 60].map((part) => String(part).padStart(2, "0"));
  return hours > 0 ? [String(hours).padStart(2, "0"), ...parts].join(":") : parts.join(":");
}

// What screen readers say instead of "01:05": "1 minute 5 seconds"
export function spokenSessionTime(ms: number) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const units: [number, string][] = [
    [Math.floor(total / 3600), "hour"], [Math.floor(total / 60) % 60, "minute"], [total % 60, "second"],
  ];
  const said = units.filter(([value]) => value > 0).map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`);
  return said.length ? said.join(" ") : "0 seconds";
}
