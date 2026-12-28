import AsyncStorage from "@react-native-async-storage/async-storage";
import { isAxiosError } from "axios";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { continueTimer, pauseTimer, type SessionTimer } from "@/utils/sessionTimer";
import { isoDate } from "@/utils/weekdays";
import { cacheKeys } from "./cachedResources";
import { daySessionAPI, type DaySessionPayload, type DaySessionRecord, type DaySessionStatus } from "./daySessionAPI";
import type { ActiveRest, RestSetting } from "./guestWorkouts";
import { loggerFields as fields, type LoggerExercise } from "./mattLogger";
import { invalidateCached } from "./resourceCache";
import type { CreateSessionRequest, SetDetail } from "./sessionAPI";

/*
 * Each day's workout on Today's workout ("day sessions").
 *
 * Start creates the day's workout and makes it live. From then on every change (a typed weight, a
 * logged set, a rest timer, the session timer) is written here straight away, so nothing is lost
 * when the member switches days, leaves the page or the app closes. Finish marks it complete.
 * Resume makes a finished one live again, with its sets. Reset deletes it.
 *
 * Edit's tools also work before Start. The first change turns the day's plan into its workout here
 * with the status EDITING: kept on this phone only (the backend doesn't take that status), never
 * counted as a session, and made live by Start with the changes in it. Reset throws it away.
 *
 * The phone's copy comes first: it's kept in AsyncStorage and the screen reads it from memory, so
 * the workout works with no connection. For members a copy also goes to the backend
 * (services/daySessionAPI.ts) a moment after each change. The backend enforces the rules that must
 * hold across phones: one workout per day, and one live workout per member.
 */

export type DaySession = {
  /** The workout's id. Its History rows are "<id>-<exercise key>", which is how Reset finds them. */
  id: string;
  /** The day on the strip it belongs to, on the phone's calendar: "2026-12-16" */
  date: string;
  dayOfWeek: number;
  /**
   * LIVE (the "session live" state), COMPLETE, or EDITING: changed with Edit before Start, so it's
   * on this phone only and its times and timer mean nothing until Start sets them
   */
  status: DaySessionStatus;
  startedAt: number;
  /** The finish activity timer: 12 hours after Start or the last Resume it stops being live, Finish or not */
  finishBy: number;
  finishedAt: number | null;
  /**
   * Each Finish that Resume undid, oldest first: when it finished and when it resumed. History
   * leaves the time in between out. Missing on workouts saved before Resume existed.
   */
  resumes?: ResumeGap[];
  /** The session timer on screen. Pause, Continue and Restart change only this. */
  timer: SessionTimer;
  blocks: LoggerExercise[];
  rest: Record<string, RestSetting>;
  activeRest: ActiveRest | null;
  /** When it last changed. Between the phone and the backend, the newer copy wins. */
  updatedAt: number;
};

export type ResumeGap = { finishedAt: number; resumedAt: number };

export type StoredDaySession = DaySession & {
  /** The backend has this exact copy. Always true for guests, who have nothing to send. */
  synced: boolean;
  /** The backend refused this copy (e.g. another phone has a live workout). It's sent again once it changes. */
  refusedAt?: number;
  /** Why, for the screen to show */
  refusal?: string;
};

export type DaySessionState = {
  /** False until the saved copy has been read from the phone */
  ready: boolean;
  /** By date ("2026-12-16"): one workout per day */
  sessions: Record<string, StoredDaySession>;
  /** Members: workouts reset on this phone that the backend hasn't deleted yet */
  deleted: string[];
  /** Guests' session count: Start adds one, Reset takes one away. Members' count is the backend's. */
  count: number;
};

/** A member's username, or null for a guest */
export type DaySessionOwner = string | null;

/** The finish activity timer: how long a workout stays live without Finish */
export const FINISH_ACTIVITY_MS = 12 * 60 * 60 * 1000;

