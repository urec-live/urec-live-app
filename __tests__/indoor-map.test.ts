import {
  centreShowing,
  FITNESS_ZONES,
  INDOOR_FLOORS,
  INDOOR_GEOJSON,
  toLngLat,
  Zone,
  squareAround,
  zoomToFit,
} from "@/constants/indoorVenue";
import type { FloorPlanResponse, MachineDto } from "@/services/machineAPI";
import { placeEquipment } from "@/utils/indoorPlacement";

const props = INDOOR_GEOJSON.features.map((f) => f.properties!);
const ring = (id: string) =>
  (
    INDOOR_GEOJSON.features.find((f) => f.properties!.id === id)!
      .geometry as GeoJSON.Polygon
  ).coordinates[0];
const rooms = INDOOR_GEOJSON.features
  .filter((f) => f.properties!.type === "room")
  .map((f) => ({
    id: f.properties!.id as string,
    cls: f.properties!.class as string,
    floor: f.properties!.floor_id as string,
    ring: (f.geometry as GeoJSON.Polygon).coordinates[0],
  }));
// Ray casting; fine for the simple rings in the venue.
const inside = ([x, y]: number[], r: number[][]) =>
  r.reduce(
    (inn, [xi, yi], i) => {
      const [xj, yj] = r[(i + r.length - 1) % r.length];
      return yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
        ? !inn
        : inn;
    },
    false,
  );
const centre = (q: number[][]) =>
  [0, 1].map((k) => q.reduce((sum, p) => sum + p[k], 0) / q.length);
// A zone's corners as a lng/lat ring (NW, NE, SE, SW).
const zoneRing = (z: Zone) =>
  [
    [z.x, z.y],
    [z.x + z.width, z.y],
    [z.x + z.width, z.y + z.height],
    [z.x, z.y + z.height],
  ].map((p) => toLngLat(p as [number, number]));
const machine = (id: number, group?: string): MachineDto => ({
  id,
  code: `M${id}`,
  name: `Machine ${String(id).padStart(3, "0")}`,
  status: "Available",
  exercise: "",
  muscleGroups: group ? [group] : undefined,
});
const machines = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    machine(i + 1, ["Legs", "Chest", undefined, "Back"][i % 4]),
  );
// Pairs of placed machines on the same floor.
const sameFloorPairs = <T extends { floorId: string }>(xs: T[]) =>
  xs.flatMap((a, i) => xs.slice(i + 1).filter((b) => b.floorId === a.floorId).map((b) => [a, b]));

