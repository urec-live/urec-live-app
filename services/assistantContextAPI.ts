import api from "./authAPI";
import type { WorkoutPlanResponse } from "./planAPI";

type Section<T> = { state: "ready" | "missing" | "unavailable" | "not_requested"; data: T | null };
export interface AssistantHistory {
  from: string; to: string; exerciseId: number | null; page: number;
  totalElements: number; hasMore: boolean; trainingDays: number; durationSeconds: number;
  sessions: { id: number; clientSessionId: string | null; exerciseId: number | null;
    exerciseName: string | null; startedAt: string; endedAt: string;
    loggingMode: string | null; totalSets: number; sets: unknown[] }[];
}
export interface AssistantContext {
  schemaVersion: number; checkedAt: string; username: string;
  plan: Section<WorkoutPlanResponse>; recentHistory: Section<AssistantHistory>;
  relevantHistory: Section<AssistantHistory>; baselineHistory: Section<AssistantHistory>;
  gym: Section<{ id: number; name: string }>;
  exerciseEvidence: Section<{ title: string; checkedAt: string; text: string }[]>;
  guidance: string;
}
export const assistantContextAPI = {
  context: async (query = ""): Promise<AssistantContext> =>
    (await api.get<AssistantContext>("/assistant/context", { params: { query: query.slice(-2000) } })).data,
  history: async (params: { from: string; to: string; exerciseId?: number; page?: number; size?: number }): Promise<AssistantHistory> =>
    (await api.get<AssistantHistory>("/assistant/history", { params })).data,
};