// Finished workouts older than this are dropped from the phone (the strip only shows this week;
// History keeps their sets). Live and unsent ones are always kept; old changes made before a Start
// that never came are dropped like finished ones.
const KEEP_DAYS = 35;
// Writes to the phone's storage are grouped: typing a weight changes the workout on every key
const WRITE_DELAY_MS = 300;
// Members' changes go to the backend once typing pauses, and again later if the network failed
const SYNC_DELAY_MS = 1500;
const RETRY_MS = 30_000;
// The backend refuses a session timer over two days; the app never gets near it
const MAX_TIMER_MS = 2 * 24 * 60 * 60 * 1000;

export function isLive(session: DaySession | undefined, now: number): session is DaySession {
  return session?.status === "LIVE" && now < session.finishBy;
}

/** The member's live workout, on whichever day it is. There's at most one (Start and Resume refuse a second). */
export function liveSession(state: DaySessionState, now: number): StoredDaySession | undefined {
  const liveSince = (session: DaySession) => lastResume(session) ?? session.startedAt;
  return Object.values(state.sessions)
    .filter((session) => isLive(session, now))
    .sort((a, b) => liveSince(b) - liveSince(a))[0];
}

/** A LIVE workout whose 12 hours are up: it gets finished as if Finish had been pressed */
export function isExpired(session: DaySession, now: number) {
  return session.status === "LIVE" && now >= session.finishBy;
}

/** When the last Resume was pressed, or null if the workout was never resumed */
export function lastResume(session: DaySession) {
  const resumes = session.resumes ?? [];
  return resumes.length ? resumes[resumes.length - 1].resumedAt : null;
}

/** It has been finished before, so History already has rows from it: the next Finish swaps them */
export function wasResumed(session: DaySession) {
  return lastResume(session) != null;
}

