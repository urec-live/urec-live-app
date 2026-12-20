import type { WorkoutMuscle } from "@/utils/workout-muscle-share";
import mesh from "./athletic-mannequin.json";

export const bodyRegions: readonly (WorkoutMuscle | undefined)[] = [
  undefined, "Shoulders", "Chest", "Biceps", "Forearms", "Core", "Quads",
  "Back", "Triceps", "Glutes", "Hamstrings", "Calves",
];

// Static indexed geometry shared by all viewer instances. Keep normals shared
// across muscle boundaries so that changing a region's color never creates a seam.
export const bodyVertices = new Float32Array(mesh.vertices.length * 7);
mesh.vertices.forEach(([x, y, z], i) => {
  const [nx, ny, nz] = mesh.normals[i];
  bodyVertices.set([x / 100, y / 100, z / 100, nx / 1000, ny / 1000, nz / 1000, mesh.tone[i] / 400], i * 7);
});

const groups = bodyRegions.map(() => [] as number[]);
for (const [a, b, c, region] of mesh.triangles) groups[region].push(a, b, c);
export const bodyIndices = new Uint16Array(groups.flat());
let indexOffset = 0;
export const bodyDrawRanges = groups.map(group => {
  const range = { count: group.length, byteOffset: indexOffset * Uint16Array.BYTES_PER_ELEMENT };
  indexOffset += group.length;
  return range;
});
