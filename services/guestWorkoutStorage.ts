import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import type { GuestWorkoutSnapshot, GuestWorkoutStorage, GuestWorkoutWriter, StoredSession } from "./guestWorkoutStorage.types";

let database: Promise<SQLiteDatabase> | undefined;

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

async function read(db: Pick<SQLiteDatabase, "getAllAsync">): Promise<GuestWorkoutSnapshot> {
  const values = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM guest_values");
  const rows = await db.getAllAsync<{ id: number; owner: string | null; payload: string }>(
    "SELECT id, owner, payload FROM guest_sessions ORDER BY id DESC",
  );
  return {
    values: new Map(values.map(row => [row.key, JSON.parse(row.value)])),
    sessions: rows.map(row => ({ id: row.id, owner: row.owner, request: JSON.parse(row.payload) })),
  };
}

export const guestWorkoutStorage: GuestWorkoutStorage = {
  async read() {
    return read(await open());
  },
  async write<T>(operation: (writer: GuestWorkoutWriter) => Promise<T>) {
    const db = await open();
    let result!: T;
    await db.withExclusiveTransactionAsync(async transaction => {
      result = await operation({
        read: () => read(transaction),
        async put(key, value) {
          await transaction.runAsync("INSERT OR REPLACE INTO guest_values (key, value) VALUES (?, ?)", key, JSON.stringify(value));
        },
        async addSession(request): Promise<StoredSession | undefined> {
          if (!request.clientSessionId) throw new Error("Missing local session identifier");
          const inserted = await transaction.runAsync(
            "INSERT OR IGNORE INTO guest_sessions (client_id, payload) VALUES (?, ?)",
            request.clientSessionId, JSON.stringify(request),
          );
          if (inserted.changes) return { id: inserted.lastInsertRowId, owner: null, request };
        },
        async deleteUnownedSessions(prefix) {
          await transaction.runAsync(
            "DELETE FROM guest_sessions WHERE owner IS NULL AND substr(client_id, 1, ?) = ?",
            prefix.length, prefix,
          );
        },
        async assignSessions(owner) {
          await transaction.runAsync("UPDATE guest_sessions SET owner = ? WHERE owner IS NULL", owner);
        },
        async deleteSessions(owner, sessionIds) {
          if (!sessionIds) {
            await transaction.runAsync("DELETE FROM guest_sessions WHERE owner = ?", owner);
            return;
          }
          for (const id of sessionIds) {
            await transaction.runAsync("DELETE FROM guest_sessions WHERE owner = ? AND client_id = ?", owner, id);
          }
        },
      });
    });
    return result;
  },
};