/** Letters, digits and "-" only, at most 60: what the backend accepts as a workout id */
export function newSessionId(now = Date.now()) {
  return `day-${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * When the member last did something that counts: the latest logged set, Start, or the last
 * Resume. A workout the 12-hour timer finishes ends here, so a forgotten Finish doesn't record a
 * 12-hour workout.
 */
export function lastActivity(session: DaySession) {
  const logged = session.blocks.flatMap((block) => block.rows.map((row) => row.loggedAt ?? 0));
  return Math.min(session.finishBy, Math.max(lastResume(session) ?? session.startedAt, ...logged));
}

/**
 * The History rows Finish saves: one per exercise with logged sets. Each set's time runs from the
 * set before it (or Start) to the moment it was logged; the last one runs to `finishedAt`.
 *
 * After a Resume the workout has several live stretches: Start to the first Finish, then each
 * Resume to the Finish after it. Each stretch is timed like that on its own, so the time between a
 * Finish and the Resume after it doesn't count, and a set logged after a Resume starts there.
 */
export function historyRequests(session: DaySession, finishedAt: number): CreateSessionRequest[] {
  const { startedAt } = session;
  const resumes = session.resumes ?? [];
  const stretches = [startedAt, ...resumes.map((gap) => gap.resumedAt)].map((from, index) =>
    ({ from, to: resumes[index]?.finishedAt ?? finishedAt }));
  const stretchOf = (time: number) => stretches.filter((stretch) => stretch.from <= time).pop() ?? stretches[0];
  const loggedRows = session.blocks.flatMap((block) => block.rows)
    .filter((row) => row.loggedAt != null)
    .sort((a, b) => a.loggedAt! - b.loggedAt!);
  const intervals = new Map(loggedRows.map((row, index) => {
    const stretch = stretchOf(row.loggedAt!);
    const previous = loggedRows[index - 1];
    const next = loggedRows[index + 1];
    const start = previous && stretchOf(previous.loggedAt!) === stretch ? previous.loggedAt! : stretch.from;
    const end = next && stretchOf(next.loggedAt!) === stretch ? row.loggedAt! : Math.max(stretch.to, row.loggedAt!);
    return [row, { start, end }];
  }));
  const secondsSinceStart = (time: number) => Math.max(0, Math.floor((time - startedAt) / 1000));

  return session.blocks.flatMap((block) => {
    if (block.exerciseId == null) return [];
    const logged = block.rows.filter((row) => row.loggedAt != null);
    if (!logged.length) return [];
    const setDetails = logged.map((row) =>
      Object.fromEntries(fields[block.mode].map(({ key }) => [key, row[key]])) as SetDetail);
    const starts = logged.map((row) => intervals.get(row)!.start);
    const ends = logged.map((row) => intervals.get(row)!.end);
    const duration = ends.reduce((total, end, index) =>
      total + Math.max(0, secondsSinceStart(end) - secondsSinceStart(starts[index])), 0);
    return [{
      clientSessionId: `${session.id}-${block.key}`,
      exerciseId: block.exerciseId,
      exerciseName: block.name,
      muscleGroup: block.muscle,
      startTime: Math.min(...starts),
      endTime: Math.max(...ends),
      durationSeconds: duration,
      notes: block.notes,
      setDetails,
    }];
  });
}

/** Finish: the workout is complete (not live), its session timer stops, and no rest is running */
export function finishedSession<T extends DaySession>(session: T, finishedAt: number): T {
  return { ...session, status: "COMPLETE", finishedAt, timer: pauseTimer(session.timer, finishedAt), activeRest: null };
}

/**
 * Resume: a finished workout is live again with all its sets, for a fresh 12 hours, and its session
 * timer goes on from where Finish stopped it. The Finish it undoes is kept in `resumes`.
 */
export function resumedSession<T extends DaySession>(session: T, now: number): T {
  const finishedAt = Math.min(session.finishedAt ?? now, now);
  return {
    ...session,
    status: "LIVE",
    finishedAt: null,
    finishBy: now + FINISH_ACTIVITY_MS,
    timer: continueTimer(session.timer, now),
    resumes: [...(session.resumes ?? []), { finishedAt, resumedAt: now }],
  };
}

// ---------------------------------------------------------------------------------------------
// The store: one per owner, read by screens through useSyncExternalStore

type Store = {
  state: DaySessionState;
  listeners: Set<() => void>;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => DaySessionState;
  loading?: Promise<void>;
  writeTimer?: ReturnType<typeof setTimeout>;
  writing: Promise<void>;
  syncTimer?: ReturnType<typeof setTimeout>;
  syncing: Promise<void>;
};

const EMPTY: DaySessionState = { ready: false, sessions: {}, deleted: [], count: 0 };
const emptySnapshot = () => EMPTY;
const stores = new Map<string, Store>();
const storeKey = (owner: DaySessionOwner) => owner == null ? "guest" : `member:${owner}`;
const storageKey = (owner: DaySessionOwner) => `day_sessions:${storeKey(owner)}`;

function storeFor(owner: DaySessionOwner): Store {
  const key = storeKey(owner);
  const existing = stores.get(key);
  if (existing) return existing;
  const store: Store = {
    state: EMPTY,
    listeners: new Set(),
    subscribe: (listener) => {
      store.listeners.add(listener);
      return () => { store.listeners.delete(listener); };
    },
    snapshot: () => store.state,
    writing: Promise.resolve(),
    syncing: Promise.resolve(),
  };
  stores.set(key, store);
  watchAppState();
  return store;
}

const current = (owner: DaySessionOwner, store: Store) => stores.get(storeKey(owner)) === store;

function setState(store: Store, state: DaySessionState) {
  store.state = state;
  store.listeners.forEach((listener) => listener());
}

// Applies a change; saves it on the phone soon after and, for members, sends it to the backend
function commit(owner: DaySessionOwner, store: Store, change: (state: DaySessionState) => DaySessionState, send = true) {
  if (!current(owner, store) || !store.state.ready) return false;
  const next = change(store.state);
  if (next === store.state) return false;
  setState(store, next);
  persistSoon(owner, store);
  if (send && owner != null) scheduleSync(owner);
  return true;
}

// Each change gets a newer time than the last, even if two land in the same millisecond or the
// phone's clock moved back, so the backend can always tell which copy is newer
const stamp = (previous = 0) => Math.max(Date.now(), previous + 1);

/** Reads the saved copy from the phone (once). Screens wait for `ready` before showing a workout. */
export function loadDaySessions(owner: DaySessionOwner): Promise<void> {
  const store = storeFor(owner);
  if (store.state.ready) return Promise.resolve();
  store.loading ??= AsyncStorage.getItem(storageKey(owner))
    .then(parseSaved, () => null)
    .then((saved) => {
      if (!current(owner, store)) return;
      setState(store, { ...EMPTY, ...withoutOldWorkouts(saved), ready: true });
      // Anything a closed app didn't get to send
      if (owner != null && needsSync(store.state)) scheduleSync(owner, 0);
    })
    .finally(() => { store.loading = undefined; });
  return store.loading;
}

function parseSaved(raw: string | null): Omit<DaySessionState, "ready"> | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved.sessions !== "object" || !Array.isArray(saved.deleted)) return null;
    return { sessions: saved.sessions, deleted: saved.deleted, count: Number(saved.count) || 0 };
  } catch {
    // A damaged copy starts empty rather than leaving the screen stuck
    return null;
  }
}

function withoutOldWorkouts(saved: Omit<DaySessionState, "ready"> | null) {
  if (!saved) return {};
  const cutoff = isoDate(new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000));
  const sessions = Object.fromEntries(Object.entries(saved.sessions).filter(([date, session]) =>
    date >= cutoff || session.status === "LIVE" || (!session.synced && session.status !== "EDITING")));
  return { ...saved, sessions };
}

/** Screens read the store with this; it redraws them whenever a workout changes. */
export function useDaySessionStore(owner: DaySessionOwner): DaySessionState {
  const store = storeFor(owner);
  const state = useSyncExternalStore(store.subscribe, store.snapshot, emptySnapshot);
  useEffect(() => { void loadDaySessions(owner); }, [owner]);
  return state;
}

export function getDaySessionState(owner: DaySessionOwner) {
  return storeFor(owner).state;
}

export function getDaySession(owner: DaySessionOwner, date: string): StoredDaySession | undefined {
  return storeFor(owner).state.sessions[date];
}

/**
 * Edit before Start: the day's plan becomes its workout on this phone (status EDITING), so the
 * change has somewhere to go. Refused (false) while the store is still loading or when the day
 * already has a workout. Nothing is sent and the session count doesn't change.
 */
export function editDaySession(owner: DaySessionOwner, session: DaySession): boolean {
  const store = storeFor(owner);
  return commit(owner, store, (state) => {
    if (state.sessions[session.date]) return state;
    const editing: StoredDaySession = {
      ...session, status: "EDITING", updatedAt: stamp(session.updatedAt), synced: owner == null,
    };
    return { ...state, sessions: { ...state.sessions, [session.date]: editing } };
  }, false);
}

/**
 * Start: the day's workout is created and goes live. A day changed with Edit before Start (EDITING,
 * with the same id) goes live with those changes. Refused (false) while the store is still loading,
 * when the day already has a workout, or when another workout is live: one at a time.
 */
export function startDaySession(owner: DaySessionOwner, session: DaySession): boolean {
  const store = storeFor(owner);
  return commit(owner, store, (state) => {
    const edited = state.sessions[session.date];
    if (edited && (edited.status !== "EDITING" || edited.id !== session.id)) return state;
    if (liveSession(state, session.startedAt)) return state;
    const started: StoredDaySession = {
      ...session,
      rest: edited ? { ...edited.rest, ...session.rest } : session.rest,
      updatedAt: stamp(Math.max(session.updatedAt, edited?.updatedAt ?? 0)),
      synced: owner == null,
    };
    return {
      ...state,
      sessions: { ...state.sessions, [session.date]: started },
      count: owner == null ? state.count + 1 : state.count,
    };
  });
}

/**
 * Resume: the day's finished workout goes live again (see resumedSession). Refused (false) while
 * the store is still loading, when the day's workout isn't finished, or when another workout is
 * live: one at a time. It's the same workout, so the session count doesn't change.
 */
export function resumeDaySession(owner: DaySessionOwner, date: string, now = Date.now()): boolean {
  const store = storeFor(owner);
  return commit(owner, store, (state) => {
    const previous = state.sessions[date];
    if (previous?.status !== "COMPLETE" || liveSession(state, now)) return state;
    const resumed: StoredDaySession = {
      ...resumedSession(previous, now),
      updatedAt: stamp(previous.updatedAt),
      synced: owner == null,
    };
    return { ...state, sessions: { ...state.sessions, [date]: resumed } };
  });
}

/** Any change to a day's workout. Returns false if that day has no workout. */
export function updateDaySession(owner: DaySessionOwner, date: string, change: (session: StoredDaySession) => DaySession): boolean {
  const store = storeFor(owner);
  return commit(owner, store, (state) => {
    const previous = state.sessions[date];
    if (!previous) return state;
    const next = change(previous);
    if (next === previous) return state;
    const updated: StoredDaySession = {
      ...next, id: previous.id, date,
      updatedAt: stamp(previous.updatedAt),
      synced: owner == null,
      refusedAt: previous.refusedAt,
      refusal: previous.refusal,
    };
    return { ...state, sessions: { ...state.sessions, [date]: updated } };
  });
}

/**
 * Reset: the day's workout is deleted from the phone (its History rows are removed by the caller,
 * see hooks/useDaySessions.ts). For members the backend deletes its copy and History rows too.
 * Changes made before Start (EDITING) were never sent or counted, so they're simply dropped.
 */
export function removeDaySession(owner: DaySessionOwner, date: string, id: string): boolean {
  const store = storeFor(owner);
  return commit(owner, store, (state) => {
    const removed = state.sessions[date];
    if (removed?.id !== id) return state;
    const sessions = { ...state.sessions };
    delete sessions[date];
    if (removed.status === "EDITING") return { ...state, sessions };
    return owner == null
      ? { ...state, sessions, count: Math.max(0, state.count - 1) }
      : { ...state, sessions, deleted: [...state.deleted, id] };
  });
}

// ---------------------------------------------------------------------------------------------
// Saving on the phone

function persistSoon(owner: DaySessionOwner, store: Store) {
  if (store.writeTimer) return;
  store.writeTimer = setTimeout(() => { void persistNow(owner, store); }, WRITE_DELAY_MS);
}

function persistNow(owner: DaySessionOwner, store: Store) {
  if (store.writeTimer) clearTimeout(store.writeTimer);
  store.writeTimer = undefined;
  // One write at a time, each with what's current when it runs, so an older copy never lands last
  store.writing = store.writing.then(() => {
    if (!current(owner, store) || !store.state.ready) return;
    const { sessions, deleted, count } = store.state;
    return AsyncStorage.setItem(storageKey(owner), JSON.stringify({ version: 1, sessions, deleted, count }));
  }).catch(() => {});
  return store.writing;
}

/** Writes any waiting changes now (tests, and the app going to the background) */
export function flushDaySessions(owner: DaySessionOwner) {
  return persistNow(owner, storeFor(owner));
}

let watchingAppState = false;
function watchAppState() {
  if (watchingAppState) return;
  watchingAppState = true;
  // The app can be closed any time after it leaves the screen, so waiting writes happen right away.
  // Back in the foreground, members' unsent changes go out.
  AppState.addEventListener?.("change", (status) => {
    for (const [key, store] of stores) {
      const owner = key === "guest" ? null : key.slice("member:".length);
      if (status !== "active") {
        if (store.writeTimer) void persistNow(owner, store);
      } else if (owner != null && store.state.ready && needsSync(store.state)) {
        scheduleSync(owner, 0);
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Members: sending to the backend

// Changes made before Start (EDITING) stay on the phone: the backend doesn't take that status
const waitingToSend = (session: StoredDaySession) => session.status !== "EDITING" &&
  !session.synced && (session.refusedAt == null || session.updatedAt > session.refusedAt);

const needsSync = (state: DaySessionState) =>
  state.deleted.length > 0 || Object.values(state.sessions).some(waitingToSend);

function scheduleSync(owner: string, delay = SYNC_DELAY_MS) {
  const store = storeFor(owner);
  if (store.syncTimer) clearTimeout(store.syncTimer);
  store.syncTimer = setTimeout(() => {
    store.syncTimer = undefined;
    void syncDaySessions(owner).catch(() => {});
  }, delay);
}

/** Sends every unsent change. Runs one at a time per member. */
export function syncDaySessions(owner: string): Promise<void> {
  const store = storeFor(owner);
  const run = store.syncing.then(() => sendChanges(owner, store));
  store.syncing = run.catch(() => {});
  return run;
}

// The backend said no for good (bad data, or a rule such as one live workout). Anything else (no
// connection, a server error, signed out) is worth trying again later.
function refused(error: unknown) {
  return isAxiosError(error) && [400, 404, 409, 422].includes(error.response?.status ?? 0);
}

// What the screen says under a refused workout. Nothing for a 404: that's a backend from before day
// sessions, where the workout simply stays on this phone (Finish still saves its sets to History).
function refusalMessage(error: unknown) {
  if (!isAxiosError(error) || error.response?.status === 404) return undefined;
  const message = error.response?.data?.message;
  if (typeof message === "string" && message.trim()) return `Saved on this phone only: ${message.trim()}`;
  return error.response?.status === 409
    ? "Saved on this phone only: your account already has a live workout, or a workout for this day, from another phone."
    : "Saved on this phone only: your account couldn’t take this workout.";
}

async function sendChanges(owner: string, store: Store) {
  await loadDaySessions(owner);
  if (!current(owner, store)) return;

  // Resets first. A day that was reset and started again can't be saved while the old workout
  // is still on the backend.
  for (const id of store.state.deleted) {
    try {
      await daySessionAPI.reset(id);
    } catch (error) {
      if (!refused(error)) return scheduleSync(owner, RETRY_MS);
    }
    commit(owner, store, (state) => ({ ...state, deleted: state.deleted.filter((item) => item !== id) }), false);
    // History, stats and the league no longer include its sets
    invalidateCached(cacheKeys.userPrefix(owner));
  }

  // Then finished workouts before live ones: ending one workout and starting another only works in that order
  const waiting = Object.values(store.state.sessions).filter(waitingToSend)
    .sort((a, b) => Number(a.status === "LIVE") - Number(b.status === "LIVE") || a.updatedAt - b.updatedAt);
  for (const sent of waiting) {
    let record: DaySessionRecord | undefined;
    let refusal: { message?: string } | undefined;
    try {
      record = await daySessionAPI.save(sent.id, toPayload(sent));
    } catch (error) {
      if (!refused(error)) return scheduleSync(owner, RETRY_MS);
      refusal = { message: refusalMessage(error) };
    }
    commit(owner, store, (state) => {
      const latest = state.sessions[sent.date];
      // Changed or reset while this copy was on its way: the newer copy goes next time
      if (latest?.id !== sent.id || latest.updatedAt !== sent.updatedAt) return state;
      const next: StoredDaySession = refusal ? { ...latest, refusedAt: latest.updatedAt, refusal: refusal.message }
        // The backend kept a newer copy (saved from another phone): use it here too
        : record && record.updatedAt > latest.updatedAt ? { ...fromRecord(record), synced: true }
        : { ...latest, synced: true, refusedAt: undefined, refusal: undefined };
      return { ...state, sessions: { ...state.sessions, [sent.date]: next } };
    }, false);
  }
}

function toPayload(session: DaySession): DaySessionPayload {
  const { timer } = session;
  return {
    workoutDate: session.date,
    dayOfWeek: session.dayOfWeek,
    status: session.status,
    startedAt: session.startedAt,
    // The backend counts the 12 hours from here when it's set
    resumedAt: lastResume(session),
    finishedAt: session.finishedAt,
    timerElapsedMs: Math.min(MAX_TIMER_MS, Math.max(0, Math.round(timer.elapsedMs))),
    timerRunningSince: timer.runningSince == null ? null : Math.max(timer.runningSince, session.startedAt),
    draft: JSON.stringify({
      blocks: session.blocks, rest: session.rest, activeRest: session.activeRest, resumes: session.resumes ?? [],
    }),
    updatedAt: session.updatedAt,
  };
}

function fromRecord(record: DaySessionRecord): DaySession {
  return {
    id: record.clientId,
    date: record.workoutDate,
    dayOfWeek: record.dayOfWeek,
    status: record.status,
    startedAt: record.startedAt,
    finishBy: record.finishBy,
    finishedAt: record.finishedAt ?? null,
    timer: { elapsedMs: record.timerElapsedMs, runningSince: record.timerRunningSince ?? null },
    ...parseDraft(record.draft),
    updatedAt: record.updatedAt,
  };
}

function parseDraft(text: string | null | undefined): Pick<DaySession, "blocks" | "rest" | "activeRest" | "resumes"> {
  let draft: Partial<DaySession> | null = null;
  try {
    draft = JSON.parse(text ?? "null");
  } catch {
    draft = null;
  }
  return {
    blocks: Array.isArray(draft?.blocks) ? draft.blocks : [],
    rest: draft?.rest && typeof draft.rest === "object" ? draft.rest : {},
    activeRest: draft?.activeRest ?? null,
    resumes: Array.isArray(draft?.resumes)
      ? draft.resumes.filter((gap) => Number.isFinite(gap?.finishedAt) && Number.isFinite(gap?.resumedAt))
      : [],
  };
}

/**
 * Brings this phone up to date with the backend for the dates from `from` to `to` (another phone
 * may have started, finished or reset a workout). Unsent changes on this phone are kept and sent.
 * Throws when the backend can't be reached; the phone's copy stays as it was.
 */
export async function refreshDaySessions(owner: string, from: string, to: string): Promise<void> {
  await loadDaySessions(owner);
  await syncDaySessions(owner).catch(() => {});
  const store = storeFor(owner);
  const askedAt = Date.now();
  const records = await daySessionAPI.list(from, to);
  commit(owner, store, (state) => {
    const remote = new Map(records
      .filter((record) => !state.deleted.includes(record.clientId))
      .map((record) => [record.workoutDate, record]));
    const sessions = { ...state.sessions };
    let changed = false;
    // Only copies this phone already sent, from before the question was asked, can be out of date
    const replaceable = (local: StoredDaySession) => local.synced && local.updatedAt < askedAt;
    for (const [date, local] of Object.entries(state.sessions)) {
      // Gone from the backend: reset on another phone
      if (date >= from && date <= to && !remote.has(date) && replaceable(local)) {
        delete sessions[date];
        changed = true;
      }
    }
    for (const [date, record] of remote) {
      const local = sessions[date];
      // A day changed here before Start gives way to a workout started for it on another phone
      const edited = local?.status === "EDITING";
      if (local && !edited && !(replaceable(local) && (local.id !== record.clientId || record.updatedAt > local.updatedAt))) continue;
      sessions[date] = { ...fromRecord(record), synced: true };
      changed = true;
    }
    return changed ? { ...state, sessions } : state;
  }, false);
}

/**
 * The session count: workouts started minus workouts reset. Finish doesn't change it. Nothing on
 * screen shows it yet. Members' count comes from the backend (it counts their saved workouts), so
 * it's the same on every phone; it throws when the backend can't be reached.
 */
export async function daySessionCount(owner: DaySessionOwner): Promise<number> {
  await loadDaySessions(owner);
  if (owner == null) return storeFor(null).state.count;
  await syncDaySessions(owner).catch(() => {});
  return daySessionAPI.count();
}

/** Tests: forget every store (the saved copies in AsyncStorage stay) */
export function resetDaySessionStores() {
  for (const store of stores.values()) {
    if (store.writeTimer) clearTimeout(store.writeTimer);
    if (store.syncTimer) clearTimeout(store.syncTimer);
  }
  stores.clear();
}
