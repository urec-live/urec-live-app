import { assistantContextChanged } from "./assistantContextEvents";
import api from "./authAPI";
export interface Gym {
  id: number;
  name: string;
  /** Optional palette supplied by a gym; absent palettes use RackHaven Original. */
  brandColor?: string | null;
  brandSecondaryColor?: string | null;
  brandSurfaceColor?: string | null;
}
export const gymAPI = {
  list: async (): Promise<Gym[]> => (await api.get("/gyms")).data,
  current: async (): Promise<Gym | null> =>
    (await api.get("/users/me/gym")).data || null,
  connect: async (gymId: number): Promise<Gym> => {
    const response = await api.put("/users/me/gym", { gymId });
    assistantContextChanged();
    return response.data;
  },
  disconnect: async (): Promise<void> => {
    await api.delete("/users/me/gym");
    assistantContextChanged();
  },
};
