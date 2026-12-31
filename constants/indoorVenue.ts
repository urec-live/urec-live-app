// Levels 1 to 5 of the UREC building in Mapbox's custom indoor schema (facility > structure >
// floor > room, https://docs.mapbox.com/help/dive-deeper/indoor-mapping/), so the same data can later
// feed `is-active-floor` or an uploaded tileset.
// shortcut: traced by hand from the wayfinding signs and evacuation plans, not surveyed; replace with
// CAD/IMDF floor data when the gym provides it.
type Pt = [number, number]; // metres east / south of the main block's north-west corner
type Room = { id: string; name: string; class: string; ring: Pt[] };
type Area = { x: number; y: number; width: number; height: number };

// Outlines from OpenStreetMap ways 1051865705 (main block), 1051865707 (stair and elevator strip) and
// 1051865706 (east wing), retrieved 2026-12-01. © OpenStreetMap contributors, ODbL.
// https://www.openstreetmap.org/way/1051865705
const ORIGIN = { lng: -80.7358842, lat: 35.3084858 };
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

// Equirectangular: exact enough over one building.
export const toLngLat = ([x, y]: Pt): Pt => [
  ORIGIN.lng + x / M_PER_DEG_LNG,
  ORIGIN.lat - y / M_PER_DEG_LAT,
];

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// Levels 3 and 4 cover all three OSM ways; Level 5 is the strip and the east wing (the main block is roof).
// Level 2's east wall runs straight, without the wing's eastern bump (Level 3's outdoor canopy).
const FULL: Pt[] = [[0, 13.9], [4.2, 13.8], [4, 7.1], [9.9, 6.9], [9.7, 1.8], [31.2, 1.2], [62, 0.5], [81.3, 0], [81.4, 1.3], [85.5, 3.6], [90.4, 3.4], [96.6, 4.4], [97.3, 0.2], [117.7, 3.3], [117, 7.5], [123.5, 8.4], [122.5, 14.4], [127.6, 15.2], [127.5, 15.9], [133.9, 16.9], [132.4, 27], [131, 35.8], [123.9, 34.7], [123.6, 36.8], [118.9, 36.1], [117.9, 42.3], [111.7, 41.3], [111.1, 44.9], [90.7, 41.8], [91.2, 38.1], [85.2, 37.2], [82.3, 37.2], [82.3, 40.1], [75.6, 40.3], [47.2, 41], [5.3, 42], [5.1, 32.8], [0.5, 32.9]];
const UPPER: Pt[] = [[81.4, 1.3], [85.5, 3.6], [90.4, 3.4], [96.6, 4.4], [97.3, 0.2], [117.7, 3.3], [117, 7.5], [123.5, 8.4], [122.5, 14.4], [127.6, 15.2], [127.5, 15.9], [133.9, 16.9], [132.4, 27], [131, 35.8], [123.9, 34.7], [123.6, 36.8], [118.9, 36.1], [117.9, 42.3], [111.7, 41.3], [111.1, 44.9], [90.7, 41.8], [91.2, 38.1], [85.2, 37.2], [82.3, 37.2]];
const L2_OUTLINE: Pt[] = [[0, 13.9], [4.2, 13.8], [4, 7.1], [9.9, 6.9], [9.7, 1.8], [31.2, 1.2], [62, 0.5], [81.3, 0], [81.4, 1.3], [85.5, 3.6], [90.4, 3.4], [96.6, 4.4], [97.3, 0.2], [117.7, 3.3], [117, 7.5], [123.5, 8.4], [117.9, 42.3], [111.7, 41.3], [111.1, 44.9], [90.7, 41.8], [91.2, 38.1], [85.2, 37.2], [82.3, 37.2], [82.3, 40.1], [75.6, 40.3], [47.2, 41], [5.3, 42], [5.1, 32.8], [0.5, 32.9]];

