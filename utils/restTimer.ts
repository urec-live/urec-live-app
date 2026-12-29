import type { ActiveRest } from "@/services/guestWorkouts";

// The rest countdown after a logged set, on Today's workout. Like the session timer it's stored as times
// rather than a ticking number (when it started, when it ends, and when it was paused while it's paused),
// so it keeps counting, or stays paused, while the member is on another day, another page or another app.

// What's left of the rest: it runs down to 0, except while it's paused
export function restLeftMs(rest: ActiveRest, now: number) {
  return Math.max(0, rest.deadline - (rest.pausedAt ?? now));
}

// Pause freezes what's left. A rest that's already paused, or already over, stays as it is.
export function pauseRest(rest: ActiveRest, now: number): ActiveRest {
  if (rest.pausedAt != null || rest.deadline <= now) return rest;
  return { ...rest, pausedAt: now };
}

// Play carries on from the same second. The start moves on by the paused time too, so the bar under
// the countdown carries on from where it stopped.
export function continueRest(rest: ActiveRest, now: number): ActiveRest {
  if (rest.pausedAt == null) return rest;
  const pausedFor = Math.max(0, now - rest.pausedAt);
  return { key: rest.key, startedAt: rest.startedAt + pausedFor, deadline: rest.deadline + pausedFor, pausedAt: null };
}

// −15s and +15s during a rest, running or paused: what's left changes, never below 0 or above `maxMs`.
// A paused rest taken down to 0 is over, so it's no longer paused.
export function addRestTime(rest: ActiveRest, deltaMs: number, now: number, maxMs: number): ActiveRest {
  const left = Math.min(maxMs, Math.max(0, restLeftMs(rest, now) + deltaMs));
  if (rest.pausedAt != null && left > 0) return { ...rest, deadline: rest.pausedAt + left };
  return { ...rest, deadline: now + left, pausedAt: null };
}
