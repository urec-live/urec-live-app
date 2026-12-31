import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { guestWorkoutStorage } from "./guestWorkoutStorage";
import type { GuestWorkoutSnapshot, GuestWorkoutWriter, StoredSession } from "./guestWorkoutStorage.types";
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

let initializing: Promise<void> | undefined;
let tail: Promise<unknown> = Promise.resolve();

function readState({ values, sessions }: GuestWorkoutSnapshot): GuestData {
  return {
    ready: true,
    error: false,
    draft: (values.get("draft") as GuestDraft | null) ?? null,
    catalog: (values.get("catalog:urec-v1") as Exercise[] | null) ?? null,
    routine: (values.get("routine") as GuestRoutine | null) ?? null,
    backup: (values.get("backup") as Backup | null) ?? null,
    declined: (values.get("declined") as string[]) ?? [],
    backedUp: (values.get("backedUp") as string[]) ?? [],
    sessions,
  };
}

async function initialize() {
  if (state.ready) return;
  initializing ??= guestWorkoutStorage.read().then(snapshot => {
    update(readState(snapshot));
  }).catch(error => {
    update({ error: true });
    throw error;
  }).finally(() => { initializing = undefined; });
  await initializing;
}

function write(operation: (db: GuestWorkoutWriter, current: GuestData) => Promise<Partial<GuestData> | void>) {
  const pending = tail.then(async () => {
    await initialize();
    const next = await guestWorkoutStorage.write(async db => {
      const current = readState(await db.read());
      const patch = await operation(db, current);
      return { ...current, ...patch };
    });
    update(next);
  });
  tail = pending.catch(() => {});
  return pending;
}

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
      await db.put("catalog:urec-v1", catalog);
      return { catalog };
    });
    catalogRefreshedAt = Date.now();
  })().finally(() => { catalogRefresh = undefined; });
  return catalogRefresh;
}

export function saveGuestDraft(draft: GuestDraft | null) {
  return write(async db => {
    await db.put("draft", draft);
    return { draft };
  });
}

export function finishGuestWorkout(requests: CreateSessionRequest[]) {
  return write(async (db, current) => {
    const added: StoredSession[] = [];
    for (const request of requests) {
      const row = await db.addSession(request);
      if (row) added.push(row);
    }
    await db.put("draft", null);
    return { draft: null, sessions: [...added, ...current.sessions] };
  });
}

// Reset on Today's workout: removes a guest workout's saved sets, whose ids all start with `prefix`.
// Rows already handed to an account by the sign-up backup belong to that account and stay.
export function deleteGuestSessions(prefix: string) {
  return write(async (db, current) => {
    await db.deleteUnownedSessions(prefix);
    return {
      sessions: current.sessions.filter(row => row.owner !== null || !(row.request.clientSessionId ?? "").startsWith(prefix)),
    };
  });
}

// Replace a resumed guest workout atomically, keeping sessions already assigned to an account.
export function replaceGuestWorkout(prefix: string, requests: CreateSessionRequest[]) {
  return write(async (db, current) => {
    const added: StoredSession[] = [];
    await db.deleteUnownedSessions(prefix);
    for (const request of requests) {
      if (!request.clientSessionId?.startsWith(prefix)) throw new Error("Missing local session identifier");
      const row = await db.addSession(request);
      if (row) added.push(row);
    }
    const replaced = (row: StoredSession) =>
      row.owner === null && (row.request.clientSessionId ?? "").startsWith(prefix);
    return { sessions: [...added, ...current.sessions.filter(row => !replaced(row))] };
  });
}

export function saveGuestRoutine(plan: WorkoutPlanRequest) {
  return write(async (db, data) => {
    const current = data.routine?.id;
    const routine = { id: current && current !== data.backup?.routine?.id ? current : randomUUID(), plan };
    await db.put("routine", routine);
    return { routine };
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
  return write(async (db, current) => {
    if (current.backup && current.backup.owner !== owner) return;
    const routine = skipRoutine ? undefined : includeRoutine ? current.routine ?? current.backup?.routine : current.backup?.routine;
    if (!routine && !current.backup && !current.sessions.some(row => row.owner === null || row.owner === owner)) return;
    const backup = { owner, routine, replacePlanId: replacePlanId ?? current.backup?.replacePlanId };
    await db.assignSessions(owner);
    await db.put("backup", backup);
    return { backup, sessions: current.sessions.map(row => row.owner === null ? { ...row, owner } : row) };
  });
}

export function declineGuestBackup(owner: string) {
  return write(async (db, current) => {
    const declined = [...new Set([...current.declined, owner])];
    await db.put("declined", declined);
    return { declined };
  });
}

export const guestBackupSnapshot = () => ({ backup: state.backup, sessions: state.sessions });

export function completeGuestBackup(owner: string, sessionIds: string[], routineId?: string) {
  return write(async (db, current) => {
    if (current.backup?.owner !== owner) return;
    const backedUp = [...new Set([...current.backedUp, owner])];
    const routine = current.routine?.id === routineId ? null : current.routine;
    const acknowledged = new Set(sessionIds);
    const pending = current.sessions.filter(row => row.owner !== owner || !acknowledged.has(row.request.clientSessionId ?? ""));
    const pendingRoutine = current.backup.routine?.id === routineId ? undefined : current.backup.routine;
    const backup = pendingRoutine || pending.some(row => row.owner === owner)
      ? { ...current.backup, routine: pendingRoutine } : null;
    await db.deleteSessions(owner, sessionIds);
    await db.put("backup", backup);
    await db.put("routine", routine);
    await db.put("backedUp", backedUp);
    return { backup, routine, backedUp, sessions: pending };
  });
}

export function discardGuestBackup(owner: string) {
  return write(async (db, current) => {
    if (current.backup?.owner !== owner) return;
    await db.deleteSessions(owner);
    await db.put("backup", null);
    return { backup: null, sessions: current.sessions.filter(row => row.owner !== owner) };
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