// Level 1 as traced from its sign (0.1 m per sign pixel, north up).
// shortcut: the sign photo was taken at an angle, so the trace is stretched per axis onto the OSM
// outline; re-trace once there is a straight-on photo or CAD.
const l1 = ([x, y]: Pt): Pt => [x * 1.09, y * 1.25];
const L1_OUTLINE: Pt[] = [
  [3.6, 1.2], [8.1, 1.2], [8.1, 0], [68.6, 0], [76.6, 3.3], [82.8, 4.4],
  [79.3, 33.1], [71.6, 30.5], [68.3, 31.3], [68.3, 32.8], [4.1, 32.8],
  [4.1, 31.5], [0, 31.5], [0, 10.8], [3.6, 10.8],
];

// `class` reuses the floor map's area kinds so both maps share one palette (areaColors).
const L1_ROOMS: Room[] = [
  { id: "l1-fitness-north", name: "Fitness", class: "strength", ring: [[46.6, 0], [68.6, 0], [76.6, 3.3], [74.2, 16.3], [46.6, 16.3]] },
  { id: "l1-fitness-south", name: "Fitness", class: "strength", ring: [[46.6, 16.3], [74.2, 16.3], [71.6, 30.5], [68.3, 31.3], [68.3, 32.8], [46.6, 32.8]] },
  { id: "l1-pool", name: "Pool", class: "pool", ring: [[4, 13.2], [32.8, 13.2], [32.8, 28.5], [31.6, 29.7], [10.6, 29.7], [7.6, 28.5], [7.6, 21], [4, 21]] },
  { id: "l1-lockers-north", name: "Lockers", class: "amenity", ring: [[36.1, 4.5], [46.6, 4.5], [46.6, 13.8], [44.8, 13.8], [44.8, 15.3], [41.1, 15.3], [41.1, 14.3], [36.1, 14.3]] },
  { id: "l1-restroom-north", name: "Restroom", class: "amenity", ring: rect(37.5, 11.5, 41.1, 14) },
  { id: "l1-lockers-south", name: "Lockers", class: "amenity", ring: [[36.1, 19], [41.1, 19], [41.1, 18], [44.8, 18], [44.8, 19.3], [46.4, 19.3], [46.4, 28.5], [36.1, 28.5]] },
  { id: "l1-restroom-south", name: "Restroom", class: "amenity", ring: rect(37.5, 19, 41.1, 21.8) },
  { id: "l1-wet-classroom", name: "Wet classroom", class: "studio", ring: rect(36.1, 28.5, 46.4, 32.4) },
  { id: "l1-stairs-centre", name: "Stairs", class: "stairs", ring: rect(50.6, 14.8, 59.3, 17.3) },
  { id: "l1-stairs-west", name: "Stairs", class: "stairs", ring: rect(8.1, 0.3, 15.8, 3.1) },
  { id: "l1-stairs-east", name: "Stairs", class: "stairs", ring: [[73.2, 21.9], [80.4, 24.2], [80, 27.4], [72.6, 24.9]] },
  { id: "l1-elevator", name: "Elevator", class: "elevator", ring: [[75.5, 9.2], [82, 10.7], [81.5, 15], [74.8, 13.3]] },
  { id: "l1-partition", name: "", class: "wall", ring: rect(67.6, 4.5, 69, 14.3) },
  { id: "l1-room-1", name: "", class: "room", ring: rect(3.6, 1.3, 8.1, 4.3) },
  { id: "l1-room-2", name: "", class: "room", ring: rect(9.3, 7.5, 15.1, 10.3) },
  { id: "l1-room-3", name: "", class: "room", ring: rect(15.8, 2.5, 23.6, 10.3) },
  { id: "l1-room-4", name: "", class: "room", ring: rect(23.6, 2.5, 31.3, 10.3) },
  { id: "l1-room-5", name: "", class: "room", ring: rect(31.3, 2.5, 34.3, 6) },
  { id: "l1-room-6", name: "", class: "room", ring: rect(36.3, 2.5, 46.6, 4.5) },
];
// Open floor inside the two Fitness rooms, clear of the central stairs and the partition.
const L1_ZONES: Area[] = [
  { x: 47.8, y: 1.2, width: 18.6, height: 12.6 },
  { x: 47.8, y: 18.5, width: 21.7, height: 11.5 },
];

