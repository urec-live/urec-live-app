import type { GuestWorkoutStorage, GuestWorkoutWriter, StoredSession } from "./guestWorkoutStorage.types";

let database: Promise<IDBDatabase> | undefined;

function request<T>(result: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    result.onsuccess = () => resolve(result.result);
    result.onerror = () => reject(result.error);
  });
}

function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open("urec-guest-workouts", 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore("values", { keyPath: "key" });
      const sessions = opening.result.createObjectStore("sessions", { keyPath: "id", autoIncrement: true });
      sessions.createIndex("clientId", "request.clientSessionId", { unique: true });
    };
    opening.onsuccess = () => {
      const db = opening.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    opening.onerror = () => reject(opening.error);
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

async function read(transaction: IDBTransaction) {
  const [values, sessions]: [{ key: string; value: unknown }[], StoredSession[]] = await Promise.all([
    request(transaction.objectStore("values").getAll()),
    request(transaction.objectStore("sessions").getAll()),
  ]);
  return { values: new Map(values.map(({ key, value }) => [key, value])), sessions: sessions.reverse() };
}

export const guestWorkoutStorage: GuestWorkoutStorage = {
  async read() {
    const db = await open();
    return read(db.transaction(["values", "sessions"], "readonly"));
  },
  async write<T>(operation: (writer: GuestWorkoutWriter) => Promise<T>) {
    const db = await open();
    const transaction = db.transaction(["values", "sessions"], "readwrite");
    const values = transaction.objectStore("values");
    const sessions = transaction.objectStore("sessions");
    const clientIds = sessions.index("clientId");
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("Guest workout storage transaction aborted"));
    });
    const pending = operation({
      read: () => read(transaction),
      async put(key, value) {
        await request(values.put({ key, value }));
      },
      async addSession(session) {
        if (!session.clientSessionId) throw new Error("Missing local session identifier");
        if (await request(clientIds.getKey(session.clientSessionId)) !== undefined) return;
        const id = await request(sessions.add({ owner: null, request: session }));
        return { id: Number(id), owner: null, request: session };
      },
      async deleteUnownedSessions(prefix) {
        const rows: StoredSession[] = await request(sessions.getAll());
        for (const row of rows) {
          if (row.owner === null && (row.request.clientSessionId ?? "").startsWith(prefix)) {
            await request(sessions.delete(row.id));
          }
        }
      },
      async assignSessions(owner) {
        const rows: StoredSession[] = await request(sessions.getAll());
        for (const row of rows) {
          if (row.owner === null) await request(sessions.put({ ...row, owner }));
        }
      },
      async deleteSessions(owner, sessionIds) {
        const rows: (StoredSession | undefined)[] = sessionIds
          ? await Promise.all(sessionIds.map(id => request(clientIds.get(id))))
          : await request(sessions.getAll());
        for (const row of rows) {
          if (row?.owner === owner) await request(sessions.delete(row.id));
        }
      },
    }).catch(error => {
      try { transaction.abort(); } catch { /* The failing request may have already aborted the transaction. */ }
      throw error;
    });
    const [result] = await Promise.all([pending, committed]);
    return result;
  },
};
