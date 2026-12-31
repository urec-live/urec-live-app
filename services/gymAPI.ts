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
// Onboarding's UREC option connects this gym without showing a gym list, since UREC is the only gym for now.
// Matches the gym named "UREC" (any letter case), or the only gym if a server names it differently.
export const findUrecGym = (gyms: Gym[]): Gym | undefined =>
  gyms.find(gym => gym.name.trim().toLowerCase() === "urec") ?? (gyms.length === 1 ? gyms[0] : undefined);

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