// Level 2: traced from its evacuation plan (a sharp photo, fitted to the OSM outline within ~0.6 m), named
// from its sign. The pool below is open to this floor; Fitness is listed first so its core rooms draw on top.
const L2_ROOMS: Room[] = [
  { id: "l2-fitness", name: "Fitness", class: "strength", ring: [[42.2, 1.5], [80.8, 0.1], [81.7, 37.4], [43.3, 39.3]] },
  { id: "l2-void", name: "", class: "void", ring: [[0.8, 16.4], [42.3, 14.2], [43, 39.4], [5.6, 41.4], [5.3, 32.6], [1.3, 32.8]] },
  { id: "l2-cycling-studio", name: "Cycling Studio", class: "studio", ring: rect(4.7, 7.2, 24.7, 15.2) },
  { id: "l2-group-fitness-studio", name: "Group Fitness Studio", class: "studio", ring: rect(25.1, 4.4, 42.1, 14.2) },
  { id: "l2-stairs-1", name: "Stairs", class: "stairs", ring: rect(10, 2.4, 17.1, 6.2) },
  { id: "l2-restroom", name: "Restroom", class: "amenity", ring: rect(44, 6.3, 52.6, 13.6) },
  { id: "l2-fitness-assessment", name: "Fitness Assessment", class: "room", ring: rect(43.3, 14.1, 52.1, 17.9) },
  { id: "l2-stairs-2", name: "Stairs", class: "stairs", ring: rect(61.2, 17.7, 70.5, 22.5) },
  { id: "l2-partition", name: "", class: "wall", ring: rect(80.9, 5.9, 82.2, 17.1) },
  { id: "l2-stairs-3", name: "Stairs", class: "stairs", ring: [[82.1, 23.8], [86.8, 24.5], [86, 29.5], [81.3, 28.8]] },
  { id: "l2-elevator", name: "Elevator", class: "elevator", ring: [[88.9, 11.1], [94, 11.9], [93, 18.4], [87.9, 17.6]] },
  { id: "l2-stairs-4", name: "Stairs", class: "stairs", ring: [[87.3, 25.5], [94.5, 26.6], [93.7, 31.6], [86.6, 30.5]] },
  { id: "l2-room", name: "", class: "room", ring: [[97.6, 1.1], [110.7, 3.1], [110.4, 5.4], [97.2, 3.4]] },
  { id: "l2-mats-1", name: "Mats #1", class: "studio", ring: [[94.4, 7.3], [109, 9.5], [107.1, 22.4], [92.5, 20.2]] },
  { id: "l2-mats-2", name: "Mats #2", class: "studio", ring: [[94.6, 22.9], [107.3, 24.9], [104.5, 43], [91.8, 41]] },
];

