import api from "./authAPI";
import type { ExerciseDemo } from "./exerciseAPI";

export interface MachineDto {
  id: number;
  code: string;
  name: string;
  status: string;
  exercise: string;
  /** Every exercise the machine supports and their muscle groups (sorted). Older backends leave them out. */
  exerciseNames?: string[];
  muscleGroups?: string[];
  heldByMe?: boolean;
  floorX?: number | null;
  floorY?: number | null;
  floorLabel?: string | null;
  floorPlanId?: number | null;
  /** Only on a copy the admin placed in the local map layout: the machine it copies, and its number. */
  typeId?: number;
  copy?: number;
  /** Staff's picture of the machine, a path on the backend. Missing until they upload one. */
  imageUrl?: string | null;
}

export type AreaKind =
  | "strength"
  | "cardio"
  | "pool"
  | "court"
  | "track"
  | "studio"
  | "turf"
  | "room"
  | "amenity"
  | "stairs"
  | "elevator"
  | "entrance"
  | "void";
export interface MapPoint {
  x: number;
  y: number;
}
export interface FloorArea {
  id: string;
  name: string;
  kind: AreaKind;
  shape: "rect" | "polygon";
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  points?: MapPoint[];
}
export interface FloorLayout {
  version: 1;
  areas: FloorArea[];
}
export interface FloorPlanResponse {
  layout?: FloorLayout | null;
  illustrative?: boolean;
  id: number;
  name: string;
  imageUrl: string | null;
  width: number;
  height: number;
  floorNumber: number;
  equipment: MachineDto[];
}

export interface Machine {
  id: number;
  name: string;
  status: string;
  exercise: string;
}

export interface Exercise {
  id: number;
  name: string;
  muscleGroup: string;
  gifUrl: string;
  /** Missing from servers older than the 3D demos */
  demo?: ExerciseDemo | null;
}

export const machineAPI = {
  // Get all machines
  listAll: async (): Promise<MachineDto[]> => {
    const response = await api.get("/machines");
    return response.data;
  },

  getAllMachines: async (): Promise<Machine[]> => {
    const response = await api.get("/machines");
    return response.data;
  },

  // Get machines by exercise
  byExercise: async (exercise: string): Promise<MachineDto[]> => {
    const response = await api.get(`/machines/exercise/${exercise}`);
    return response.data;
  },

  getByExercise: async (exercise: string): Promise<MachineDto[]> => {
    const response = await api.get(`/machines/exercise/${encodeURIComponent(exercise)}`);
    return response.data;
  },

  getMachinesByExercise: async (exercise: string): Promise<Machine[]> => {
    const response = await api.get(`/machines/exercise/${exercise}`);
    return response.data;
  },

  // Get a specific machine by ID
  getMachineById: async (id: number): Promise<MachineDto> => {
    const response = await api.get(`/machines/${id}`);
    return response.data;
  },

  // Get a machine by its QR code
  getMachineByCode: async (code: string): Promise<MachineDto> => {
    const response = await api.get(
      `/machines/code/${encodeURIComponent(code)}`,
    );
    return response.data;
  },

  // Get current user's engagement (machine they're using)
  getMyEngagement: async (): Promise<MachineDto | null> => {
    try {
      const response = await api.get("/machines/my-engagement");
      return response.data;
    } catch (error) {
      // If endpoint doesn't exist, return null
      return null;
    }
  },

  // Check in to a machine
  checkIn: async (code: string): Promise<MachineDto> => {
    const response = await api.put(`/machines/code/${code}/status`, {
      status: "In Use",
    });
    return response.data;
  },

  // Check out from a machine
  checkOut: async (code: string): Promise<MachineDto> => {
    const response = await api.put(`/machines/code/${code}/status`, {
      status: "Available",
    });
    return response.data;
  },

  // Update machine status
  updateMachineStatus: async (
    id: number,
    status: string,
  ): Promise<MachineDto> => {
    const response = await api.put(`/machines/${id}/status`, { status });
    return response.data;
  },

  // Update status (alternative method name)
  updateStatus: async (id: number, status: string): Promise<MachineDto> => {
    const response = await api.put(`/machines/${id}/status`, { status });
    return response.data;
  },

  // Get all muscle groups
  getMuscleGroups: async (): Promise<string[]> => {
    const response = await api.get("/machines/muscle-groups");
    return response.data;
  },

  // Get exercises by muscle group
  getExercisesByMuscleGroup: async (
    muscleGroup: string,
  ): Promise<Exercise[]> => {
    const response = await api.get(`/machines/exercises/muscle/${muscleGroup}`);
    return response.data;
  },

  // Get exercises for a specific equipment by ID
  getExercisesByEquipmentId: async (id: number): Promise<Exercise[]> => {
    const response = await api.get(`/machines/${id}/exercises`);
    return response.data;
  },

  // Get exercises for a specific equipment by code
  getExercisesByEquipmentCode: async (code: string): Promise<Exercise[]> => {
    const response = await api.get(`/machines/code/${code}/exercises`);
    return response.data;
  },

  // Get floor plan with all equipment positions and statuses (single floor, backward compat)
  getFloorPlan: async (): Promise<FloorPlanResponse> => {
    const response = await api.get("/machines/floor-plan");
    return response.data;
  },

  // Get all floor plans with equipment grouped by floor
  getFloorPlans: async (): Promise<FloorPlanResponse[]> => {
    const response = await api.get("/machines/floor-plans");
    return response.data;
  },
};