describe("venue data (Mapbox indoor schema)", () => {
  const floors = INDOOR_FLOORS.map((f) => f.id);

  it("has Levels 1 to 5, unique ids and one default floor", () => {
    expect(INDOOR_FLOORS.map((f) => f.name)).toEqual(["Level 1", "Level 2", "Level 3", "Level 4", "Level 5"]);
    const ids = props.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const floorProps = props.filter((p) => p.type === "floor");
    expect(floorProps.map((p) => p.id)).toEqual(floors);
    expect(floorProps.filter((p) => p.is_default).map((p) => p.id)).toEqual(["l1"]);
    expect(floorProps.map((p) => p.z_index)).toEqual([...floorProps.map((p) => p.z_index)].sort());
  });

  it("puts rooms on every floor, each inside its floor's outline", () => {
    rooms.forEach((r) => expect(floors).toContain(r.floor));
    floors.forEach((f) => expect(rooms.some((r) => r.floor === f)).toBe(true));
    rooms.forEach((r) => expect(inside(centre(r.ring.slice(0, -1)), ring(r.floor))).toBe(true));
  });

  it("leaves the roof off Level 5 and fits each floor's camera to its own outline", () => {
    const [l1, l2, l3, , l5] = INDOOR_FLOORS;
    expect(l5.bounds.sw[0]).toBeGreaterThan(l3.bounds.sw[0] + 0.0005); // starts east of the courts
    expect(l2.bounds.ne[0]).toBeGreaterThan(l1.bounds.ne[0]); // the east wing is upstairs only
    expect(l3.bounds.ne[0]).toBeGreaterThan(l2.bounds.ne[0]); // Level 2 has no canopy bump
  });

  it("gives each floor a square view around it, its side the floor's longer side", () => {
    const [x0, y0] = toLngLat([0, 0]);
    const [x1, y1] = toLngLat([1, 1]);
    const metres = (deg: number, perMetre: number) => Math.abs(deg / perMetre);
    INDOOR_FLOORS.forEach(({ bounds: b, view: { side, centre } }) => {
      const v = squareAround(centre, side);
      const [w, h] = [metres(b.ne[0] - b.sw[0], x1 - x0), metres(b.ne[1] - b.sw[1], y1 - y0)];
      expect(side).toBeCloseTo(Math.max(w, h), 6);
      expect(metres(v.ne[0] - v.sw[0], x1 - x0)).toBeCloseTo(side, 6);
      expect(metres(v.ne[1] - v.sw[1], y1 - y0)).toBeCloseTo(side, 6);
      for (const k of [0, 1]) {
        expect(v.sw[k] + v.ne[k]).toBeCloseTo(b.sw[k] + b.ne[k], 9); // same centre
        expect(v.sw[k]).toBeLessThanOrEqual(b.sw[k]);
        expect(v.ne[k]).toBeGreaterThanOrEqual(b.ne[k]);
      }
    });
  });

  it("works out the zoom at which a length spans the screen", () => {
    expect(zoomToFit(134, 416)).toBeCloseTo(17.6, 1); // the whole building across a Pixel 8 Pro
    expect(zoomToFit(134, 832) - zoomToFit(134, 416)).toBeCloseTo(1); // twice the points, one zoom in
    expect(zoomToFit(67, 416) - zoomToFit(134, 416)).toBeCloseTo(1);
  });

  it("keeps the fitness zones on open Fitness floor on Levels 1, 2, 4 and 5", () => {
    expect([...new Set(FITNESS_ZONES.map((z) => z.floorId))]).toEqual(["l1", "l2", "l4", "l5"]);
    FITNESS_ZONES.forEach((z) => {
      const box = zoneRing(z);
      const fitness = rooms.filter((r) => r.floor === z.floorId && r.cls === "strength");
      expect(fitness.some((r) => box.every((p) => inside(p, r.ring)))).toBe(true);
      box.forEach((p) => expect(inside(p, ring(z.floorId))).toBe(true));
      // Nothing else on that floor (stairs, the partition, voids, the studio...) reaches into it.
      rooms
        .filter((r) => r.floor === z.floorId && r.cls !== "strength")
        .forEach((r) => {
          r.ring.forEach((p) => expect(inside(p, box)).toBe(false));
          box.forEach((p) => expect(inside(p, r.ring)).toBe(false));
        });
    });
  });
});

