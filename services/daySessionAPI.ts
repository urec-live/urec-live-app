import { assistantContextChanged } from "./assistantContextEvents";
import api from "./authAPI";

// The backend's copy of each day's workout (see services/daySessions.ts, which uses these)
export type DaySessionStatus = "LIVE" | "COMPLETE" | "EDITING";

// What the app sends: the whole workout, every time it changes
export interface DaySessionPayload {
  workoutDate: string; // "2026-12-16"
  dayOfWeek: number; // 1 = Monday … 7 = Sunday
  status: DaySessionStatus;
  startedAt: number; // epoch milliseconds, like the rest of the workout API
  resumedAt?: number | null; // the last Resume after Finish; the backend counts the 12 hours from it
  finishedAt: number | null;
  timerElapsedMs: number;
  timerRunningSince: number | null;
  draft: string; // the exercises, sets and rest timers as JSON; the server stores it as is
  updatedAt: number;
}

// What the backend sends back. `live` is the "session live" state: LIVE and inside the 12 hours
// (from Start, or from the last Resume). A backend from before Resume leaves `resumedAt` out.
// `editing` is for editing a finished workout later; it's always false for now.
export interface DaySessionRecord extends DaySessionPayload {
  clientId: string;
  live: boolean;
  editing: boolean;
  finishBy: number;
}

export const daySessionAPI = {
  list: async (from: string, to: string): Promise<DaySessionRecord[]> => {
    const response = await api.get("/day-sessions/me", { params: { from, to } });
    return response.data;
  },

  // Start and every later change; the backend refuses (409) a second live workout or a second workout on a day
  save: async (clientId: string, payload: DaySessionPayload): Promise<DaySessionRecord> => {
    const response = await api.put(`/day-sessions/me/${encodeURIComponent(clientId)}`, payload);
    return response.data;
  },

  // Reset: deletes the workout and its sets in History
  reset: async (clientId: string): Promise<void> => {
    await api.delete(`/day-sessions/me/${encodeURIComponent(clientId)}`);
    assistantContextChanged();
  },

  // The session count: workouts started minus workouts reset. Nothing shows it yet.
  count: async (): Promise<number> => {
    const response = await api.get("/day-sessions/me/count");
    return response.data.sessionCount;
  },
};
