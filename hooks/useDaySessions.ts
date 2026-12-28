import { useCallback, useEffect, useMemo } from "react";
import { AppState } from "react-native";

import { useWorkout } from "@/contexts/WorkoutContext";
import {
  editDaySession, FINISH_ACTIVITY_MS, finishedSession, getDaySession, getDaySessionState, historyRequests, isExpired,
  lastActivity, liveSession, refreshDaySessions, removeDaySession, resumeDaySession, startDaySession,
  updateDaySession, useDaySessionStore, wasResumed, type DaySession, type DaySessionOwner, type StoredDaySession,
} from "@/services/daySessions";
import {
  deleteGuestSessions, finishGuestWorkout, replaceGuestWorkout, saveGuestDraft, useGuestData,
} from "@/services/guestWorkouts";
import type { LoggerExercise } from "@/services/mattLogger";
import { startTimer, STOPPED_TIMER } from "@/utils/sessionTimer";
import { dayOfWeekOf, isoDate, weekDates } from "@/utils/weekdays";

// How often an open screen checks for workouts whose 12 hours are up
const EXPIRY_CHECK_MS = 60_000;
// Workouts being finished right now. Two screens, or a tap and the 12-hour check, can't save one twice.
const finishing = new Set<string>();

export type StartInput = { id: string; date: string; dayOfWeek: number; blocks: LoggerExercise[] };

/**
 * Today's workout's day sessions for the signed-in member (or the guest), with the actions that
 * need more than the store: Finish and Reset also save or remove History rows, which live in
 * WorkoutContext's upload queue (members) or the guest database.
 */
