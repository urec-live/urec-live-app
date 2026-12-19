import type { WorkoutMuscle } from "@/utils/workout-muscle-share";

// Horizontal elliptical sections in model space: height, center X/Z, radii X/Z.
type Ring = [number, number, number, number, number];
type Vertex = { x: number; y: number; z: number };
type Face = { vertices: Vertex[]; center: Vertex; normal: Vertex; muscle?: WorkoutMuscle };
const faces: Face[] = [];
const segments = 16;

function surface(rings: Ring[], material?: (y: number, front: number) => WorkoutMuscle | undefined) {
  const loops = rings.map(([y, x, z, rx, rz]) => Array.from({ length: segments }, (_, i) => {
    const t = 2 * Math.PI * i / segments;
    return { x: x + rx * Math.sin(t), y, z: z + rz * Math.cos(t) };
  }));
  for (let row = 1; row < loops.length; row++) {
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      const vertices = [loops[row - 1][i], loops[row - 1][j], loops[row][j], loops[row][i]];
      const [a, b, c, d] = vertices;
      const center = { x: (a.x+b.x+c.x+d.x)/4, y: (a.y+c.y)/2, z: (a.z+b.z+c.z+d.z)/4 };
      // Use the wider ring for a stable normal at tapered endpoints.
      const upper = rings[row - 1][3] > rings[row][3];
      const dx = upper ? b.x-a.x : c.x-d.x;
      const dz = upper ? b.z-a.z : c.z-d.z;
      const nx = -dz * (d.y-a.y), ny = dz*(d.x-a.x)-dx*(d.z-a.z), nz = dx*(d.y-a.y);
      const length = Math.hypot(nx, ny, nz) || 1;
      faces.push({ vertices, center, normal: { x: nx/length, y: ny/length, z: nz/length },
        muscle: material?.(center.y, Math.cos((i+0.5)*2*Math.PI/segments)) });
    }
  }
}

surface([[4,0,0,0,0],[6,0,-1,8,8],[12,0,-1,12,12],[20,0,0,12,13],
  [27,0,1,10,11],[34,0,3,6,7],[36,0,3,0,0]]);
surface([[17,0,11,0,0],[23,0,13,2.5,4],[25,0,12,3,2],[26,0,11,0,0]]);
surface([[28,0,0,6,6],[39,0,0,7,7],[46,0,-1,12,9]]);
surface([[38,0,-1,6,6],[46,0,-1,21,10],[54,0,0,25,13],[64,0,1,23,15],
  [76,0,0,20,13],[92,0,0,16,11],[103,0,0,16,12],[116,0,-1,20,14],
  [125,0,-1,18,13],[133,0,0,10,8],[135,0,0,0,0]], (y, f) => {
  if (y < 47) return;
  if (f < -0.2 && y < 99) return "Back";
  if (f > 0.23 && y < 76) return "Chest";
  if (y < 117) return "Core";
  if (f < -0.15) return "Glutes";
});
for (const sign of [-1, 1]) {
  const mirror = (rings: Ring[]): Ring[] => rings.map(([y,x,z,rx,rz]) => [y,x*sign,z,rx,rz]);
  surface(mirror([[46,22,0,0,0],[50,24,0,7,8],[57,26,0,8,9],[65,28,0,7,7],
    [75,30,1,6.5,7],[87,33,0,4.5,5],[94,34,1,5.5,6],[110,38,3,4,4],
    [119,40,4,3,3],[125,41,4,4,3],[136,42,5,2,2],[138,42,5,0,0]]),
    (y,f) => y < 65 ? "Shoulders" : y < 87 ? (f > 0 ? "Biceps" : "Triceps") : y < 119 ? "Forearms" : undefined);
  surface(mirror([[112,10,-1,6,7],[120,11,-2,10,14],[130,11,-1,11,14],[146,12,0,10,12],
    [165,12,1,8,9],[179,12,2,6,7],[185,12,1,6,7],[196,12,-2,7.5,9],[206,12,-3,7,8],
    [223,12,-2,4.5,5],[235,12,-1,3.5,4],[240,12,1,4,6],[245,12,5,5,10],[248,12,5,0,0]]),
    (y,f) => y < 130 && f < 0 ? "Glutes" : y < 179 ? (f >= 0 ? "Quads" : "Hamstrings") : y > 185 && y < 226 && f < 0 ? "Calves" : undefined);
}
export const bodyFaces: readonly Face[] = faces;
