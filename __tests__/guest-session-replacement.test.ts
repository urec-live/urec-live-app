import type { GuestWorkoutSnapshot, GuestWorkoutWriter } from "@/services/guestWorkoutStorage.types";
import type { CreateSessionRequest } from "@/services/sessionAPI";

let mockSnapshot: GuestWorkoutSnapshot;
jest.mock("@/services/guestWorkoutStorage", () => ({
  guestWorkoutStorage: {
    read: async () => mockSnapshot,
    write: async (operation: (writer: GuestWorkoutWriter) => Promise<unknown>) => {
      const next = { values: new Map(mockSnapshot.values), sessions: [...mockSnapshot.sessions] };
      const result = await operation({
        read: async () => next,
        put: async (key, value) => { next.values.set(key, value); },
        deleteUnownedSessions: async prefix => {
          next.sessions = next.sessions.filter(row => row.owner !== null || !row.request.clientSessionId?.startsWith(prefix));
        },
        addSession: async request => {
          if (next.sessions.some(row => row.request.clientSessionId === request.clientSessionId)) return;
          const row = { id: Math.max(0, ...next.sessions.map(row => row.id)) + 1, owner: null, request };
          next.sessions.unshift(row);
          return row;
        },
        assignSessions: jest.fn(),
        deleteSessions: jest.fn(),
      });
      mockSnapshot = next;
      return result;
    },
  },
}));

const request = (id: string) => ({ clientSessionId: id, exerciseId: 1, muscleGroup: "Chest", sets: [] } as unknown as CreateSessionRequest);

beforeEach(() => {
  jest.resetModules();
  mockSnapshot = {
    values: new Map(),
    sessions: [
      { id: 1, owner: null, request: request("day:old") },
      { id: 2, owner: "sam", request: request("day:backed-up") },
      { id: 3, owner: null, request: request("other:kept") },
    ],
  };
});

it("resets only this workout's unassigned guest sets", async () => {
  const { deleteGuestSessions, guestBackupSnapshot } = require("@/services/guestWorkouts");
  await deleteGuestSessions("day:");
  expect(mockSnapshot.sessions.map(row => row.request.clientSessionId)).toEqual(["day:backed-up", "other:kept"]);
  expect(guestBackupSnapshot().sessions).toEqual(mockSnapshot.sessions);
});

it("replaces resumed workout sets without duplicates or deleting account-owned sets", async () => {
  const { replaceGuestWorkout, guestBackupSnapshot } = require("@/services/guestWorkouts");
  await replaceGuestWorkout("day:", [request("day:new"), request("day:new")]);
  expect(mockSnapshot.sessions.map(row => row.request.clientSessionId).sort()).toEqual(["day:backed-up", "day:new", "other:kept"]);
  expect(guestBackupSnapshot().sessions.map((row: { request: CreateSessionRequest }) => row.request.clientSessionId).sort())
    .toEqual(["day:backed-up", "day:new", "other:kept"]);
});

it("keeps saved and published sets intact if replacement fails midway", async () => {
  const { replaceGuestWorkout, guestBackupSnapshot, deleteGuestSessions } = require("@/services/guestWorkouts");
  await deleteGuestSessions("missing:");
  const before = [...mockSnapshot.sessions];
  await expect(replaceGuestWorkout("day:", [request("day:new"), request("wrong:invalid")])).rejects.toThrow("Missing local session identifier");
  expect(mockSnapshot.sessions).toEqual(before);
  expect(guestBackupSnapshot().sessions).toEqual(before);
});
