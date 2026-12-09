import { FITNESS_ZONES, FLOOR_PX_PER_M, INDOOR_FLOORS, Zone } from "@/constants/indoorVenue";
import type { FloorPlanResponse, MachineDto } from "@/services/machineAPI";

const cells = (zones: Zone[], step: number) =>
  zones.flatMap((z) => {
    const cols = Math.floor(z.width / step),
      rows = Math.floor(z.height / step);
    return Array.from({ length: cols * rows }, (_, i) => ({
      floorId: z.floorId,
      at: [
        z.x + ((i % cols) + 0.5) * (z.width / cols),
        z.y + (Math.floor(i / cols) + 0.5) * (z.height / rows),
      ] as [number, number],
    }));
  });

/** Machines staff placed on one of the building's floors (not an illustrative one) go at their spot. */
function savedSpot(machine: MachineDto, floorPlans: FloorPlanResponse[]) {
  const plan = floorPlans.find((f) => f.id === machine.floorPlanId && !f.illustrative);
  const floor = INDOOR_FLOORS.find((f) => f.level === plan?.floorNumber);
  if (!floor || machine.floorX == null || machine.floorY == null) return null;
  return {
    machine,
    floorId: floor.id,
    at: [machine.floorX / FLOOR_PX_PER_M, machine.floorY / FLOOR_PX_PER_M] as [number, number],
  };
}

// shortcut: machines staff haven't placed yet are laid out in rows across the Fitness zones of
// Levels 1, 2, 4 and 5 (grouped by first muscle group, then name; each floor gets a share by area),
// so they can land on top of placed ones; drop the grid once every machine has a saved spot.
export function placeEquipment(
  machines: MachineDto[],
  floorPlans: FloorPlanResponse[] = [],
  zones = FITNESS_ZONES,
) {
  const saved = machines.flatMap((m) => savedSpot(m, floorPlans) ?? []);
  const placedIds = new Set(saved.map((p) => p.machine.id));
  const group = (m: MachineDto) => m.muscleGroups?.[0];
  const sorted = machines
    .filter((m) => !placedIds.has(m.id))
    .sort(
      (a, b) =>
        Number(!group(a)) - Number(!group(b)) || // ungrouped machines last
        (group(a) ?? "").localeCompare(group(b) ?? "") ||
        a.name.localeCompare(b.name) ||
        a.id - b.id,
    );
  const area = zones.reduce((sum, z) => sum + z.width * z.height, 0);
  let step = Math.sqrt(area / Math.max(sorted.length, 1));
  let grid = cells(zones, step);
  while (grid.length < sorted.length) grid = cells(zones, (step *= 0.95));
  // Spread the spare cells over every zone, so the last floor isn't the one left half empty.
  return [
    ...saved,
    ...sorted.map((machine, i) => ({
      machine,
      ...grid[Math.floor((i * grid.length) / sorted.length)],
    })),
  ];
}

export type Placed = ReturnType<typeof placeEquipment>[number];

/** A square ring of `size` metres centred on a placed point, drawn as a machine's box in 3D. */
export const footprint = (
  [x, y]: [number, number],
  size = 1,
): [number, number][] => {
  const h = size / 2;
  return [
    [x - h, y - h],
    [x + h, y - h],
    [x + h, y + h],
    [x - h, y + h],
  ];
};