// Levels 3-5: traced from each level's evacuation plan, fitted to the OSM outline, named from its sign.
// Rooms listed later draw on top (the core rooms over Fitness on Levels 4 and 5).
const L3_ROOMS: Room[] = [
  { id: "l3-gym", name: "Gym", class: "court", ring: rect(61.5, 9.9, 78.2, 36.2) },
  { id: "l3-court-1", name: "", class: "court", ring: rect(8, 11, 24.6, 37.2) },
  { id: "l3-court-2", name: "", class: "court", ring: rect(25.8, 10.7, 42.3, 36.9) },
  { id: "l3-court-3", name: "", class: "court", ring: rect(43.5, 10.2, 60.3, 36.5) },
  { id: "l3-stairs-1", name: "Stairs", class: "stairs", ring: rect(10, 3.2, 14.9, 6) },
  { id: "l3-room-1", name: "", class: "room", ring: rect(14.9, 3.5, 21.8, 7.6) },
  { id: "l3-room-2", name: "", class: "room", ring: rect(27.3, 4.6, 39.5, 7.4) },
  { id: "l3-room-3", name: "", class: "room", ring: rect(45, 4.3, 58.2, 7) },
  { id: "l3-room-4", name: "", class: "room", ring: rect(63.2, 3.2, 70.6, 6.8) },
  { id: "l3-room-5", name: "", class: "room", ring: rect(70.6, 3, 77.9, 6.6) },
  { id: "l3-stairs-2", name: "Stairs", class: "stairs", ring: rect(81.5, 7.9, 84.6, 17) },
  { id: "l3-stairs-3", name: "Stairs", class: "stairs", ring: [[82.4, 23.7], [87.1, 24.4], [86.2, 30], [81.6, 29.3]] },
  { id: "l3-elevator", name: "Elevator", class: "elevator", ring: [[88.2, 10.3], [93.2, 11], [92.3, 17.3], [87.3, 16.5]] },
  { id: "l3-lockers-1", name: "Lockers", class: "amenity", ring: [[91.2, 3.6], [99.8, 5], [98.9, 11], [90.2, 9.6]] },
  { id: "l3-restroom", name: "Restroom", class: "amenity", ring: [[93.3, 11.9], [103.3, 13.4], [102.7, 17], [92.7, 15.5]] },
  { id: "l3-lockers-2", name: "Lockers", class: "amenity", ring: [[102.7, 1.4], [117.6, 3.7], [116.4, 11.3], [101.6, 9]] },
  { id: "l3-stairs-4", name: "Stairs", class: "stairs", ring: [[119.7, 14.7], [126.7, 15.7], [126.2, 18.9], [119.2, 17.8]] },
  { id: "l3-welcome-desk", name: "Welcome Desk", class: "entrance", ring: [[110, 21.1], [115.4, 21.9], [114.6, 26.7], [109.3, 25.9]] },
  { id: "l3-university-recreation-offices", name: "University Recreation Offices", class: "room", ring: [[93.4, 25], [111, 27.7], [108.8, 42.3], [91.2, 39.6]] },
  { id: "l3-demo-kitchen", name: "Demo Kitchen", class: "room", ring: [[86.8, 31.3], [92.1, 32.1], [91.2, 37.6], [86, 36.8]] },
  { id: "l3-room-6", name: "", class: "room", ring: [[111, 30.1], [118.9, 31.3], [117.5, 40.5], [109.5, 39.3]] },
];
const L4_ROOMS: Room[] = [
  { id: "l4-running-track", name: "Running track", class: "track", ring: rect(8.6, 7.9, 82.1, 11.3) },
  { id: "l4-track-1", name: "", class: "track", ring: rect(7.8, 36, 81.3, 39.3) },
  { id: "l4-track-2", name: "", class: "track", ring: rect(5.3, 8.9, 8.2, 40.3) },
  { id: "l4-track-3", name: "", class: "track", ring: [[82.2, 7], [98.5, 7], [110.7, 9], [115.3, 10.9], [118.5, 14.8], [119.7, 26], [117.5, 31.5], [111.5, 34.4], [100.5, 35.3], [89.4, 33.9], [81.3, 38.4], [81.4, 35], [89.1, 30.8], [100.2, 31.7], [110.1, 30.4], [113.2, 27.4], [113.9, 21.7], [112.3, 15.1], [107.7, 12.1], [98.7, 10.2], [82.1, 10.4]] },
  { id: "l4-void-1", name: "", class: "void", ring: rect(8.2, 11.3, 81.7, 36) },
  { id: "l4-fitness", name: "Fitness", class: "strength", ring: [[82.1, 10.4], [98.7, 10.2], [107.7, 12.1], [112.3, 15.1], [113.9, 21.7], [113.2, 27.4], [110.1, 30.4], [100.2, 31.7], [89.1, 30.8], [81.4, 35]] },
  { id: "l4-stairs-1", name: "Stairs", class: "stairs", ring: [[82, 9], [88.3, 10], [87.5, 14.9], [81.3, 13.9]] },
  { id: "l4-elevator", name: "Elevator", class: "elevator", ring: [[89.4, 9.9], [94.3, 10.6], [93.2, 17.3], [88.4, 16.6]] },
  { id: "l4-restroom", name: "Restroom", class: "amenity", ring: [[94.5, 10.1], [99.8, 10.9], [98.8, 17.8], [93.4, 17]] },
  { id: "l4-stairs-2", name: "Stairs", class: "stairs", ring: [[88.1, 22.5], [97.6, 23.9], [96.8, 29.6], [87.2, 28.1]] },
  { id: "l4-void-2", name: "", class: "void", ring: [[110.6, 19.6], [116.9, 20.6], [116, 26.6], [109.7, 25.6]] },
  { id: "l4-void-3", name: "", class: "void", ring: [[118.2, 20.7], [124, 21.6], [123.3, 26.3], [117.5, 25.4]] },
  { id: "l4-stairs-3", name: "Stairs", class: "stairs", ring: [[119.1, 15], [126.7, 16.2], [126.3, 19], [118.7, 17.9]] },
  { id: "l4-terrace", name: "Terrace", class: "void", ring: [[125.9, 19.5], [133.1, 20.6], [131.5, 31], [124.3, 29.8]] },
];
const L5_ROOMS: Room[] = [
  { id: "l5-fitness", name: "Fitness", class: "strength", ring: [[89.8, 9.6], [127.4, 15.4], [124.8, 32.7], [87.2, 26.9]] },
  { id: "l5-void-1", name: "", class: "void", ring: [[91.1, 4.2], [123.2, 9.1], [122.5, 13.6], [90.4, 8.7]] },
  { id: "l5-void-2", name: "", class: "void", ring: [[88.1, 30.1], [117.9, 34.7], [117.4, 37.8], [87.6, 33.3]] },
  { id: "l5-elevator", name: "Elevator", class: "elevator", ring: [[89.5, 10], [93.4, 10.6], [92.4, 17.1], [88.5, 16.5]] },
  { id: "l5-restroom", name: "Restroom", class: "amenity", ring: [[93.5, 10.3], [101.4, 11.6], [100.5, 17], [92.6, 15.8]] },
  { id: "l5-stairs-1", name: "Stairs", class: "stairs", ring: [[89.2, 18.1], [99.6, 19.7], [99.1, 22.8], [88.7, 21.2]] },
  { id: "l5-stairs-2", name: "Stairs", class: "stairs", ring: [[87.4, 24.4], [96.6, 25.8], [96, 29.8], [86.8, 28.4]] },
  { id: "l5-void-3", name: "", class: "void", ring: [[112.4, 20.1], [124.1, 21.9], [123.3, 27.3], [111.6, 25.5]] },
  { id: "l5-mind-body-studio", name: "Mind & Body Studio", class: "studio", ring: [[104.2, 24.9], [123.9, 27.9], [122.9, 34.5], [103.2, 31.5]] },
  { id: "l5-stairs-3", name: "Stairs", class: "stairs", ring: [[119.8, 15.4], [126.8, 16.4], [126.4, 18.7], [119.4, 17.7]] },
];

