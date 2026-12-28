import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { randomUUID } from "expo-crypto";

import type { Exercise } from "./exerciseAPI";
import type { LoggerExercise } from "./mattLogger";
import type { WorkoutPlanRequest } from "./planAPI";
import type { CreateSessionRequest, SessionResponse } from "./sessionAPI";

// A rest timer sits between two exercises, keyed by the exercise above it
export type RestSetting = { enabled: boolean; seconds: number };
// The rest counting down after a logged set. While it's paused, pausedAt holds when it was paused and
// the time left (deadline - pausedAt) stands still; see utils/restTimer.ts.
export type ActiveRest = { key: string; startedAt: number; deadline: number; pausedAt?: number | null };

export type GuestDraft = {
  id: string;
  // The plan weekday (1 = Monday … 7 = Sunday) this workout is for; drafts saved before the weekday strip have none
  dayOfWeek?: number;
  blocks: LoggerExercise[];
  startedAt: number | null;
  // Only timers that were changed; the rest use the default (on, 2 minutes). Drafts saved before
  // the timers moved between exercises have restEnabled/restDuration/restDeadline instead; those are
  // ignored, so such a draft opens with the default timers.
  rest?: Record<string, RestSetting>;
  activeRest?: ActiveRest | null;
};

export type GuestRoutine = { id: string; plan: WorkoutPlanRequest };
type StoredSession = { id: number; owner: string | null; request: CreateSessionRequest };
type Backup = { owner: string; routine?: GuestRoutine; replacePlanId?: number };
type GuestData = {
  ready: boolean;
  error: boolean;
  draft: GuestDraft | null;
  catalog: Exercise[] | null;
  sessions: StoredSession[];
  routine: GuestRoutine | null;
  backup: Backup | null;
  declined: string[];
  backedUp: string[];
};

let state: GuestData = {
  ready: false, error: false, draft: null, catalog: null, sessions: [], routine: null,
  backup: null, declined: [], backedUp: [],
};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => state;
function update(patch: Partial<GuestData>) {
  state = { ...state, ...patch };
  listeners.forEach(listener => listener());
}

let database: Promise<SQLiteDatabase> | undefined;
let initializing: Promise<void> | undefined;
let tail: Promise<unknown> = Promise.resolve();