describe("placeEquipment", () => {
  const inZone = ({ at: [x, y], floorId }: { at: number[]; floorId: string }) =>
    FITNESS_ZONES.some(
      (z) =>
        z.floorId === floorId && x > z.x && x < z.x + z.width && y > z.y && y < z.y + z.height,
    );
  it.each([0, 1, 95, 160])("fits %i machines in the zones of their floor, spaced apart", (n) => {
    const placed = placeEquipment(machines(n));
    expect(placed).toHaveLength(n);
    placed.forEach((p) => expect(inZone(p)).toBe(true));
    const min = Math.min(
      ...sameFloorPairs(placed).map(([a, b]) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])),
    );
    if (n > 1) expect(min).toBeGreaterThan(1.5); // metres
  });
  it("spreads the machines over the Fitness floors of Levels 1, 2, 4 and 5", () => {
    const placed = placeEquipment(machines(95));
    const count = (f: string) => placed.filter((p) => p.floorId === f).length;
    ["l1", "l2", "l4", "l5"].forEach((f) => expect(count(f)).toBeGreaterThan(3));
    expect(count("l3")).toBe(0);
  });
  it("groups by muscle group (ungrouped last), then name, deterministically", () => {
    const input = machines(12);
    const order = placeEquipment(input).map((p) => p.machine.muscleGroups?.[0]);
    expect(order).toEqual([
      ...Array(3).fill("Back"),
      ...Array(3).fill("Chest"),
      ...Array(3).fill("Legs"),
      ...Array(3).fill(undefined),
    ]);
    expect(placeEquipment([...input].reverse())).toEqual(placeEquipment(input));
  });

  describe("spots staff saved in the admin editor", () => {
    const plan = (id: number, floorNumber: number, illustrative = false): FloorPlanResponse => ({
      id, floorNumber, illustrative, name: `Floor ${id}`, imageUrl: null, width: 2680, height: 900, equipment: [],
    });
    const plans = [plan(7, 4), plan(8, 6), plan(9, 1, true)];
    const saved = (floorPlanId: number | null, floorX: number | null = 2000, floorY: number | null = 400) => ({
      ...machine(99, "Legs"), floorPlanId, floorX, floorY,
    });

    it("puts a machine at its saved spot (20 px per metre) on its floor, the rest on the grid", () => {
      const placed = placeEquipment([...machines(10), saved(7)], plans);
      expect(placed).toHaveLength(11);
      expect(placed.find((p) => p.machine.id === 99)).toMatchObject({ floorId: "l4", at: [100, 20] });
      placed.filter((p) => p.machine.id !== 99).forEach((p) => expect(inZone(p)).toBe(true));
    });

    it.each([
      ["an illustrative floor", saved(9)],
      ["a floor the building map doesn't have", saved(8)],
      ["an unknown floor", saved(123)],
      ["no floor", saved(null)],
      ["no x/y", saved(7, null, null)],
    ])("falls back to the grid for %s", (_, m) => {
      const [placed] = placeEquipment([m], plans);
      expect(inZone(placed)).toBe(true);
    });
  });
});

describe("centreShowing", () => {
  const map = { height: 860, zoom: 20.9, heading: 0 };
  /** Where the camera puts a point on its middle line: a pinhole 1.5 heights from the screen's middle. */
  const screenY = (at: number[], centre: number[], pitch: number, turn: number) => {
    const [tilt, bearing] = [pitch, turn].map((degrees) => (degrees * Math.PI) / 180);
    const [east, south] = [at[0] - centre[0], at[1] - centre[1]];
    expect(east * Math.cos(bearing) + south * Math.sin(bearing)).toBeCloseTo(0, 6); // on the middle line
    const down = (south * Math.cos(bearing) - east * Math.sin(bearing)) * 2 ** (map.zoom - zoomToFit(1, 1));
    const camera = 1.5 * map.height;
    return map.height / 2 + (down * Math.cos(tilt) * camera) / (camera - down * Math.sin(tilt));
  };
  it.each([
    [0, 0],
    [0, 270],
    [50, 270],
    [50, 215],
    [31, 80],
  ])("puts a point at the asked height with a tilt of %i, turned %i", (pitch, heading) => {
    for (const y of [150, 430, 520, 700]) {
      const centre = centreShowing([60, 10], y, { ...map, pitch, heading });
      expect(screenY([60, 10], centre, pitch, heading)).toBeCloseTo(y, 6);
    }
  });
  it("matches a tilted map measured on a phone: 3.7 m behind the middle shows 77 points under it", () => {
    const [x, y] = centreShowing([60, 10], 430 + 77, { ...map, zoom: 20.873, pitch: 50, heading: 270 });
    expect(60 - x).toBeCloseTo(3.7, 1);
    expect(y).toBeCloseTo(10, 6);
  });
});