// Saved machine spots come from the backend's copy of these floors (scripts/export-venue-floors.ts),
// in pixels at this scale from the same origin; `level` is that floor plan's floorNumber.
export const FLOOR_PX_PER_M = 20;

export const FLOORS: { id: string; name: string; level: number; z: number; outline: Pt[]; rooms: Room[]; zones: Area[] }[] = [
  {
    id: "l1",
    name: "Level 1",
    level: 1,
    z: 0,
    outline: L1_OUTLINE.map(l1),
    rooms: L1_ROOMS.map((r) => ({ ...r, ring: r.ring.map(l1) })),
    zones: L1_ZONES.map(({ x, y, width, height }) => {
      const [x0, y0] = l1([x, y]);
      const [x1, y1] = l1([x + width, y + height]);
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }),
  },
  // Open Fitness floor north and south of the central stairs, clear of the restrooms and the partition.
  { id: "l2", name: "Level 2", level: 2, z: 1, outline: L2_OUTLINE, rooms: L2_ROOMS, zones: [{ x: 54, y: 2, width: 25.5, height: 14.5 }, { x: 45, y: 24, width: 34.5, height: 13 }] },
  { id: "l3", name: "Level 3", level: 3, z: 2, outline: FULL, rooms: L3_ROOMS, zones: [] },
  // Open floor inside the track, between the core and the open-to-below box.
  { id: "l4", name: "Level 4", level: 4, z: 3, outline: FULL, rooms: L4_ROOMS, zones: [{ x: 100.5, y: 13, width: 8.5, height: 17 }] },
  // Open floor between the core, the studio and the open-to-below box.
  { id: "l5", name: "Level 5", level: 5, z: 4, outline: UPPER, rooms: L5_ROOMS, zones: [{ x: 101.5, y: 14.5, width: 10, height: 10 }] },
];

