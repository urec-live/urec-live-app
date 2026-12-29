import type { CreateSessionRequest } from "./sessionAPI";

export type StoredSession = { id: number; owner: string | null; request: CreateSessionRequest };
export type GuestWorkoutSnapshot = { values: Map<string, unknown>; sessions: StoredSession[] };

export type GuestWorkoutWriter = {
  read(): Promise<GuestWorkoutSnapshot>;
  put(key: string, value: unknown): Promise<void>;
  addSession(request: CreateSessionRequest): Promise<StoredSession | undefined>;
  deleteUnownedSessions(prefix: string): Promise<void>;
  assignSessions(owner: string): Promise<void>;
  deleteSessions(owner: string, sessionIds?: string[]): Promise<void>;
};

export type GuestWorkoutStorage = {
  read(): Promise<GuestWorkoutSnapshot>;
  write<T>(operation: (writer: GuestWorkoutWriter) => Promise<T>): Promise<T>;
};
