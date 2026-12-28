import { assistantContextChanged } from "./assistantContextEvents";
import api from './authAPI';

export interface PlanSetTarget {
  reps?: number | null;
  weightLbs?: number | null;
}

export interface CoachingTargets {
  setTargets?: PlanSetTarget[] | null;
  plannedSets?: number | null;
  plannedReps?: number | null;
  restSeconds?: number | null;
  weightLbs?: number | null;
}

export interface DayPlanItemDto extends CoachingTargets {
  exerciseId?: number | null;
  exerciseName?: string | null;
  equipmentType?: string | null;
  muscleGroup: string;
  targetCount: number;
  sortOrder?: number;
}

export interface DayPlanDto {
  restSeconds?: number | null;
  dayOfWeek: number; // 1=Monday, 7=Sunday
  label?: string;
  items: DayPlanItemDto[];
}

export interface WorkoutPlanRequest {
  name: string;
  days: DayPlanDto[];
}

export interface DayPlanItemResponse extends CoachingTargets {
  exerciseId?: number | null;
  exerciseName?: string | null;
  equipmentType?: string | null;
  id: number;
  muscleGroup: string;
  targetCount: number;
  sortOrder: number;
}

export interface DayPlanResponse {
  restSeconds?: number | null;
  id: number;
  dayOfWeek: number;
  label: string | null;
  items: DayPlanItemResponse[];
}

export interface WorkoutPlanResponse {
  id: number;
  name: string;
  active: boolean;
  visibility: string;
  days: DayPlanResponse[];
  createdAt: string;
  updatedAt: string;
}

/** One change of the current split. Either id can be empty: no split before, or the current one deleted. */
export interface SplitSwitch {
  fromPlanId: number | null;
  toPlanId: number | null;
  /** When it happened, as an ISO time from the server */
  at: string;
}

/** The Workout Splits page: the most splits a member can keep, theirs oldest first, and recent switches */
export interface SplitList {
  limit: number;
  splits: WorkoutPlanResponse[];
  switches: SplitSwitch[];
}

export interface TodayGoalItem {
  exerciseId?: number | null;
  exerciseName?: string | null;
  equipmentType?: string | null;
  muscleGroup: string;
  targetCount: number;
  completedCount: number;
  completed: boolean;
}

export interface TodayPlanResponse {
  dayOfWeek: number;
  label: string | null;
  planName: string;
  planActive: boolean;
  items: TodayGoalItem[];
}

export const planAPI = {
  importGuestPlan: async (id: string, plan: WorkoutPlanRequest, ownerUsername: string, replacePlanId?: number) => {
    await api.put(`/plans/me/imports/${id}`, { plan, ownerUsername, replacePlanId });
    assistantContextChanged();
  },
  // A new split becomes the current one, unless makeCurrent is false (Finalize on the Workout Splits
  // page). Even then it does when the member has none. An 11th split is refused (isSplitLimit in planErrors.ts).
  createPlan: async (plan: WorkoutPlanRequest, { makeCurrent = true }: { makeCurrent?: boolean } = {}): Promise<WorkoutPlanResponse> => {
    const response = await api.post('/plans', plan, makeCurrent ? undefined : { params: { makeCurrent: false } });
    assistantContextChanged();
    return response.data;
  },

  // The member's splits, and the switches since `since` (the start of the week), so earlier days can
  // show the split they had
  getSplits: async (since: Date): Promise<SplitList> => {
    const response = await api.get('/plans/splits', { params: { since: since.getTime() } });
    return response.data;
  },

  // Makes one of the member's splits the current one. 404 when it's been deleted (on another phone).
  activatePlan: async (id: number): Promise<WorkoutPlanResponse> => {
    const response = await api.post(`/plans/${id}/activate`);
    assistantContextChanged();
    return response.data;
  },

  getMyPlan: async (): Promise<WorkoutPlanResponse | null> => {
    const response = await api.get('/plans/me');
    if (response.status === 204) return null;
    return response.data;
  },

  updatePlan: async (id: number, plan: WorkoutPlanRequest): Promise<WorkoutPlanResponse> => {
    const response = await api.put(`/plans/${id}`, plan);
    assistantContextChanged();
    return response.data;
  },

  deletePlan: async (id: number): Promise<void> => {
    await api.delete(`/plans/${id}`);
    assistantContextChanged();
  },

  getTodayPlan: async (): Promise<TodayPlanResponse | null> => {
    const response = await api.get('/plans/me/today');
    if (response.status === 204) return null;
    return response.data;
  },

  updateVisibility: async (id: number, visibility: 'PUBLIC' | 'PRIVATE'): Promise<WorkoutPlanResponse> => {
    const response = await api.patch(`/plans/${id}/visibility`, { visibility });
    assistantContextChanged();
    return response.data;
  },

  getPublicPlans: async (username: string): Promise<WorkoutPlanResponse[]> => {
    const response = await api.get(`/plans/public?username=${encodeURIComponent(username)}`);
    return response.data;
  },

  copyPlan: async (id: number): Promise<WorkoutPlanResponse> => {
    const response = await api.post(`/plans/${id}/copy`);
    assistantContextChanged();
    return response.data;
  },
};