/** Where machines go: the open Fitness floor on Levels 1, 2, 4 and 5, filled in this order. */
export const FITNESS_ZONES = FLOORS.flatMap((f) =>
  f.zones.map((z) => ({ ...z, floorId: f.id })),
);
export type Zone = (typeof FITNESS_ZONES)[number];

const bounds = (ring: Pt[]) => {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return {
    sw: toLngLat([Math.min(...xs), Math.max(...ys)]),
    ne: toLngLat([Math.max(...xs), Math.min(...ys)]),
  };
};
/** A square of `side` metres around `centre`, as camera bounds. */
export const squareAround = ([cx, cy]: Pt, side: number) =>
  bounds(rect(cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2));
// What the map shows of a floor: a square around it, its side the floor's longer side. Across a portrait
// screen that's the old north-up fit (the longer side spans the width), whichever way the map is turned.
const view = (ring: Pt[]) => {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const centre: Pt = [(x0 + x1) / 2, (y0 + y1) / 2];
  return { side: Math.max(x1 - x0, y1 - y0), centre };
};
// Built once, so what the camera gets keeps its identity between renders.
export const INDOOR_FLOORS = FLOORS.map(({ id, name, level, outline }) => ({
  id,
  name,
  level,
  bounds: bounds(outline),
  view: view(outline),
}));
export const LEVEL_1 = INDOOR_FLOORS[0];
/** The whole building, for the overview of all levels. */
export const INDOOR_OVERVIEW = view(FULL);
export const VENUE_BOUNDS = bounds(FULL);

/** The zoom at which `metres` on the ground span `points` on screen (Mapbox: 512-point tiles at zoom 0). */
export const zoomToFit = (metres: number, points: number) =>
  Math.log2(((40075016.686 / 512) * Math.cos((ORIGIN.lat * Math.PI) / 180) * points) / metres);

/**
 * The camera centre that shows `at` on the map's middle line, `y` points from the top of a map `height`
 * points tall. Worked out here because the map library's own fits miss in the tilted view, and their
 * margins stay on the map and add up. Mapbox's camera looks from 1.5 screen heights away, so a tilt
 * squeezes the ground up the screen.
 */
export const centreShowing = (
  [x, y0]: Pt,
  y: number,
  { height, zoom, pitch, heading }: { height: number; zoom: number; pitch: number; heading: number },
): Pt => {
  const [tilt, turn] = [pitch, heading].map((degrees) => (degrees * Math.PI) / 180);
  const below = y - height / 2;
  const camera = 1.5 * height;
  const ground = (below * camera) / (camera * Math.cos(tilt) + below * Math.sin(tilt));
  const metres = ground * 2 ** (zoomToFit(1, 1) - zoom);
  return [x + metres * Math.sin(turn), y0 - metres * Math.cos(turn)];
};

export const polygon = (ring: Pt[]): GeoJSON.Polygon => ({
  type: "Polygon",
  coordinates: [[...ring, ring[0]].map(toLngLat)],
});
const feature = (ring: Pt[], properties: GeoJSON.GeoJsonProperties) =>
  ({ type: "Feature", geometry: polygon(ring), properties }) as const;

export const INDOOR_GEOJSON: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    feature(FULL, { type: "facility", id: "urec", name: "UREC" }),
    feature(FULL, {
      type: "structure",
      id: "urec-main",
      name: "UREC",
      facility_id: "urec",
      center_lon: (VENUE_BOUNDS.sw[0] + VENUE_BOUNDS.ne[0]) / 2,
      center_lat: (VENUE_BOUNDS.sw[1] + VENUE_BOUNDS.ne[1]) / 2,
    }),
    ...FLOORS.flatMap((f) => [
      feature(f.outline, {
        type: "floor",
        id: f.id,
        name: f.name,
        structure_ids: "urec-main",
        z_index: f.z,
        conflicted_floor_ids: "",
        is_default: f.id === LEVEL_1.id,
      }),
      ...f.rooms.map(({ ring, ...room }) =>
        feature(ring, { type: "room", floor_id: f.id, ...room }),
      ),
    ]),
  ],
};

// Open floor gets no 3D shade: Fitness, courts, the track, open-to-below and the welcome desk.
export const OPEN_CLASSES = ["strength", "court", "track", "void", "entrance"];