export function useDaySessions(owner: DaySessionOwner) {
  const state = useDaySessionStore(owner);
  const { saveWorkoutSessions, replaceWorkoutSessions, discardPendingSessions } = useWorkout();
  const guest = useGuestData(owner == null);

  // Start: the workout goes live with the exercises on screen, and its session timer starts
  const start = useCallback(({ id, date, dayOfWeek, blocks }: StartInput) => {
    const now = Date.now();
    return startDaySession(owner, {
      id, date, dayOfWeek, status: "LIVE", startedAt: now, finishBy: now + FINISH_ACTIVITY_MS, finishedAt: null,
      timer: startTimer(now), blocks, rest: {}, activeRest: null, updatedAt: now,
    });
  }, [owner]);

  // Edit before Start: the first change turns the day's plan into its workout on this phone, with
  // that change in it (status EDITING). Start makes it live; Reset throws it away. Its times and
  // timer are placeholders until Start.
  const edit = useCallback(({ id, date, dayOfWeek, blocks }: StartInput) => {
    const now = Date.now();
    return editDaySession(owner, {
      id, date, dayOfWeek, status: "EDITING", startedAt: now, finishBy: now, finishedAt: null,
      timer: STOPPED_TIMER, blocks, rest: {}, activeRest: null, updatedAt: now,
    });
  }, [owner]);

  // Resume: a finished workout goes live again with its sets, and its timer goes on. History keeps
  // the first Finish's rows until it's finished again.
  const resume = useCallback((date: string) => resumeDaySession(owner, date, Date.now()), [owner]);

  // The day's workout as it is right now (handlers read this rather than what was last drawn)
  const get = useCallback((date: string) => getDaySession(owner, date), [owner]);

  const update = useCallback((date: string, change: (session: StoredDaySession) => DaySession) =>
    updateDaySession(owner, date, change), [owner]);

  // Finish (and the 12-hour timer): the logged sets go to History, then the workout is marked
  // complete with its timer stopped. If saving fails, it stays live and can be finished again.
  // After a Resume, History already has rows from the first Finish: they're swapped for the whole
  // workout in one go (sets added since, and exercises removed since, included).
  const finish = useCallback(async (date: string, finishedAt?: number) => {
    const session = getDaySession(owner, date);
    if (!session || session.status !== "LIVE" || finishing.has(session.id)) return false;
    finishing.add(session.id);
    try {
      const now = Date.now();
      const at = finishedAt ?? (isExpired(session, now) ? lastActivity(session) : now);
      const requests = historyRequests(session, at);
      if (wasResumed(session)) {
        if (owner == null) await replaceGuestWorkout(`${session.id}-`, requests);
        else await replaceWorkoutSessions(session.id, requests);
      } else if (owner == null) await finishGuestWorkout(requests);
      else if (requests.length) await saveWorkoutSessions(requests);
      updateDaySession(owner, date, (latest) =>
        latest.id === session.id && latest.status === "LIVE" ? finishedSession(latest, at) : latest);
      return true;
    } finally {
      finishing.delete(session.id);
    }
  }, [owner, saveWorkoutSessions, replaceWorkoutSessions]);

  // After Finish, Edit can still take logged sets away (one set, or an exercise with its sets), and
  // History has them. Its rows for this workout are swapped for what `blocks` leaves, in one go like
  // a second Finish, before the screen saves the change: if the swap fails, nothing has changed.
  const rewriteHistory = useCallback(async (date: string, blocks: LoggerExercise[]) => {
    const session = getDaySession(owner, date);
    if (session?.status !== "COMPLETE" || session.finishedAt == null || finishing.has(session.id)) return false;
    const requests = historyRequests({ ...session, blocks }, session.finishedAt);
    if (owner == null) await replaceGuestWorkout(`${session.id}-`, requests);
    else await replaceWorkoutSessions(session.id, requests);
    return true;
  }, [owner, replaceWorkoutSessions]);

  // Reset: History rows go first, so if that fails the workout is still there to reset again.
  // Members' rows already on the backend are deleted with the workout (see services/daySessions.ts).
  // Changes made before Start have no rows, so they're just dropped.
  const reset = useCallback(async (date: string) => {
    const session = getDaySession(owner, date);
    if (!session || finishing.has(session.id)) return false;
    if (session.status !== "EDITING") {
      const prefix = `${session.id}-`;
      if (owner == null) await deleteGuestSessions(prefix);
      else await discardPendingSessions(prefix);
    }
    return removeDaySession(owner, date, session.id);
  }, [owner, discardPendingSessions]);

  // The finish activity timer: a live workout nobody finished within 12 hours is finished here,
  // ending at its last logged set. Checked when the store is ready, every minute, and on return to the app.
  const completeExpired = useCallback(async () => {
    const now = Date.now();
    const expired = Object.values(getDaySessionState(owner).sessions).filter((session) => isExpired(session, now));
    for (const session of expired) await finish(session.date, lastActivity(session)).catch(() => false);
  }, [owner, finish]);

  useEffect(() => {
    if (!state.ready) return;
    void completeExpired();
    const interval = setInterval(() => { void completeExpired(); }, EXPIRY_CHECK_MS);
    const subscription = AppState.addEventListener?.("change", (status) => {
      if (status === "active") void completeExpired();
    });
    return () => {
      clearInterval(interval);
      subscription?.remove();
    };
  }, [state.ready, completeExpired]);

  // Guests' workouts used to be one saved draft. A started one becomes that day's live workout
  // (finished straight away if its 12 hours are up); one that was never started is dropped, since
  // a day is only a preview of the plan until Start.
  const draft = guest.draft;
  useEffect(() => {
    if (owner != null || !state.ready || !guest.ready || !draft) return;
    if (draft.startedAt != null) {
      const dayOfWeek = draft.dayOfWeek ?? dayOfWeekOf(new Date(draft.startedAt));
      const date = isoDate(weekDates(new Date(draft.startedAt))[dayOfWeek - 1]);
      startDaySession(null, {
        id: draft.id, date, dayOfWeek, status: "LIVE", startedAt: draft.startedAt,
        finishBy: draft.startedAt + FINISH_ACTIVITY_MS, finishedAt: null, timer: startTimer(draft.startedAt),
        blocks: draft.blocks, rest: draft.rest ?? {}, activeRest: draft.activeRest ?? null, updatedAt: Date.now(),
      });
      void completeExpired();
    }
    void saveGuestDraft(null).catch(() => {});
  }, [owner, state.ready, guest.ready, draft, completeExpired]);

  // Members: this week and last week from the backend, in case another phone changed something
  const refreshWeek = useCallback(async () => {
    if (owner == null) return;
    const week = weekDates(new Date());
    const from = new Date(week[0]);
    from.setDate(from.getDate() - 7);
    await refreshDaySessions(owner, isoDate(from), isoDate(week[6]));
  }, [owner]);

  const actions = useMemo(() => ({ start, edit, resume, get, update, finish, rewriteHistory, reset }),
    [start, edit, resume, get, update, finish, rewriteHistory, reset]);
  return { state, live: liveSession(state, Date.now()), actions, refreshWeek };
}

export type DaySessionActions = ReturnType<typeof useDaySessions>["actions"];
