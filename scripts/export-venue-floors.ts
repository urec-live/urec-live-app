// Writes the building's floors as backend floor plans, so the admin editor draws the same rooms and
// machine spots saved there line up with the Mapbox map.
// Usage: npx sucrase-node scripts/export-venue-floors.ts ../urec-live-backend/src/main/resources/venue/urec-floors.json
// Re-run it (and restart a backend with no building floors yet) whenever constants/indoorVenue.ts changes.
import { writeFileSync } from "fs";

import { FLOOR_PX_PER_M, FLOORS } from "../constants/indoorVenue";

const px = (m: number) => Math.round(m * FLOOR_PX_PER_M);
const polygon = (id: string, name: string, kind: string, ring: number[][]) => ({
  id,
  name,
  kind,
  shape: "polygon",
  points: ring.map(([x, y]) => ({ x: px(x), y: px(y) })),
});

const floors = FLOORS.map((f) => {
  const all = [f.outline, ...f.rooms.map((r) => r.ring)].flat();
  return {
    name: f.name,
    floorNumber: f.level,
    width: Math.ceil(Math.max(...all.map(([x]) => x))) * FLOOR_PX_PER_M,
    height: Math.ceil(Math.max(...all.map(([, y]) => y))) * FLOOR_PX_PER_M,
    layout: {
      version: 1,
      areas: [
        polygon(`${f.id}-outline`, f.name, "void", f.outline),
        // The backend needs a name and has no wall kind.
        ...f.rooms.map((r) =>
          r.class === "wall"
            ? polygon(r.id, "Partition", "void", r.ring)
            : polygon(r.id, r.name || r.class[0].toUpperCase() + r.class.slice(1), r.class, r.ring),
        ),
      ],
    },
  };
});

writeFileSync(process.argv[2], JSON.stringify(floors, null, 2) + "\n");
console.log(`Wrote ${floors.length} floors to ${process.argv[2]}`);