function open() {
  database ??= openDatabaseAsync("urec-guest-v1.db").then(async db => {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS guest_values (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS guest_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id TEXT NOT NULL UNIQUE,
        owner TEXT,
        payload TEXT NOT NULL
      );
    `);
    return db;
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

async function initialize() {
  if (state.ready) return;
  initializing ??= (async () => {
    const db = await open();
    const values = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM guest_values");
    const entries = new Map(values.map(row => [row.key, JSON.parse(row.value)]));
    const rows = await db.getAllAsync<{ id: number; owner: string | null; payload: string }>(
      "SELECT id, owner, payload FROM guest_sessions ORDER BY id DESC",
    );
    update({
      ready: true, error: false,
      draft: entries.get("draft") ?? null,
      catalog: entries.get("catalog:urec-v1") ?? null,
      routine: entries.get("routine") ?? null,
      backup: entries.get("backup") ?? null,
      declined: entries.get("declined") ?? [],
      backedUp: entries.get("backedUp") ?? [],
      sessions: rows.map(row => ({ id: row.id, owner: row.owner, request: JSON.parse(row.payload) })),
    });
  })().catch(error => {
    update({ error: true });
    throw error;
  }).finally(() => { initializing = undefined; });
  await initializing;
}

function write<T>(operation: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  const pending = tail.then(async () => {
    await initialize();
    return operation(await open());
  });
  tail = pending.catch(() => {});
  return pending;
}

type SqlWriter = Pick<SQLiteDatabase, "runAsync">;
const put = (db: SqlWriter, key: string, value: unknown) =>
  db.runAsync("INSERT OR REPLACE INTO guest_values (key, value) VALUES (?, ?)", key, JSON.stringify(value));

export function useGuestData(enabled = true) {
  const data = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => {
    if (enabled) void initialize().catch(() => {});
  }, [enabled]);
  return data;
}

let catalogRefresh: Promise<void> | undefined;
let catalogRefreshedAt = 0;
export function refreshGuestCatalog(force = false) {
  if (catalogRefresh) return catalogRefresh;
  if (!force && Date.now() - catalogRefreshedAt < 10 * 60_000) return Promise.resolve();
  catalogRefresh = (async () => {
    const { fetchPlanCatalog } = await import("./cachedResources");
    const catalog = (await fetchPlanCatalog()).filter(exercise => !exercise.custom);
    await write(async db => {
      await put(db, "catalog:urec-v1", catalog);
      update({ catalog });
    });
    catalogRefreshedAt = Date.now();
  })().finally(() => { catalogRefresh = undefined; });
  return catalogRefresh;
}

export function saveGuestDraft(draft: GuestDraft | null) {
  return write(async db => {
    await put(db, "draft", draft);
    update({ draft });
  });
}

export function finishGuestWorkout(requests: CreateSessionRequest[]) {
  return write(async db => {
    const added: StoredSession[] = [];
    await db.withExclusiveTransactionAsync(async transaction => {
      for (const request of requests) {
        if (!request.clientSessionId) throw new Error("Missing local session identifier");
        const result = await transaction.runAsync(
          "INSERT OR IGNORE INTO guest_sessions (client_id, payload) VALUES (?, ?)",
          request.clientSessionId, JSON.stringify(request),
        );
        if (result.changes) added.push({ id: result.lastInsertRowId, owner: null, request });
      }
      await put(transaction, "draft", null);
    });
    update({ draft: null, sessions: [...added, ...state.sessions] });
  });
}

// Reset on Today's workout: removes a guest workout's saved sets, whose ids all start with `prefix`.
// Rows already handed to an account by the sign-up backup belong to that account and stay.
export function deleteGuestSessions(prefix: string) {
  return write(async db => {
    await db.runAsync(
      "DELETE FROM guest_sessions WHERE owner IS NULL AND substr(client_id, 1, ?) = ?",
      prefix.length, prefix,
    );
    update({
      sessions: state.sessions.filter(row => row.owner !== null || !(row.request.clientSessionId ?? "").startsWith(prefix)),
    });
  });
}

// Finish after Resume on Today's workout: a guest workout's saved sets (ids starting with `prefix`,
// from the first Finish) are swapped for `requests`, the whole workout, in one transaction, so
// History never shows neither or both. Rows already handed to an account by the sign-up backup
// belong to that account and stay.
export function replaceGuestWorkout(prefix: string, requests: CreateSessionRequest[]) {
  return write(async db => {
    const added: StoredSession[] = [];
    await db.withExclusiveTransactionAsync(async transaction => {
      await transaction.runAsync(
        "DELETE FROM guest_sessions WHERE owner IS NULL AND substr(client_id, 1, ?) = ?",
        prefix.length, prefix,
      );
      for (const request of requests) {
        if (!request.clientSessionId?.startsWith(prefix)) throw new Error("Missing local session identifier");
        const result = await transaction.runAsync(
          "INSERT OR IGNORE INTO guest_sessions (client_id, payload) VALUES (?, ?)",
          request.clientSessionId, JSON.stringify(request),
        );
        if (result.changes) added.push({ id: result.lastInsertRowId, owner: null, request });
      }
    });
    const replaced = (row: StoredSession) =>
      row.owner === null && (row.request.clientSessionId ?? "").startsWith(prefix);
    update({ sessions: [...added, ...state.sessions.filter(row => !replaced(row))] });
  });
}

export function saveGuestRoutine(plan: WorkoutPlanRequest) {
  return write(async db => {
    const current = state.routine?.id;
    const routine = { id: current && current !== state.backup?.routine?.id ? current : randomUUID(), plan };
    await put(db, "routine", routine);
    update({ routine });
  });
}

export function localSessionResponses(rows: StoredSession[], owner: string | null): SessionResponse[] {
  return rows.filter(row => row.owner === owner).map(({ id, request }) => ({
    id: -id,
    clientSessionId: request.clientSessionId,
    exerciseName: request.exerciseName,
    exerciseId: request.exerciseId,
    machineName: null,
    machineCode: null,
    muscleGroup: request.muscleGroup,
    startedAt: new Date(request.startTime).toISOString(),
    endedAt: new Date(request.endTime).toISOString(),
    durationSeconds: request.durationSeconds,
    notes: request.notes,
    setDetails: request.setDetails?.map((set, index) => ({
      ...set, setNumber: index + 1, reps: set.reps ?? null, weightLbs: set.weightLbs ?? null,
    })),
  }));
}

export function mergeLocalSessions(remote: SessionResponse[], local: SessionResponse[]) {
  const acknowledged = new Set(remote.map(row => row.clientSessionId).filter(Boolean));
  return [...remote, ...local.filter(row => !acknowledged.has(row.clientSessionId))];
}

export function beginGuestBackup(owner: string, includeRoutine: boolean, replacePlanId?: number, skipRoutine = false) {
  return write(async db => {
    if (state.backup && state.backup.owner !== owner) return;
    const routine = skipRoutine ? undefined : includeRoutine ? state.routine ?? state.backup?.routine : state.backup?.routine;
    if (!routine && !state.backup && !state.sessions.some(row => row.owner === null || row.owner === owner)) return;
    const backup = { owner, routine, replacePlanId: replacePlanId ?? state.backup?.replacePlanId };
    await db.withExclusiveTransactionAsync(async transaction => {
      await transaction.runAsync("UPDATE guest_sessions SET owner = ? WHERE owner IS NULL", owner);
      await put(transaction, "backup", backup);
    });
    update({ backup, sessions: state.sessions.map(row => row.owner === null ? { ...row, owner } : row) });
  });
}

export function declineGuestBackup(owner: string) {
  return write(async db => {
    const declined = [...new Set([...state.declined, owner])];
    await put(db, "declined", declined);
    update({ declined });
  });
}

export const guestBackupSnapshot = () => ({ backup: state.backup, sessions: state.sessions });

export function completeGuestBackup(owner: string, sessionIds: string[], routineId?: string) {
  return write(async db => {
    if (state.backup?.owner !== owner) return;
    const backedUp = [...new Set([...state.backedUp, owner])];
    const routine = state.routine?.id === routineId ? null : state.routine;
    const acknowledged = new Set(sessionIds);
    const pending = state.sessions.filter(row => row.owner !== owner || !acknowledged.has(row.request.clientSessionId ?? ""));
    const pendingRoutine = state.backup.routine?.id === routineId ? undefined : state.backup.routine;
    const backup = pendingRoutine || pending.some(row => row.owner === owner)
      ? { ...state.backup, routine: pendingRoutine } : null;
    await db.withExclusiveTransactionAsync(async transaction => {
      for (const id of sessionIds) {
        await transaction.runAsync("DELETE FROM guest_sessions WHERE owner = ? AND client_id = ?", owner, id);
      }
      await put(transaction, "backup", backup);
      await put(transaction, "routine", routine);
      await put(transaction, "backedUp", backedUp);
    });
    update({ backup, routine, backedUp, sessions: pending });
  });
}

export function discardGuestBackup(owner: string) {
  return write(async db => {
    if (state.backup?.owner !== owner) return;
    await db.withExclusiveTransactionAsync(async transaction => {
      await transaction.runAsync("DELETE FROM guest_sessions WHERE owner = ?", owner);
      await put(transaction, "backup", null);
    });
    update({ backup: null, sessions: state.sessions.filter(row => row.owner !== owner) });
  });
}

export function useGuestCatalog(enabled: boolean) {
  const { catalog } = useGuestData(enabled);
  const [error, setError] = useState<unknown>(null);
  const refresh = useCallback(async () => {
    setError(null);
    try { await refreshGuestCatalog(true); }
    catch (reason) { setError(reason); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void refreshGuestCatalog().catch(reason => { if (active) setError(reason); });
    return () => { active = false; };
  }, [enabled]);
  return { data: catalog ?? undefined, loading: enabled && !catalog && !error, error, refresh };
}
