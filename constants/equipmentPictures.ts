// The pictures in the map's machine bubble, shown until staff upload a real photo: one per type of
// machine, in the style of the exercise animations in assets/exercise-demos/. Which machine gets which
// one: utils/equipmentPicture.ts. Each holds the inside of an <svg> on a 120 x 90 canvas, its moving
// parts where they are at the start of a rep, as wide or slim as the real machine (don't stretch it to
// fill the canvas) and seen from where it's easiest to recognize:
// - strength machines, benches, racks and most of what has depth: a 3/4 view from the front corner, with
//   the helpers that end in 3
// - cardio: from the side, facing right, on the floor at y = 80 (the arm bike, the climber and the rowers
//   in a 3/4 view, since their handles stick out to the sides)
// - cable columns, shelves, and machines whose two arms or handles tell them apart: from the front, on
//   the same floor
// A handle ends in a light cap and hangs on something: take where it starts and which way it points from a
// photo. A picture that starts with an <ellipse> brings its own floor.

/** Behind the picture, in every theme. */
export const PICTURE_BACKGROUND = "#EDF3EF";
const FRAME = "#8AA39B"; // tubes and posts
const FAR = "#A3B6AF"; // the same on the far side
const PAD = "#3E5D54"; // pads, seats, benches
const DARK = "#29443E"; // weights, grips, belts, screens
const MOVING = "#2B7661"; // what you move, and cables
const PANEL = "#C5D6CF"; // covers and light panels

const line = (d: string, color: string, width: number) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const tube = (d: string, width = 3) => line(d, FRAME, width);
const far = (d: string, width = 3) => line(d, FAR, width);
const pad = (d: string, width = 6.5) => line(d, PAD, width);
const grip = (d: string, width = 3) => line(d, DARK, width);
const arm = (d: string, width = 3) => line(d, MOVING, width);
const cable = (d: string) => line(d, MOVING, 0.9);
const shape = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const box = (x: number, y: number, w: number, h: number, color: string, r = 1.5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const disc = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const joint = (x: number, y: number, r = 3) => disc(x, y, r, FRAME) + disc(x, y, r * 0.45, DARK);
const plate = (x: number, y: number, r: number) => disc(x, y, r, DARK) + disc(x, y, r * 0.3, FRAME);
const pulley = (x: number, y: number, r = 4.5) => plate(x, y, r);
/** A cable's grip, hanging from (x, y). */
const handle = (x: number, y: number) => arm(`M${x} ${y}L${x - 4.5} ${y + 8}H${x + 4.5}Z`, 2.4);
/** The same parts, shifted to the right (x) and down (y): to centre a machine that is drawn off-centre. */
const move = (x: number, parts: string, y = 0) => `<g transform="translate(${x} ${y})">${parts}</g>`;
/** The same parts, left and right swapped: for a 3/4 view from the other front corner. */
const mirror = (parts: string) => `<g transform="matrix(-1 0 0 1 120 0)">${parts}</g>`;
const times = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join("");
/** A console or touchscreen, leaning back by `turn` degrees. */
const screen = (x: number, y: number, w: number, h: number, turn = 0) =>
  `<g transform="rotate(${turn} ${x + w / 2} ${y + h / 2})">${box(x, y, w, h, DARK, 2.5)}${box(x + 2, y + 2, w - 4, h - 4, MOVING, 1)}</g>`;
const pedals = (x: number, y: number) => grip(`M${x} ${y}L${x + 8} ${y - 9}M${x + 5} ${y - 10}L${x + 12} ${y - 7}`, 2.6) + arm(`M${x} ${y}L${x - 8} ${y + 9}`, 3) + grip(`M${x - 13} ${y + 9.5}H${x - 3}`, 3.2);
/** A weight stack in its housing, from y down to the floor. */
const stack = (x: number, y = 20, w = 16) =>
  box(x, y, w, 80 - y, PANEL, 3.5) + line(`M${x + w / 2} ${y + 6}V50`, DARK, 1) + box(x + 2, 49, w - 4, 3, MOVING, 1) +
  times(7, (i) => box(x + 2, 53 + i * 3.6, w - 4, 2.7, DARK, 1));
/** A rack's upright with holes, from y down to the floor. */
const upright = (x: number, y: number) => box(x, y, 7, 79 - y, DARK, 2) + times(9, (i) => disc(x + 3.5, y + 6 + i * 6.6, 1.2, FAR));
const kettlebell = (x: number, y: number, r: number) =>
  grip(`M${x - r * 0.5} ${y - r * 0.6}L${x - r * 0.75} ${y - r * 1.75}H${x + r * 0.75}L${x + r * 0.5} ${y - r * 0.6}`, r * 0.34) + disc(x, y, r, DARK) + box(x - r * 0.65, y + r * 0.55, r * 1.3, r * 0.5, DARK, 0.6) + line(`M${x - r * 0.55} ${y + r * 0.1}Q${x - r * 0.5} ${y - r * 0.5} ${x} ${y - r * 0.55}`, FRAME, r * 0.2);
/** A twisted rope. */
const rope = (d: string, width = 5.5) => line(d, DARK, width) + `<path d="${d}" stroke="${FRAME}" stroke-width="${width * 0.9}" stroke-dasharray="1.1 2.9" fill="none"/>`;

/** The floor under a side or front view. */
const FLOOR = `<ellipse cx="60" cy="81" rx="56" ry="4.6" fill="#D9E5DF"/>${line("M12 81H108", "#CEDDD7", 0.8)}`;
// The 3/4 view, from the front corner and a little above.

/** A spot in the machine's own space: x to the right, y down to the floor at 79, z towards you. */
type Spot = [x: number, y: number, z: number];
const tenth = (n: number) => Math.round(n * 10) / 10;
/** How far a step to the right (x) or towards you (z) goes down on the canvas. */
const TX = 0.15, TZ = 0.235;
/** Where a spot lands on the canvas. */
const on = ([x, y, z]: Spot) => [tenth(9.6 + x * 0.84 - z * 0.54), tenth(y - 11 + x * TX + z * TZ)];
/** The shadow under a 3/4 view, which starts with it. */
const floor3 = `<ellipse cx="60" cy="76" rx="56" ry="12.5" fill="#D9E5DF"/>`;
const path3 = (spots: Spot[]) => "M" + spots.map((s) => on(s).join(" ")).join("L");
const line3 = (color: string, width: number, ...spots: Spot[]) => line(path3(spots), color, width);
const tube3 = (width: number, ...spots: Spot[]) => line3(FRAME, width, ...spots);
const far3 = (width: number, ...spots: Spot[]) => line3(FAR, width, ...spots);
const arm3 = (width: number, ...spots: Spot[]) => line3(MOVING, width, ...spots);
const cable3 = (...spots: Spot[]) => line3(MOVING, 0.9, ...spots);
/** One smooth bend: it aims at the spots in between and ends at the last. */
const curve3 = (color: string, width: number, ...spots: Spot[]) => {
  const p = spots.map(on);
  const bends = p.slice(1, -1).map((q, i) => `Q${q.join(" ")} ${(i + 3 === p.length ? p[i + 2] : [(q[0] + p[i + 2][0]) / 2, (q[1] + p[i + 2][1]) / 2]).map(tenth).join(" ")}`);
  return line(`M${p[0].join(" ")}${bends.join("")}`, color, width);
};
/** A tube through these spots: straight in between, with a round bend at each. */
const bend3 = (color: string, width: number, ...spots: Spot[]) => {
  const p = spots.map(on);
  const near = ([x, y]: number[], [a, b]: number[]) => { const k = Math.min(0.5, 3 / Math.hypot(a - x, b - y)); return [x + (a - x) * k, y + (b - y) * k].map(tenth).join(" "); };
  return line(`M${p[0].join(" ")}${p.slice(1, -1).map((q, i) => `L${near(q, p[i])}Q${q.join(" ")} ${near(q, p[i + 2])}`).join("")}L${p.at(-1)!.join(" ")}`, color, width);
};
/** A closed loop that bends round these spots. */
const ring3 = (color: string, width: number, ...spots: Spot[]) => {
  const half = spots.map(([x, y, z], i): Spot => { const [a, b, c] = spots[(i + 1) % spots.length]; return [(x + a) / 2, (y + b) / 2, (z + c) / 2]; });
  return line(`M${on(half.at(-1)!).join(" ")}${spots.map((s, i) => `Q${on(s).join(" ")} ${on(half[i]).join(" ")}`).join("")}Z`, color, width);
};
const cap3 = (spot: Spot, r = 2.2) => disc(on(spot)[0], on(spot)[1], r, FRAME);
/** A handle: thinner than any pad, with a light cap where it ends. */
const grip3 = (...spots: Spot[]) => (spots.length > 2 ? curve3(DARK, 3.6, ...spots) : line3(DARK, 3.6, ...spots)) + cap3(spots.at(-1)!);
/** A flat part with thickness: its corners, then how far its back lies behind them. */
const slab3 = (color: string, edge: string, round: number, [dx, dy, dz]: Spot, ...corners: Spot[]) => {
  const back = corners.map(([x, y, z]): Spot => [x + dx, y + dy, z + dz]);
  const paint = (d: string, c: string) => `<path d="${d}" fill="${c}" stroke="${c}" stroke-width="${round}" stroke-linejoin="round"/>`;
  return corners.map((c, i) => paint(path3([c, corners[(i + 1) % corners.length], back[(i + 1) % corners.length], back[i]]) + "Z", edge)).join("") + paint(path3(corners) + "Z", color);
};
const pad3 = (depth: Spot, ...corners: Spot[]) => slab3(PAD, DARK, 5, depth, ...corners);
/** A level pad from (x1, z1) to (x2, z2). */
const seat3 = (x1: number, x2: number, y: number, z1: number, z2: number, thick = 3.5) => pad3([0, thick, 0], [x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]);
/** An upright pad that faces you, from y1 down to y2, its top leaning back by lean. */
const back3 = (x1: number, x2: number, y1: number, y2: number, z: number, lean = 0, thick = 4) => pad3([0, 0, -thick], [x1, y1, z - lean], [x2, y1, z - lean], [x2, y2, z], [x1, y2, z]);
const PLANES = { xy: `0.84 ${TX} 0 1`, zy: `0.54 ${-TZ} 0 1`, xz: `0.84 ${TX} -0.54 ${TZ}` };
/** Flat parts around 0, 0, laid into a plane at that spot. */
const flat3 = (plane: keyof typeof PLANES, spot: Spot, parts: string) => `<g transform="matrix(${PLANES[plane]} ${on(spot).join(" ")})">${parts}</g>`;
/** A foam roller between two spots of the same height, from back to front. */
const roller3 = (a: Spot, b: Spot, r: number, color = PAD) => {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / long, dz = (b[2] - a[2]) / long;
  const end = (spot: Spot, parts: string) => `<g transform="matrix(${(-dz * 0.84 - dx * 0.54).toFixed(3)} ${(dx * TZ - dz * TX).toFixed(3)} 0 1 ${on(spot).join(" ")})">${parts}</g>`;
  return line3(color, r * 2, a, b).replace('linecap="round"', 'linecap="butt"') + end(a, disc(0, 0, r, color)) + end(b, disc(0, 0, r, DARK) + disc(0, 0, r * 0.35, FAR));
};
const joint3 = (spot: Spot, plane: keyof typeof PLANES = "zy", r = 3.4) => flat3(plane, spot, joint(0, 0, r));
/** A weight stack in its housing, its front at z. */
const tower3 = (x = 12, y = 20, z = -6, w = 22, deep = 12) =>
  slab3(PANEL, FAR, 5, [0, 0, 2 - deep], [x + 2.5, y + 2.5, z], [x + w - 2.5, y + 2.5, z], [x + w - 2.5, 76.5, z], [x + 2.5, 76.5, z]) +
  flat3("xy", [x + w / 2, 0, z], box(-5.5, y + 9, 11, 66 - y, FAR, 2) + line(`M0 ${y + 12}V48`, DARK, 1) + box(-4.5, 47, 9, 3, MOVING, 0.8) + times(6, (i) => box(-4.5, 51 + i * 3.8, 9, 2.9, DARK, 0.8)));
/** The same beside the seat: its narrow side faces you, its stack the seat to the right of it. */
const beside3 = (x = 4, y = 18, z = 4, w = 13, deep = 28) =>
  slab3(PANEL, FAR, 5, [0, 0, 5 - deep], [x + 2.5, y + 2.5, z], [x + w - 2.5, y + 2.5, z], [x + w - 2.5, 76.5, z], [x + 2.5, 76.5, z]) +
  flat3("zy", [x + w, 0, z - deep / 2], box(-6.5, y + 9, 13, 66 - y, FRAME, 2) + line(`M0 ${y + 12}V47`, DARK, 1.2) + box(-5.2, 46, 10.4, 3, MOVING, 0.8) + times(6, (i) => box(-5.2, 50 + i * 3.9, 10.4, 3, DARK, 0.8)));
/** A touchscreen with its middle at that spot, turned towards the user of the machine and half towards you. */
const screen3 = (spot: Spot, w = 22, h = 16) => `<g transform="matrix(0.9 -0.1 0 1 ${on(spot).join(" ")})">${screen(-w / 2, -h / 2, w, h)}</g>`;
/** A flat surface between these corners, its corners rounded. */
const face3 = (color: string, ...corners: Spot[]) => `<path d="${path3(corners)}Z" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round"/>`;
/** The padded tower of the touchscreen machines, its top falling from y1 on the left to y2 on the right. */
const smart3 = (x1: number, x2: number, y1: number, y2: number, z: number, deep: number) =>
  face3(FRAME, [x2, y2, z], [x2, y2, z - deep], [x2, 76, z - deep], [x2, 76, z]) + face3(PANEL, [x1, y1, z], [x1, y1, z - deep], [x2, y2, z - deep], [x2, y2, z]) + face3(FAR, [x1, y1 + 2, z], [x2, y2 + 2, z], [x2, 76, z], [x1, 76, z]);
/** Such a tower on the far side of the seat, its left edge at x. Its screen, at (sx, sy), hangs in front of the user, who faces left. */
const smartSide3 = (x: number, sx: number, sy: number) =>
  tube3(3.8, [x + 3, 79, -31], [x + 3, 79, -10]) + tube3(3.8, [x + 25, 79, -31], [x + 25, 79, -10]) + smart3(x + 2.5, x + 25, 26.5, 33.5, -16.5, 9) + tube3(3.4, [x + 2, 31, -22], [sx, sy, -4]) + screen3([sx, sy, -1], 21, 15);
/** Such a tower in front of the user, its left edge at x. */
const smartFront3 = (x: number) =>
  tube3(3.8, [x + 3, 79, -11], [x + 3, 79, 11]) + tube3(3.8, [x + 23, 79, -11], [x + 23, 79, 11]) + smart3(x + 2.5, x + 23.5, 30.5, 36, 3.5, 7);
/** A backrest seen from behind, its foot at (x, y), its top leaning back to (x2, y2). */
const behind3 = (x: number, y: number, x2: number, y2: number, z1: number, z2: number) => pad3([-4, 0, 0], [x, y, z2], [x, y, z1], [x2, y2, z1], [x2, y2, z2]);
/** Weight plates on a peg along z, their front at that spot. Plane "zy": on a peg along x. */
const weight3 = ([x, y, z]: Spot, r = 9, plane: "xy" | "zy" = "xy", thick = 5) =>
  times(4, (i) => flat3(plane, plane === "xy" ? [x, y, z - thick + (i * thick) / 3] : [x - thick + (i * thick) / 3, y, z], disc(0, 0, r, i < 3 ? PAD : DARK))) + flat3(plane, [x, y, z], disc(0, 0, r * 0.28, FRAME));
/** An upright foam roller, from y1 down to y2. */
const post3 = (x: number, z: number, y1: number, y2: number, r: number) => line3(PAD, r * 2, [x, y1, z], [x, y2, z]).replace('linecap="round"', 'linecap="butt"') + flat3("xz", [x, y2, z], disc(0, 0, r, PAD)) + flat3("xz", [x, y1, z], disc(0, 0, r, DARK) + disc(0, 0, r * 0.3, FAR));
const pulley3 = (spot: Spot, plane: keyof typeof PLANES = "xy", r = 4.2) => flat3(plane, spot, disc(0, 0, r, DARK) + disc(0, 0, r * 0.32, FRAME));
/** A cable's grip, hanging from that spot. */
const hang3 = (spot: Spot) => handle(on(spot)[0], on(spot)[1]);
/** The same on a pulley, with a strap: it hangs from the pulley at that spot. */
const strap3 = ([x, y, z]: Spot, down = 9, r = 4.6) => cable3([x, y, z], [x, y + down, z]) + hang3([x, y + down, z]) + pulley3([x, y, z], "xy", r);
/** What's on the front of a cable station's tower whose top is at y: the exercise chart, and the slot of the weights below it. */
const chart = (y: number) => box(-3.8, y + 7, 7.6, 27, FRAME, 1.5) + box(-2, y + 39, 4, 18, DARK, 1) + box(-2, y + 42, 4, 2.6, MOVING, 0.6);
/** The tower of the cable stations, its front at z. */
const column3 = (x = 62, y = 14, z = -26, wide = 18) =>
  tube3(4, [x - 6, 78, z - 4], [x + wide + 6, 78, z - 4]) + slab3(PANEL, FAR, 4, [0, 0, -12], [x + 2, y + 2, z], [x + wide - 2, y + 2, z], [x + wide - 2, 76, z], [x + 2, 76, z]) + flat3("xy", [x + wide / 2, 0, z], chart(y));
/** The tower of the cable stations with two stacks, its front at z = -26: pulleys on its top at y, and a slot for each stack. */
const duo3 = (x: number, y: number, wide: number) => {
  const face = (y1: number, y2: number): Spot[] => [[x, y1, -26], [x + wide, y1, -26], [x + wide, y2, -26], [x, y2, -26]];
  return [0.2, 0.5, 0.8].map((k) => pulley3([x + wide * k, y - 7, -32], "xy", 4)).join("") + slab3(PANEL, FAR, 4, [0, 0, -13], ...face(y, 76)) + [0.14, 0.86].map((k) => flat3("xy", [x + wide * k, 0, -26], box(-1.9, y + 7, 3.8, 65 - y, DARK, 1.2) + box(-1.9, 54, 3.8, 2.8, MOVING, 0.6))).join("") + face3(FRAME, ...face(y, y + 1)) + face3(FRAME, ...face(75, 76));
};
/** Two small pads that hold the thighs down, on a post. */
const thighs3 = (x: number, y: number, z: number) => tube3(4, [x, 77, z], [x, y + 2, z]) + [x - 10.5, x + 5.5].map((side) => slab3(PAD, DARK, 3, [0, 3.5, 0], [side, y, z - 5], [side + 5, y, z - 5], [side + 5, y, z + 5], [side, y, z + 5])).join("") + tube3(3, [x - 6, y - 2, z], [x + 6, y - 2, z]);
/** The two arms of a plate-loaded pulldown and what they turn on, its rails from x1. The seat stands between them. */
const pulldown3 = (x1: number, seat: string) =>
  weight3([90, 56, -20], 9.5) + tube3(4.4, [x1, 78, -17], [100, 78, -17]) + tube3(4.4, [100, 78, -17], [100, 78, 17]) + far3(4.6, [67, 78, -17], [67, 46, -8]) + far3(4.6, [66, 46, -20], [66, 31, -20]) +
  arm3(4.8, [44, 13, -15], [90, 56, -15]) + grip3([44, 13, -15], [41, 14.5, -14], [41, 15, -5]) + seat + tube3(4.6, [66, 46, -20], [66, 46, 20]) + tube3(4.6, [x1, 78, 17], [100, 78, 17]) + tube3(4.8, [67, 78, 17], [67, 46, 8]) +
  arm3(5, [44, 13, 15], [90, 56, 15]) + grip3([44, 13, 15], [41, 14.5, 14], [41, 15, 5]) + tube3(4.8, [66, 46, 20], [66, 31, 20]) + joint3([66, 34, 22], "xy", 3.6) + weight3([91, 57, 23], 10.5) + weight3([75, 68, 21], 7);
/** A light rail with a dark barbell holder at each end. On the far side its rail is a far3. */
const holders3 = (z: number, rail = tube3) => rail(5, [38, 50, z], [86, 50, z]) + [38, 72].map((x) => line3(DARK, 5, [x, 49.5, z], [x + 14, 49.5, z]) + line3(DARK, 3, [x - 0.6, 49, z], [x - 0.6, 45, z]) + line3(DARK, 3, [x + 14.6, 49, z], [x + 14.6, 45, z])).join("");
/** An upright with holes. */
const upright3 = (x: number, z: number, y: number, side = PAD) => slab3(DARK, side, 2, [0, 0, -4], [x - 2.5, y, z], [x + 2.5, y, z], [x + 2.5, 77, z], [x - 2.5, 77, z]) + flat3("xy", [x, 0, z], times(7, (i) => disc(0, y + 6 + i * 6, 1.1, FAR)));
/** Two arches with five bars on them, one above the other. `bar`: how far each bar bends down at every x. */
const barRack3 = (...bar: [x: number, y: number][]) =>
  floor3 + [42, 78].map((x) => tube3(4.8, [x, 78, -20], [x, 26, -10]) + curve3(FRAME, 4.8, [x, 26, -10], [x, 12, -7], [x, 12, 0], [x, 12, 7], [x, 26, 10]) + tube3(4, [x, 68, -18], [x, 68, 18])).join("") + tube3(4.4, [42, 13.5, 0], [78, 13.5, 0]) + tube3(4, [42, 68, 0], [78, 68, 0]) +
  [42, 78].map((x) => tube3(4.8, [x, 26, 10], [x, 78, 20])).join("") +
  times(5, (i) => weight3([33, 27 + i * 10.5, 14 + i * 2], 4.8, "zy", 6) + bend3(MOVING, 2.6, ...bar.map(([x, y]): Spot => [x, 27 + i * 10.5 + y, 14 + i * 2])) + weight3([93, 27 + i * 10.5, 14 + i * 2], 4.8, "zy", 6));

export const PICTURES = {
  // Cardio
  treadmill:
    far("M99 64L88 31L68 37", 3.4) + box(10, 70, 90, 7, FRAME, 3.5) + grip("M15 69.6H86", 3.4) + shape("M81 77V69Q81 60 91 60H99Q107 60 107 68V77Z", PANEL) +
    disc(18, 79, 2, DARK) + disc(100, 79, 2, DARK) + tube("M94 67L82.5 34.5L60 40.5", 4) + grip("M73.5 37L59.5 40.7", 4.4) + tube("M84 34L86 26", 4) + screen(73, 9, 21, 19, 10),
  "treadmill with curved rails":
    far("M60 66C60 44 70 28 87 22", 4) + box(15, 65, 90, 12, FRAME, 6) + grip("M21 65H99", 3.6) + disc(23, 79, 2, DARK) + disc(97, 79, 2, DARK) + disc(21, 71, 2.6, DARK) + disc(99, 71, 2.6, DARK) + tube("M53 71C53 42 63 24 85 19", 5.2) + grip("M67 29Q75 21 87 18.5", 5) + screen(78, 4, 21, 15, 10),
  "curved treadmill":
    far("M63 67C60 46 66 28 80 20", 3.2) + tube("M31 72V78M88 68V78", 4) + grip("M22 79H41M78 79H98", 3.4) + line("M24 63Q60 84 96 55", FRAME, 9) + grip("M24 60Q60 80 94.5 52", 3.6) + tube("M50 72C47 48 54 28 80 21.5M64 72.5C62.5 56 61.5 42 65.5 27.5", 3.6) + screen(72, 6, 17, 14, 8),
  "incline trainer":
    far("M91 50L85 24", 3.4) + far("M78 24.6L80 24Q90.5 21 90.5 14Q90.5 7.5 85.5 4.5", 2.6) + grip("M22 79H100", 3.4) + shape("M68 78V55L91 47Q99 47 99 56V78Z", PANEL) + line("M21 73L91 47", FRAME, 7) + grip("M23 69.5L86 46", 3.4) + disc(21, 75, 3.6, DARK) + tube("M86 50L79 30L58 37", 4) + grip("M73 32L57.5 37.2", 4.6) +
    screen(66, 9, 21, 18, 10) + tube("M58 33L66 30.5Q72.5 28.5 72.5 20Q72.5 11 78 4.5", 2.8),
  "sled treadmill":
    far("M80 66V13", 3.6) + box(10, 70, 88, 7, FRAME, 3.5) + grip("M15 69.6H84", 3.4) + shape("M82 77V71Q82 64 90 64H100Q106 64 106 70V77Z", PANEL) + disc(18, 79, 2, DARK) + disc(98, 79, 2, DARK) +
    tube("M80 13Q80 10 83 10.5L97 13Q100 13.5 100 17V66", 3.8) + tube("M80 36L100 41M87 12L85 36M94 13.5L93 39", 2.4) + arm("M100 46Q87 39 81 49L76 57H62", 4) + grip("M72 57H60", 4.6),
  "indoor bike":
    tube("M28 78H94", 4) + grip("M24 79H33M89 79H98", 3.8) + disc(39, 60, 15, MOVING) + disc(39, 60, 12.6, PANEL) + tube("M39 60L59 65", 4.5) + tube("M55 63L43 33", 4.5) + disc(39, 60, 3.6, DARK) + pad("M33 30Q43 26.5 54 29.5", 5.5) +
    line("M59 74L79 25", DARK, 6) + disc(59, 65, 7.5, DARK) + disc(59, 65, 2.5, FRAME) + pedals(59, 65) + tube("M80 23L83 16", 2.6) + grip("M80 23H84Q87.5 23 89.5 20L94 12.5M70 25H88Q91.5 25 93.5 22L98.5 13.5", 3.2) + screen(78, 7, 10, 9, 14),
  "indoor bike with a screen":
    line("M24 79H36M84 79H97", FRAME, 4.4) + tube("M30 78L48 53L71 42M48 53L57 65L80 61L90 78", 4.6) + tube("M47 56L42 33", 4.6) + tube("M70 45L72 34", 5) + disc(80, 61, 13, DARK) + disc(80, 61, 3.8, FRAME) + disc(57, 65, 8.5, MOVING) + disc(57, 65, 2.8, DARK) + pedals(57, 65) +
    pad("M32 30.5Q42 27 53 30", 5.5) + tube("M73 33L89 22", 3) + screen(77, 4, 25, 18, 8) + grip("M63.5 33.5H75Q79 33.5 80.5 30L82.5 24.5", 3.4),
  "upright bike":
    line("M35 79H45M76 79H86", FRAME, 4.6) + tube("M42 77L46 70M80 77L78 70", 5) + line("M50 62L41 37", DARK, 6) + pad("M32 34.5Q41 31.5 52 34.5", 6) + tube("M76 48L70.5 30", 5.5) +
    shape("M38 70Q37 60 45 57L72 45Q80 42 82 50L85 68Q86 75 79 75H46Q39 75 38 70Z", DARK) + arm("M55 63L63 55M55 63L47 71", 3) + line("M59 54H67M42.5 71.5H52", PANEL, 3) + disc(55, 63, 4.6, FRAME) + disc(55, 63, 1.8, DARK) +
    line("M63 30L81 28", FRAME, 6) + screen(77.5, 4, 15, 22, 16) + grip("M58 30L67.5 29.6Q71 29.3 71.8 26L75 12", 3.6),
  "air bike":
    line("M27.5 78.5H36M75.5 78.5H84", FRAME, 5) + far("M36 74H76", 3.4) + far("M75 56L80.5 19Q81 13.5 76.5 12.5", 3.4) + grip("M79 7.5L75.5 17", 3.6) + tube("M33 76L42 64", 4) + tube("M49 58L43.5 36", 5) + tube("M35 36H49", 3.6) + pad("M35 31.5Q42 28.5 51 31.5", 6) +
    disc(75, 54, 17.4, FRAME) + disc(75, 54, 15.6, PANEL) + shape("M80.1 53.2L90.2 53.6L89.6 58.1L80.1 54.8ZM79.9 55.9L88.4 61.3L85.7 64.8L79 57.3ZM78.3 58L82.9 67L78.8 68.7L76.9 58.9ZM75.8 59.1L75.4 69.2L70.9 68.6L74.2 59.1ZM73.1 58.9L67.7 67.4L64.2 64.7L71.7 58ZM71 57.3L62 61.9L60.3 57.8L70.1 55.9ZM69.9 54.8L59.8 54.4L60.4 49.9L69.9 53.2ZM70.1 52.1L61.6 46.7L64.3 43.2L71 50.7ZM71.7 50L67.1 41L71.2 39.3L73.1 49.1ZM74.2 48.9L74.6 38.8L79.1 39.4L75.8 48.9ZM76.9 49.1L82.3 40.6L85.8 43.3L78.3 50ZM79 50.7L88 46.1L89.7 50.2L79.9 52.1Z", FAR) + disc(75, 54, 4.6, DARK) + tube("M79 78L67.5 38.5L64.5 27L70 17", 5) + screen(66.5, 4.5, 10, 17, 28) +
    shape("M41 64.5Q41 56.5 49 56.5L66 52.5L69 57L56 71Q53 73 49 73Q41 72.5 41 64.5Z", DARK) + disc(49, 64.8, 4.6, FRAME) + grip("M49 64.8L52.5 58", 2.8) + line("M48 57.5H57", PANEL, 3) +
    arm("M73 57L61.5 21.5Q60.5 18 57 18H54", 3.8) + disc(73, 57, 3.4, FRAME) + disc(73, 57, 1.5, DARK) + grip("M55.5 12.5L53.5 20Q53 24.5 57 24.5H60", 3.6),
  "recumbent bike":
    line("M27 78.5H35M89 78.5H97", FRAME, 4.8) + tube("M33 75H92", 4) + shape("M23.5 52.5L56 57.5Q51 61.5 51.5 66V75H40Q30 71 27 62Z", DARK) + tube("M32.2 51L34.4 37", 4.4) + tube("M23 51.5L56 56.5", 5) + shape("M33 46H50L51.5 54.5L35 52.5Z", FAR) +
    tube("M82 48V22", 5) + shape("M66 75Q63.5 63 70 54L79 44.5H85L91.5 58L90 75Z", DARK) + line("M70 62Q83 63 86 73", FAR, 2.4) + tube("M83 57.5L89 51.5", 3) + disc(83, 57.5, 2.6, FRAME) + line("M84 50.5H94", PANEL, 3.2) +
    pad("M30 16.5L34.6 38", 8.5) + pad("M41 45.5Q46 43.5 53 45.5", 6) + grip("M29 48Q28 52.5 34 51.5L49 47.5", 3.6) + disc(49, 47.5, 1.9, FRAME) +
    grip("M78 25Q68.5 28.5 68 21L69 11.5", 3.4) + grip("M85 26.5Q95.5 28.5 95 20.5L93.8 13", 3.4) + screen(72.5, 4, 18, 20, 8),
  "arm bike":
    floor3 + mirror(slab3(DARK, PAD, 4, [0, 3, 0], [26, 75, 16], [96, 75, 16], [96, 75, -16], [26, 75, -16]) + seat3(52, 92, 71, -6, 6, 4) + tube3(6, [44, 74, 0], [41, 46, 0]) +
    arm3(3.4, [33, 23, -6], [36, 37, -8]) + grip3([36, 37, -8], [36, 37, -20]) + slab3(PANEL, FAR, 5, [0, 0, -5], [29, 20, 3], [37, 18, 3], [44, 52, 3], [36, 55, 3]) + screen3([48, 45, 0], 9, 12) +
    joint3([33, 23, 4], "xy", 4.2) + arm3(3.8, [33, 23, 7], [36, 37, 8]) + grip3([36, 37, 8], [36, 37, 21])),
  elliptical:
    grip("M12 79H38M88 79H107", 3.6) + tube("M26 78H98", 4) + far("M87 42L76 60", 2.4) + far("M88 43Q82 36 80.5 28Q79 19 81.5 11", 3.6) + grip("M79.9 22Q79.4 17 81.7 10", 4) + tube("M97 78L89 40", 8) + tube("M89 40L92 18", 4) + disc(28, 57, 19, DARK) + disc(28, 57, 14, PANEL) + disc(28, 57, 3.6, DARK) +
    far("M23 47.5L76 60", 3.4) + grip("M41 49.5L59 53.8", 4.6) + tube("M33 67L82 71", 4) + grip("M55 66L75 67.8", 5) + tube("M88 42L82 71", 2.4) + arm("M88 42Q78 39 73.5 30Q68.5 21 71 11", 3.8) + joint(88, 42, 3.6) + grip("M70.6 22Q69 16.5 71.2 9.5", 4.4) + screen(86, 4, 18, 15, 10),
  "front-drive elliptical":
    far("M84 66L24 77", 4) + tube("M88 70L16 78", 5) + grip("M12 78.5H20", 4.4) + far("M80 50Q72 44 69.5 34L68.6 23", 3.2) + line("M68.6 23Q67 15 72.2 10.6Q76.6 7.4 78.6 9.4Q78 15 75.2 19.6Q72.6 23.6 68.6 23Z", DARK, 2.8) + shape("M74 78L70 56Q70 46 78 41L90 33Q108 31 111 52L112 70Q112 78 104 78Z", DARK) + line("M90 40Q104 41 105.5 62", FAR, 2) +
    far("M76 60L44 62", 3.4) + grip("M38 61.5L56 58", 4.8) + tube("M80 68L36 70", 4) + grip("M26 71L47 66.5", 5.2) + tube("M88 38L84 26", 5.5) + screen(81, 7, 19, 18, 12) + arm("M80 54Q62 47 57 33L54.4 24", 3.6) + line("M54.4 24Q52.8 16 58 11.6Q62.4 8.4 64.4 10.4Q63.8 16 61 20.6Q58.4 24.6 54.4 24Z", DARK, 3) + joint(80, 54, 5),
  "elliptical with side rails":
    grip("M14 77H28", 4.6) + tube("M88 77H104", 4) + far("M78 38L80 57L58 51", 3.2) + grip("M50 49.5L68 48", 4.6) + shape("M28 63H88V78H41Q26 78 24 67Q24 63 28 63Z", DARK) + tube("M30 63H86", 2.4) + far("M76 36Q71 28 71 20", 3.4) + grip("M71 22L70.6 9M71 21Q64.5 19.5 65 13Q65.6 6.4 71.5 4.6", 3) + tube("M84 64L77 32", 8) + tube("M95 64V77", 4) + joint(95, 62, 6) +
    tube("M95 66L44 60", 4) + grip("M32 60L53 58.3", 5.6) + tube("M71 38L66 62", 3.2) + shape("M63 33Q63 29 68 29H85Q90 29 90 34V39H67Q63 39 63 33Z", DARK) + tube("M80 30L82 24", 5) + screen(74, 7, 19, 17, 10) + arm("M71 37Q59 32 57 21", 3.8) + grip("M57.4 23L55.6 9M57 21.5Q49.5 19.5 50 13Q50.8 6 57.4 4.4", 3.4) + joint(71, 36.5, 3.4),
  "lateral elliptical":
    grip("M44 79H76", 4) + tube("M60 48V22", 5) + tube("M47 54Q39 48 41.4 25M73 54Q81 48 78.6 25", 3.6) + grip("M41.4 25Q38.6 19 39.6 13Q40.8 7.4 46 7Q47.4 12 46.4 17.5Q45.4 23 41.4 25ZM78.6 25Q81.4 19 80.4 13Q79.2 7.4 74 7Q72.6 12 73.6 17.5Q74.6 23 78.6 25Z", 3) + shape("M43 78L46 54Q47 46 54 46H66Q73 46 74 54L77 78Z", PANEL) +
    shape("M49 57Q49 52 53 52H67Q71 52 71 57V63H49Z", DARK) + arm("M49 69L40 71M71 69L80 71", 3.6) + shape("M31 71Q30 67 34 66.5L43 65.5Q47 65.5 47 69Q47 72.5 43 73.5L36 75Q32 75.5 31 71ZM89 71Q90 67 86 66.5L77 65.5Q73 65.5 73 69Q73 72.5 77 73.5L84 75Q88 75.5 89 71Z", DARK) +
    grip("M53 36H48.5V28M67 36H71.5V28", 2.8) + tube("M53 36H67", 2.8) + screen(51, 7, 18, 17),
  "max trainer":
    grip("M32 79H42M78 79H88", 3.6) + tube("M36 78L62 70", 4) + tube("M60 78H84", 4) + far("M70 41L62 37M58 41L64 33Q67 28 65 21", 3.4) + grip("M58 41L52.5 46M65.4 25Q64.6 18 69 11.5", 3.4) + disc(76, 58, 13, DARK) + disc(76, 58, 9.4, MOVING) + disc(76, 58, 7.2, DARK) + shape("M56 78L59 46Q58 31 67 29Q76 28 78 38L80 56L76 78Z", DARK) + tube("M71 31L76 20", 4) +
    far("M66 50L44 56", 3.4) + line("M35 56L49 50.5", PAD, 4.8) + tube("M64 58L42 66", 4) + grip("M32 67.5L47 62", 5) + screen(71, 5, 16, 16, 10) + arm("M68 44L52 38M45 43L51.5 37.5Q55 33 53.5 26L52.6 20", 3.6) + grip("M46 42.2L38 48.5M53 23Q51.4 14.5 56 7.5", 4),
  "stair climber":
    shape("M33 78V68.5H43V60H53V51.5H63V43H76V78Z", DARK) + line("M33 68H43.5M43 59.5H53.5M53 51H63.5M63 42.5H73.5", FAR, 2.8) + shape("M38 78L73 46V38Q73 33 78 33H84Q89 33 89 38V78Z", PANEL) + shape("M53 78L76 57H89V78Z", FRAME) +
    tube("M83 34L82 16", 4.5) + grip("M81 23H69Q66 23 64 25L42 47.5Q40 49.5 40 52.5V66", 3.6) + screen(71, 3, 20, 14, 8),
  "vertical climber":
    floor3 + mirror(tube3(4.4, [54, 46, 0], [24, 78, 0]) + tube3(4, [24, 78, -8], [24, 78, 8]) + slab3(DARK, PAD, 3, [0, 2, 0], [54, 76, 17], [88, 76, 17], [88, 76, -17], [54, 76, -17], [46, 76, 0]) +
    bend3(FAR, 3.2, [84, 75, -14], [83, 45, -14], [68, 43, -10], [50, 42, -5]) + slab3(DARK, PAD, 2, [0, 2, 0], [55, 57, -3], [66, 56, -3], [66, 56, -13], [55, 57, -13]) + grip3([50, 31, -2], [50, 31, -15]) +
    line3(DARK, 7, [64, 75, 0], [45, 11, 0]) + line3(FRAME, 2, [60, 63, 2], [52, 35, 2]) + screen3([49.5, 17, 3], 10, 14) + grip3([54, 40, 3], [54, 40, 16]) + slab3(DARK, PAD, 2, [0, 2, 0], [60, 69, 13], [71, 68, 13], [71, 68, 3], [60, 69, 3]) +
    bend3(FRAME, 3.6, [84, 75, 14], [83, 45, 14], [68, 43, 10], [53, 42, 6])),
  "rowing machine":
    floor3 + mirror(tube3(4, [12, 78, -12], [12, 78, 12]) + tube3(6.4, [18, 48, 0], [12, 77, 0]) + times(4, (i) => flat3("xy", [17, 42, -5 + i * 3], disc(0, 0, 11.5, i < 3 ? FAR : PANEL))) + flat3("xy", [17, 42, 4], disc(0, 0, 4, FRAME) + disc(0, 0, 1.8, DARK)) +
    line3(DARK, 4, [20, 37, 0], [45, 27, 0]) + screen3([47, 23, 0], 12, 11) + tube3(6, [22, 47, 0], [48, 60, 0]) + cable3([24, 44, 0], [38, 50, 0]) + line3(DARK, 3.6, [38, 50, -12], [38, 50, 12]) + arm3(3.6, [38, 50, -4], [38, 50, 4]) +
    slab3(DARK, DARK, 2, [2, 1, 0], [48.4, 63, -4], [54, 51, -4], [54, 51, -10], [48.4, 63, -10]) + slab3(FRAME, FAR, 2, [0, 0, -5], [46, 58, 2.5], [106, 60, 2.5], [106, 64, 2.5], [46, 63, 2.5]) + tube3(4, [104, 78, -6], [104, 78, 6]) + tube3(5.4, [103, 64, 0], [104, 77, 0]) +
    seat3(63, 76, 54, -7, 7, 3.5) + slab3(DARK, PAD, 2, [2, 1, 0], [47, 66, 10], [54, 51, 10], [54, 51, 4], [47, 66, 4])),
  "rowing machine with a screen":
    floor3 + mirror(grip3([27, 78, 0], [27, 78, -17]) + slab3(DARK, PAD, 5, [0, 0, -9], [16, 47, 4.5], [25, 45, 4.5], [46, 69, 4.5], [30, 75, 4.5]) + grip3([27, 78, 5], [27, 78, 18]) + tube3(4, [19, 45, 0], [23, 37, 0]) + screen3([25, 28, 0], 24, 16) +
    bend3(DARK, 3.6, [40, 57, -14], [35, 53, -10], [35, 53, 10], [40, 57, 14]) + arm3(3.6, [35, 53, -4], [35, 53, 4]) + slab3(DARK, DARK, 2, [2, 1, 0], [47.4, 68, -4], [53, 56, -4], [53, 56, -10], [47.4, 68, -10]) +
    slab3(FRAME, FAR, 2, [0, 0, -6], [44, 65, 3], [102, 61, 3], [102, 65, 3], [44, 69.5, 3]) + line(path3([[100, 63, 0], [115, 79, 0], [104, 79, 0]]) + "Z", FRAME, 3.4) + seat3(62, 76, 56.8, -7, 7, 3.5) + slab3(DARK, PAD, 2, [2, 1, 0], [46, 71, 10], [53, 56, 10], [53, 56, 4], [46, 71, 4])),
  "ski machine":
    shape("M45 80L49 75H71L75 80Z", DARK) + tube("M52 76Q48.5 55 56 50M68 76Q71.5 55 64 50", 2.8) + line("M60 64V44", FRAME, 5.6) + tube("M60 48L52 7M60 48L68 7", 3.8) + grip("M50 5H70", 3.6) + disc(60, 64, 9.6, FRAME) + disc(60, 64, 7.6, DARK) + disc(60, 64, 2.4, FRAME) +
    arm("M50.5 7L48.5 17M69.5 7L71.5 17", 3.6) + screen(54.5, 37, 11, 10),
  // Legs
  "leg press":
    floor3 + move(10, tower3(31, 14, -26) + tube3(4, [35, 77, -24], [35, 77, 0]) + tube3(5, [16, 78, 0], [92, 78, 0]) + tube3(4.4, [16, 78, -14], [16, 78, 14]) + tube3(4.4, [92, 78, -12], [92, 78, 12]) +
    tube3(4.4, [16, 77, -10], [10, 58, -10]) + tube3(4.4, [16, 77, 10], [10, 58, 10]) + slab3(DARK, PAD, 4, [-3, 0, 0], [8, 24, -15], [15, 70, -15], [15, 70, 15], [8, 24, 15]) + times(8, (i) => line3(FRAME, 0.9, [9 + i * 0.8, 29.5 + i * 5.2, -13], [9 + i * 0.8, 29.5 + i * 5.2, 13])) +
    tube3(5.4, [70, 77, 0], [70, 64, 0]) + tube3(4, [74, 66, 0], [92, 36, 0]) + tube3(3.4, [90, 30, 0], [94, 14, 0]) + seat3(58, 74, 57, -9, 9) + behind3(79, 54.5, 90.2, 26, -9, 9) + behind3(92.8, 16.8, 94.3, 11.5, -6, 6) + bend3(DARK, 3.6, [82, 62, 8], [82, 66, 15], [66, 66, 15]) + cap3([66, 66, 15]), 2),
  "leg press with a screen":
    floor3 + tube3(3.6, [77.2, 49.3, -14.3], [54.1, 44.9, -14.3], [54.1, 22.9, -14.3]) + arm3(2.8, [38.2, 72.4, -8.8], [49.7, 41.6, -8.8]) + tube3(3.8, [14.5, 79, -11], [14.5, 79, 13.2]) + tube3(3.8, [50.8, 79, -11], [50.8, 79, 13.2]) + face3(FRAME, [53.6, 57, 6.6], [53.6, 57, -5.5], [53.6, 74.6, -5.5], [53.6, 74.6, 6.6]) + face3(PANEL, [11.8, 43.8, 6.6], [11.8, 43.8, -5.5], [31, 43.8, -5.5], [31, 43.8, 6.6]) +
    face3(FRAME, [31, 43.8, 6.6], [31, 43.8, -5.5], [53.6, 55.9, -5.5], [53.6, 55.9, 6.6]) + face3(PANEL, [43.1, 51, 5], [43.1, 51, -3.9], [52.5, 55.9, -3.9], [52.5, 55.9, 5]) + face3(FAR, [11.8, 46, 6.6], [31, 46, 6.6], [53.6, 58.1, 6.6], [53.6, 74.6, 6.6], [11.8, 74.6, 6.6]) + screen3([61.8, 18.5, -14.3], 21, 15) +
    slab3(DARK, PAD, 3, [-2.8, 0, 0], [53, 24.5, 8.8], [53, 24.5, -7.7], [54.7, 41.6, -7.7], [54.7, 41.6, 8.8]) + flat3("zy", [54.1, 33, 0.6], box(-7, -6, 6, 12, PANEL, 2.4) + box(1, -6, 6, 12, PANEL, 2.4)) + line3(DARK, 2.6, [51.4, 26.2, 9.9], [42, 41.6, 9.9], [51.9, 41.6, 9.9]) + arm3(3, [42, 41.6, 10.5], [38.2, 71.3, 10.5], [50.8, 41.6, 10.5]) + joint3([38.2, 71.3, 10.5], "xy", 3.6) +
    tube3(4.4, [56.3, 64.7, 0], [95.9, 64.7, 0]) + tube3(4.4, [56.3, 74.6, 0], [95.9, 74.6, 0]) + tube3(5, [77.2, 77.9, 0], [77.2, 59.2, 0]) + seat3(67.3, 81.6, 54.2, -7.7, 7.7) + behind3(86, 54.8, 108, 27.3, -7.7, 7.7) + tube3(5, [95.9, 77.9, 0], [95.9, 47.1, 0]) + bend3(DARK, 3.4, [85, 59, 7], [86, 63, 13.5], [72, 63, 13.5]) + cap3([72, 63, 13.5]),
  "angled leg press":
    floor3 + weight3([22, 44, -14]) + weight3([24, 65, -14]) + far3(4.4, [20, 78, -12], [20, 26, -11]) + tube3(4, [20, 78, -12], [66, 78, -12]) + tube3(4, [64, 76, -10], [20, 24, -10]) + tube3(4, [20, 24, -10], [20, 24, 10]) + tube3(4, [20, 78, -12], [20, 78, 12]) + arm3(5, [29, 36, -10], [44, 54, -10]) + tube3(4, [64, 76, 10], [20, 24, 10]) + arm3(5, [29, 36, 10], [44, 54, 10]) +
    line3(FAR, 3.2, [40, 26, -25], [40, 26, 25]) + slab3(DARK, PAD, 4, [-3, -1, 0], [51, 21, -13], [51, 21, 13], [39, 44, 13], [39, 44, -13]) + tube3(4.6, [20, 78, 12], [20, 26, 11]) + weight3([22, 44, 19]) + weight3([24, 65, 19]) + tube3(4.4, [28, 78, 12], [66, 78, 12]) + tube3(4.6, [66, 78, 0], [102, 78, 0]) + tube3(4.4, [96, 78, 0], [96, 66, 0]) +
    grip3([80, 73, -14], [70, 60, -14]) + pad3([-3, 3, 0], [59.5, 55, 9], [59.5, 55, -9], [70, 67.4, -9], [70, 67.4, 9]) + pad3([1, 4, 0], [78.5, 71.5, -9], [107.5, 60.9, -9], [107.5, 60.9, 9], [78.5, 71.5, 9]) + grip3([77, 77, 16], [66, 65, 16]),
  "plate-loaded leg press":
    floor3 + far3(4.4, [16, 78, -16], [16, 18, -16]) + far3(4.4, [42, 78, -16], [42, 18, -16]) + tube3(4.4, [16, 18, -16], [42, 18, -16]) + weight3([36, 46, -18], 9, "xy", 3) + tube3(4.4, [16, 78, -16], [16, 78, 16]) + tube3(4.4, [42, 78, -16], [42, 78, 16]) + tube3(4.4, [42, 18, -16], [42, 18, 16]) + tube3(4.4, [16, 18, -16], [16, 18, 16]) + tube3(4.4, [16, 78, 16], [42, 78, 16]) +
    arm3(4.6, [32, 19, -8], [42, 50, -8]) + arm3(4.6, [32, 19, 8], [42, 50, 8]) + slab3(DARK, PAD, 3, [-3, 1, 0], [52, 38, -16], [52, 38, -5], [46, 60, -5], [46, 60, -16]) + slab3(DARK, PAD, 3, [-3, 1, 0], [52, 38, 5], [52, 38, 16], [46, 60, 16], [46, 60, 5]) + tube3(4.8, [16, 78, 16], [16, 18, 16]) + tube3(4.8, [42, 78, 16], [42, 18, 16]) + tube3(4.8, [16, 18, 16], [42, 18, 16]) +
    weight3([32, 46, 24]) + weight3([24, 67, 22], 8) + tube3(5, [42, 78, 0], [100, 78, 0]) + tube3(4.6, [100, 78, -14], [100, 78, 14]) + tube3(5, [82, 78, 0], [80, 64, 0]) + pad3([0, 4, 0], [66, 57, -9], [84, 60.6, -9], [84, 60.6, 9], [66, 57, 9]) + behind3(89, 59, 104, 28, -9, 9) + bend3(DARK, 3.6, [87, 64, 8], [88, 69, 15], [73, 66, 15]) + cap3([73, 66, 15]),
  "leg extension":
    floor3 + move(16, beside3(2, 18, 8) + tube3(4.4, [15, 50, -17], [61, 50, -17]) + tube3(4, [15, 73, -19], [50, 74, -12]) + tube3(4.6, [61, 78, -18], [61, 40, -15]) + tube3(4.4, [47, 78, -18], [47, 78, 20]) + tube3(4.4, [73, 78, -18], [73, 78, 20]) + tube3(4, [47, 78, 10], [73, 78, 10]) + tube3(4.4, [51, 78, -4], [51, 56, 2]) + tube3(4.4, [70, 78, -4], [70, 56, 2]) +
    back3(51, 71, 18, 47, -8, 8) + bend3(DARK, 3.6, [70, 57, -8], [84, 60, -8], [84, 60, 8]) + cap3([84, 60, 8]) + seat3(50, 72, 53, -4, 20) + arm3(4.4, [45, 56, 22], [45, 71, 29], [51, 71, 29]) + flat3("zy", [44, 54, 20], disc(0, 0, 7.5, MOVING) + disc(0, 0, 2.6, DARK)) + roller3([50, 72, 29], [74, 72, 29], 5.2)),
  "leg extension with a screen":
    floor3 + smartSide3(38, 33.6, 21.8) + tube3(4.4, [82, 76.8, 2.2], [82, 76.8, -22]) + tube3(4.4, [51.2, 76.8, 2.2], [82, 76.8, 2.2]) + tube3(4.6, [66.6, 76.8, 2.2], [66.6, 60.3, 2.2]) +
    arm3(4, [51.2, 53.7, -13.2], [44.6, 70.2, -12.1]) + joint3([51.2, 53.7, -12.1], "xy", 4.2) + roller3([44.6, 70.2, -9.9], [44.6, 70.2, 13.2], 4.4) + tube3(3.6, [66, 61.2, 2.2], [78.7, 68, 2.2]) + pad3([0, 3.9, 0], [52.3, 51.5, -6.6], [71, 55.9, -6.6], [71, 55.9, 11], [52.3, 51.5, 11]) +
    behind3(75.4, 53.7, 88.6, 28.4, -6.6, 11) + tube3(4.4, [76.5, 66.3, 2.2], [90.8, 33.9, 2.2]) + bend3(DARK, 3.4, [75, 60, 9], [77, 65, 15.4], [64, 62.5, 15.4]) + cap3([64, 62.5, 15.4]),
  "plate-loaded leg extension":
    floor3 + weight3([38, 62, -20], 8.5) + tube3(4.4, [34, 78, -14], [94, 78, -14]) + tube3(4.4, [94, 78, -14], [94, 78, 14]) + far3(4.6, [44, 78, -14], [51, 53, -14]) + arm3(4.4, [51, 54, -12], [44, 71, -12]) + roller3([44, 71, -12], [44, 71, -2], 4.6) + arm3(4, [51, 54, -14], [50, 44, -14]) + slab3(DARK, PAD, 3, [0, 5, 0], [47, 38, -18], [54, 38, -18], [54, 38, -10], [47, 38, -10]) + roller3([44, 71, 2], [44, 71, 12], 4.6) + tube3(4.6, [72, 78, 0], [72, 57, 0]) + tube3(4.4, [94, 78, 0], [86, 57, 0]) +
    seat3(60, 80, 52, -10, 10) + behind3(84.7, 50, 95, 18, -9, 9) + tube3(4.4, [34, 78, 15], [94, 78, 15]) + arm3(4.4, [51, 54, 14], [44, 71, 14]) + tube3(4.8, [44, 78, 16], [51, 53, 16]) + arm3(4, [51, 54, 16], [50, 44, 16]) + joint3([51, 54, 17], "xy", 4) + slab3(DARK, PAD, 3, [0, 5, 0], [47, 38, 12], [54, 38, 12], [54, 38, 20], [47, 38, 20]) + arm3(4, [51, 54, 17], [36, 60, 18]) + weight3([34, 60, 25], 8.5) + bend3(DARK, 3.6, [70, 57, 8], [70, 62, 15], [85, 62, 15]) + cap3([85, 62, 15]),
  "seated leg curl":
    floor3 + move(13, beside3(2, 18, 8) + tube3(4.4, [15, 50, -17], [63, 50, -17]) + tube3(4, [15, 73, -19], [52, 74, -12]) + tube3(4.6, [63, 78, -18], [63, 40, -15]) + tube3(4.4, [49, 78, -18], [49, 78, 18]) + tube3(4.4, [75, 78, -18], [75, 78, 18]) + tube3(4, [49, 78, 8], [75, 78, 8]) + tube3(4.4, [53, 78, -4], [53, 57, 2]) + tube3(4.4, [72, 78, -4], [72, 57, 2]) +
    back3(53, 73, 18, 47, -8, 8) + flat3("zy", [45, 54, 10], disc(0, 0, 7.5, MOVING) + disc(0, 0, 2.6, DARK)) + tube3(4, [47, 77, 6], [47, 40, 10], [55, 40, 12]) + seat3(52, 74, 54, -4, 20) + slab3(FRAME, DARK, 5, [0, 4, 0], [54, 42, 7], [72, 42, 7], [72, 42, 18], [54, 42, 18]) + grip3([58, 41, 12], [58, 32, 15]) + grip3([68, 41, 12], [68, 32, 15]) + arm3(4.4, [47, 55, 14], [47, 56, 47], [53, 56, 47]) + roller3([52, 56, 48], [74, 56, 48], 5.2)),
  "seated leg curl with a screen":
    floor3 + smartSide3(36, 31.6, 19.6) + tube3(4.4, [82.2, 76.8, 2.2], [82.2, 76.8, -22]) + tube3(4.4, [49.2, 76.8, 2.2], [82.2, 76.8, 2.2]) + tube3(4.6, [66.8, 76.8, 2.2], [66.8, 60.3, 2.2]) +
    arm3(4, [49.2, 52.6, -13.2], [34.9, 51.5, -12.1]) + joint3([49.2, 52.6, -12.1], "xy", 4.2) + roller3([34.9, 51.5, -9.9], [34.9, 51.5, 13.2], 4.4) + tube3(3.6, [66, 61.2, 2.2], [78.9, 68, 2.2]) + pad3([0, 3.9, 0], [52.5, 51.5, -6.6], [71.2, 55.9, -6.6], [71.2, 55.9, 11], [52.5, 51.5, 11]) +
    tube3(4, [65.7, 37.2, -13.2], [55.8, 41, -13.2], [51.4, 32.8, -13.2]) + line3(DARK, 3.2, [51.4, 32.8, -12.1], [51.4, 32.8, 12.1]) + cap3([51.4, 32.8, 12.1], 1.9) + roller3([55.8, 41.6, -11], [55.8, 41.6, 12.1], 4.4) +
    behind3(75.6, 53.7, 88.8, 28.4, -6.6, 11) + tube3(4.4, [76.7, 66.3, 2.2], [91, 33.9, 2.2]) + bend3(DARK, 3.4, [75, 60, 9], [77, 65, 15.4], [64, 62.5, 15.4]) + cap3([64, 62.5, 15.4]),
  "plate-loaded leg curl":
    floor3 + weight3([46, 66, -20], 8.5) + tube3(4.4, [34, 78, -14], [94, 78, -14]) + tube3(4.4, [94, 78, -14], [94, 78, 14]) + far3(4.6, [48, 78, -15], [54, 40, -15]) + arm3(4.4, [54, 54, -13], [32, 51, -13]) + roller3([32, 50, -13], [32, 50, -2], 4.8) + roller3([32, 50, 2], [32, 50, 12], 4.8) + tube3(4.6, [74, 78, 0], [74, 58, 0]) + tube3(4.4, [94, 78, 0], [88, 58, 0]) + seat3(62, 82, 54, -10, 10) +
    roller3([63, 45, -12], [63, 45, -2], 4.4) + roller3([63, 45, 2], [63, 45, 12], 4.4) + tube3(5, [56, 39, -15], [56, 39, 15]) + tube3(3.4, [56, 39, 0], [68, 37, 0]) + grip3([66, 37, 0], [66, 23, 0]) + behind3(86.7, 52, 97, 20, -9, 9) + tube3(4.4, [34, 78, 15], [94, 78, 15]) + arm3(4.4, [54, 54, 14], [32, 51, 14]) + tube3(4.8, [48, 78, 16], [54, 40, 16]) + joint3([53, 54, 17], "xy", 4) + weight3([44, 66, 25], 8.5) + bend3(DARK, 3.6, [73, 59, 8], [73, 64, 15], [88, 64, 15]) + cap3([88, 64, 15]),
  "lying leg curl":
    floor3 + move(4, tower3(46, 19, -25, 30, 14) + tube3(4.6, [24, 78, -18], [24, 78, 12]) + tube3(4.6, [84, 78, -20], [84, 78, 12]) + tube3(4.6, [24, 78, 0], [84, 78, 0]) + tube3(4.8, [36, 78, 0], [36, 60, 0]) + tube3(4.8, [72, 78, 0], [72, 60, 0]) +
    arm3(4.4, [32, 58, -15], [5.5, 60, -15]) + roller3([5.5, 58.5, -11], [5.5, 58.5, 12], 5) +
    tube3(3.4, [78, 72, 0], [92, 68, 0]) + slab3(PAD, DARK, 3, [0, 3, 0], [85, 64, -17], [98, 64, -17], [98, 64, -9], [85, 64, -9]) + bend3(FRAME, 3.2, [96, 68, -13], [103, 68, -13], [103, 62, -13]) + grip3([103, 63, -13], [104, 50, -13]) +
    pad3([0, 4, 0], [52, 49, -10], [52, 49, 10], [82, 57, 10], [82, 57, -10]) + pad3([0, 4, 0], [29, 54, -10], [29, 54, 10], [50, 46, 10], [50, 46, -10]) + slab3(PAD, DARK, 3, [0, 3, 0], [85, 64, 9], [98, 64, 9], [98, 64, 17], [85, 64, 17]) + bend3(FRAME, 3.2, [96, 68, 13], [103, 68, 13], [103, 62, 13]) + grip3([103, 63, 13], [104, 50, 13])),
  "kneeling leg curl":
    floor3 + mirror(move(9, weight3([38, 66, -16], 7.5, "zy") + tube3(4.4, [41, 78, -26], [41, 78, 30]) + tube3(4.4, [79, 78, -26], [79, 78, 30]) + tube3(4.4, [41, 78, -26], [79, 78, -26]) + far3(4.4, [41, 78, -10], [41, 52, -4]) + far3(4.4, [79, 78, -10], [79, 52, -4]) + arm3(4.2, [41, 52, -4], [41, 72, -18]) + roller3([44, 70, -18], [58, 70, -18], 4) + roller3([62, 70, -18], [76, 70, -18], 4) + arm3(4.2, [79, 52, -4], [79, 72, -18]) + weight3([88, 64, -14], 7.5, "zy") +
    seat3(45, 55, 57, -12, -3, 3) + seat3(65, 75, 57, -12, -3, 3) + back3(45, 55, 37, 53, 2, -2, 3.5) + back3(65, 75, 37, 53, 2, -2, 3.5) + tube3(4.4, [41, 54, 3], [79, 54, 3]) + tube3(3.4, [50, 54, 3], [50, 42, 5]) + tube3(3.4, [70, 54, 3], [70, 42, 5]) + weight3([38, 53.5, 27], 7.8, "zy") + weight3([38, 69.7, 27], 7.8, "zy") +
    tube3(4.6, [41, 78, 30], [41, 42, 28]) + tube3(4.4, [41, 72, 30], [79, 72, 30]) + tube3(4.4, [56, 36, 18], [41, 52, 28]) + tube3(4.4, [64, 36, 18], [79, 52, 28]) + pad3([0, 6, 0], [45, 27, 12], [75, 27, 12], [75, 27, 23], [45, 27, 23]) + tube3(4.6, [79, 78, 30], [79, 42, 28]) +
    bend3(DARK, 3.6, [53, 35, 22], [53, 34, 34], [53, 13, 34]) + cap3([53, 12.5, 34]) + bend3(DARK, 3.6, [67, 35, 22], [67, 34, 34], [67, 13, 34]) + cap3([67, 12.5, 34]) + weight3([88, 53.5, 27], 7.8, "zy") + weight3([88, 69.7, 27], 7.8, "zy"))),
  "hack squat":
    floor3 + move(-15, weight3([48, 46, -36], 8.5, "zy") + tube3(4.4, [58, 78, -38], [58, 24, -38]) + tube3(4.4, [84, 78, -38], [84, 24, -38]) + tube3(4.4, [58, 78, -38], [58, 78, 18]) + tube3(4.4, [84, 78, -38], [84, 78, 18]) + tube3(4, [58, 24, -38], [84, 24, -38]) + tube3(4.4, [60, 75, 2], [60, 25, -38]) + tube3(4.4, [82, 75, 2], [82, 25, -38]) + arm3(5, [60, 62, -8], [60, 33, -30]) + arm3(5, [82, 62, -8], [82, 33, -30]) + line3(FAR, 3.4, [45, 33.5, -24], [97, 33.5, -24]) + arm3(5, [58, 33, -24], [58, 22, -19]) + arm3(5, [84, 33, -24], [84, 22, -19]) +
    pad3([0, 2.5, -3], [62, 47, -13], [80, 47, -13], [80, 64, 0], [62, 64, 0]) + pad3([0, 2.5, -3], [64.5, 36.4, -21.2], [77.5, 36.4, -21.2], [77.5, 40.9, -17.7], [64.5, 40.9, -17.7]) + grip3([89, 18, -21], [103, 15, -15]) + grip3([54, 18, -21], [40, 15, -15]) + pad3([0, -2, -7], [55.5, 16, -15], [62.5, 16, -15], [62.5, 25.4, -12], [55.5, 25.4, -12]) + pad3([0, -2, -7], [79.5, 16, -15], [86.5, 16, -15], [86.5, 25.4, -12], [79.5, 25.4, -12]) +
    tube3(4.4, [60, 78, 28], [60, 72, 28]) + tube3(4.4, [84, 78, 28], [84, 72, 28]) + slab3(DARK, PAD, 4, [0, 3, 0], [56, 73, 6], [88, 73, 6], [88, 69, 32], [56, 69, 32]) + weight3([94, 47, -36], 8.5, "zy") + weight3([94, 66, -36], 8.5, "zy"), -0.5),
  "V-squat":
    floor3 + move(-12, weight3([45, 57, -26], 8.5, "zy") + tube3(4.4, [58, 78, -38], [58, 46, -38]) + tube3(4.4, [84, 78, -38], [84, 46, -38]) + tube3(4.4, [58, 47, -38], [84, 47, -38]) + tube3(4.4, [60, 78, -38], [60, 78, 28]) + tube3(4.4, [82, 78, -38], [82, 78, 28]) + arm3(4.6, [60, 49, -38], [60, 66, -10]) + arm3(4.6, [82, 49, -38], [82, 66, -10]) + arm3(4.6, [60, 66, -10], [82, 66, -10]) + arm3(5, [71, 66, -10], [71, 22, -12]) + line3(FAR, 3.2, [46, 57, -26], [60, 57, -26]) + line3(FAR, 3.2, [82, 57, -26], [96, 57, -26]) +
    arm3(4, [46, 20, -10], [96, 20, -10]) + grip3([46, 20, -10], [46, 20, 2]) + back3(63.2, 79, 10, 33.5, -7) + back3(63, 79, 41.5, 57.5, -6) + roller3([53, 26, -8], [53, 26, 7], 4.4) + arm3(3.4, [52, 21.8, -10], [52, 21.8, 5]) + roller3([87, 26, -8], [87, 26, 7], 4.4) + arm3(3.4, [86, 21.8, -10], [86, 21.8, 5]) + grip3([96, 20, -10], [96, 20, 2]) +
    tube3(4.4, [58, 78, 30], [58, 71, 30]) + tube3(4.4, [86, 78, 30], [86, 71, 30]) + slab3(DARK, PAD, 4, [0, 3, 0], [54, 72, 6], [90, 72, 6], [90, 68, 33], [54, 68, 33]) + weight3([97, 57, -26], 8.5, "zy"), -1),
  "belt squat":
    floor3 + move(-12, weight3([50, 48, -30], 8.5, "zy") + tube3(4.4, [56, 78, -36], [56, 38, -36]) + tube3(4.4, [86, 78, -36], [86, 38, -36]) + tube3(4.4, [56, 38, -36], [86, 38, -36]) + tube3(4.4, [56, 78, -36], [56, 78, -6]) + tube3(4.4, [86, 78, -36], [86, 78, -6]) + tube3(4.4, [56, 38, -36], [56, 38, -8]) + tube3(4.4, [86, 38, -36], [86, 38, -8]) + arm3(5, [71, 60, -34], [71, 68, 14]) + tube3(4.8, [56, 78, -8], [56, 38, -8]) + tube3(4.8, [86, 78, -8], [86, 38, -8]) + tube3(4.8, [56, 38, -8], [86, 38, -8]) + grip3([64, 38, -8], [64, 14, -8]) + grip3([78, 38, -8], [78, 14, -8]) +
    slab3(DARK, PAD, 4, [0, 3, 0], [52, 72, 4], [66, 72, 4], [66, 72, 32], [52, 72, 32]) + slab3(DARK, PAD, 4, [0, 3, 0], [76, 72, 4], [90, 72, 4], [90, 72, 32], [76, 72, 32]) + line3(DARK, 2, [60, 48, 16], [71, 67, 14], [82, 48, 16]) + ring3(DARK, 4.4, [59, 44, 7], [83, 44, 7], [83, 47, 25], [59, 47, 25]) + weight3([97, 48, -26], 8.5, "zy") + weight3([97, 67, -26], 8.5, "zy")),
  "squat machine":
    floor3 + smartFront3(27) + tube3(5, [35, 31, 0], [34.5, 23, 0]) + far3(2.6, [43, 44, -8], [49.5, 19.5, -9]) + arm3(3.8, [18, 23.5, -1.5], [35, 21, -2.5], [49.5, 18.5, -9], [84, 13, -14]) + screen3([58, 38, 0], 20, 14.5) +
    tube3(4.4, [51, 75, 0], [67, 75, 0]) + tube3(5, [67, 77, -12], [67, 72, -12]) + tube3(5, [94, 77, -12], [94, 72, -12]) + tube3(5, [67, 78, 13], [67, 73, 13]) + tube3(5, [94, 78, 13], [94, 73, 13]) + slab3(DARK, PAD, 4, [0, 3, 0], [66, 69.5, -13], [95, 69.5, -13], [95, 69.5, 13], [66, 69.5, 13]) + face3(FRAME, [75, 69.5, -11.5], [84, 69.5, -11.5], [84, 69.5, 11.5], [75, 69.5, 11.5]) +
    tube3(3.2, [81, 13.5, -14], [81, 13.5, 14]) + grip3([81, 14, -11], [73, 20, -11]) + roller3([81, 13.5, -8], [81, 13.5, 8], 4.2) + grip3([81, 14, 11], [73, 20, 11]) +
    line3(DARK, 5.6, [18, 23.5, -3], [18, 23.5, 3]) + tube3(2.6, [37, 44, 7], [43, 44, 8], [49.5, 19.5, 9]) + joint3([37, 44, 7], "xy", 3) + arm3(3.8, [18, 23.5, 1.5], [35, 21, 2.5], [49.5, 18.5, 9], [84, 13, 14]),
  "seated calf raise":
    floor3 + move(8, tube3(4.6, [86, 75, -17], [52, 78, -17], [16, 78, -17]) + tube3(4.8, [86, 78, -17], [86, 52, -17]) + tube3(4.4, [44, 77, -17], [44, 77, 17]) + tube3(4.8, [44, 77, 0], [44, 62, 0]) + weight3([27, 49, -7], 10) + line3(FRAME, 3.4, [27, 49, -18], [27, 49, 18]) +
    arm3(5, [82, 54, 0], [44, 57, 0], [27, 52, 0], [18, 47, 0]) + line3(MOVING, 3.6, [35, 18, 0], [18, 18, 0], [18, 47, 0]) + arm3(5.6, [43, 56, 0], [35, 19, 0]) +
    slab3(DARK, PAD, 3, [0, 3, 0], [50, 69, -16], [58, 69, -16], [58, 69, 16], [50, 69, 16]) + slab3(PAD, DARK, 3, [0, 5, 0], [50, 37, -20], [63, 37, -20], [63, 37, -8], [50, 37, -8]) + arm3(4.4, [38, 32, 0], [48, 32, 0], [57, 34, -14]) + slab3(PAD, DARK, 3, [0, 5, 0], [50, 37, 8], [63, 37, 8], [63, 37, 20], [50, 37, 20]) + arm3(4.4, [48, 32, 0], [57, 34, 14]) + grip3([45, 31, 0], [45, 16, 0]) +
    tube3(4.4, [86, 66, -17], [86, 66, 17]) + pad3([0, 5, 0], [72, 49, -16], [90, 49, -16], [90, 49, 16], [72, 49, 16]) + weight3([27, 49, 16], 10) + line3(DARK, 1.8, [40, 73, 3], [31, 71, 14]) + line3(DARK, 3.4, [31, 71, 14], [20, 65, 17]) + tube3(4.8, [86, 78, 18], [86, 56, 18]) + tube3(4.6, [86, 75, 18], [52, 78, 18], [16, 78, 18])),
  "standing calf raise":
    floor3 + mirror(move(14, beside3(2, 27, 4) + tube3(4, [16.5, 48, -19.5], [58, 48, -24]) + tube3(4, [16.5, 74, -19.5], [58, 78, -24]) + tube3(4.4, [48, 78, -26], [48, 78, 22]) + tube3(4.4, [72, 78, -26], [72, 78, 22]) + tube3(4.4, [48, 78, -26], [72, 78, -26]) + tube3(5, [60, 78, -26], [60, 34, -26]) +
    tube3(5, [49, 33, -26], [71, 33, -26]) + bend3(DARK, 3.6, [50, 22, 0], [33, 21, 0], [33, 9.5, 7]) + cap3([33, 9, 7.3]) + arm3(4.4, [50, 33, -26], [50, 17, 6]) + slab3(PAD, DARK, 3, [0, 6, 0], [44.5, 17, 2], [54.5, 17, 2], [54.5, 17, 21], [44.5, 17, 21]) + arm3(4.4, [70, 33, -26], [70, 17, 6]) + slab3(PAD, DARK, 3, [0, 6, 0], [66, 17, 2], [76, 17, 2], [76, 17, 21], [66, 17, 21]) +
    bend3(DARK, 3.6, [70, 23, -10], [82, 23, -10], [82, 11.5, -3]) + cap3([82, 11, -2.7]) + slab3(DARK, PAD, 3, [0, 5, 0], [49, 73, 14], [71, 73, 14], [71, 70, 24], [49, 70, 24]))),
  "calf extension":
    floor3 + mirror(move(-5, tower3(52, 21, -24, 30, 14) + tube3(4.4, [18, 62, -24], [54, 62, -26]) +
    curve3(FRAME, 5.4, [18, 46, 0], [7, 62, 0], [8, 78, 0], [40, 78, 0], [98, 78, 0]) + tube3(6.4, [18, 46, 0], [82, 74, 0]) +
    slab3(DARK, PAD, 3, [0, 2, 0], [79, 75, -10], [90, 75, -10], [90, 75, 10], [79, 75, 10]) + times(3, (i) => line3(FRAME, 0.9, [81.6 + i * 2.8, 75, -9], [81.6 + i * 2.8, 75, 9])) +
    bend3(FRAME, 3, [26, 50, -8], [27, 50, -15], [38, 52, -15]) + grip3([37, 52, -15], [53, 55, -15]) + bend3(FRAME, 3, [26, 50, 8], [27, 50, 16], [38, 52, 16]) +
    pad3([0, 4, 0], [36, 56.4, -10], [55, 60.2, -10], [55, 60.2, 10], [36, 56.4, 10]) + pad3([-4, 0, 0], [23, 19, 9], [23, 19, -9], [31.3, 50.5, -9], [31.3, 50.5, 9]) + grip3([37, 52, 16], [53, 55, 16]) +
    slab3(DARK, PAD, 3, [1.5, 5, 0], [102, 65, 14], [112, 62.5, 14], [112, 62.5, -14], [102, 65, -14]) + times(2, (i) => line3(FRAME, 0.9, [105 + i * 4.2, 64.2 - i, -13], [105 + i * 4.2, 64.2 - i, 13])) +
    curve3(MOVING, 5.4, [81, 60, -32], [97, 62, -33], [114, 65, -31], [114, 68.5, -18], [114, 68.5, -4], [114, 68.5, 15]))),
  "hip thrust":
    floor3 + smartSide3(61, 56.6, 19.6) + tube3(4.4, [94, 76.8, 2.2], [94, 76.8, -22]) + tube3(4, [22.5, 77.9, -8.8], [22.5, 77.9, 13.2]) + tube3(4.4, [22.5, 76.8, 2.2], [94, 76.8, 2.2]) + tube3(4.2, [34.6, 64.7, 2.2], [31.3, 75.7, 2.2]) + slab3(PANEL, FRAME, 4, [0, 2.8, 0], [24.7, 57.5, -8.8], [41.2, 64.2, -8.8], [41.2, 64.2, 12.1], [24.7, 57.5, 12.1]) + line3(FRAME, 3.4, [42.8, 63.6, -9.9], [42.8, 63.6, 13.2]) +
    tube3(4.4, [64.3, 76.8, 2.2], [64.3, 66.9, 2.2]) + pad3([0, 3.3, 0], [57.7, 63.6, -4.4], [70.9, 63.6, -4.4], [70.9, 63.6, 8.8], [57.7, 63.6, 8.8]) + arm3(4.2, [79.7, 38.3, -15.4], [63.2, 44.3, -14.3]) + joint3([79.7, 38.3, -14.3], "xy", 4.2) + arm3(2.8, [63.2, 42.1, -13.2], [61.5, 37.2, -13.2]) + line3(DARK, 3, [61.5, 37.2, -13.2], [59.4, 32.8, -5.5]) + cap3([59.4, 32.8, -5.5], 1.7) + roller3([63.2, 44.3, -12.1], [63.2, 44.3, 14.3], 4.6) +
    arm3(2.8, [63.2, 42.1, 15.4], [61.5, 37.2, 15.4]) + line3(DARK, 3, [61.5, 37.2, 15.4], [59.4, 32.8, 7.7]) + cap3([59.4, 32.8, 7.7], 1.7) + tube3(4.6, [85.2, 76.8, 2.2], [85.2, 50.4, 2.2]) + pad3([3.3, 4.8, 0], [78.6, 51.5, -9.9], [90.7, 43.2, -9.9], [90.7, 43.2, 13.2], [78.6, 51.5, 13.2]),
  "glute press":
    floor3 + move(12, beside3(2, 18, 2) + tube3(4.4, [16, 48, -22.5], [64, 48, -24]) + tube3(4.4, [16, 72, -22.5], [64, 72, -24]) + tube3(5.4, [66, 78, -22], [66, 34, -27]) + tube3(4.6, [66, 78, -24], [66, 78, 30]) + tube3(4, [58, 78, 30], [74, 78, 30]) + tube3(3, [60, 69, -22], [60, 71, 30], [60, 78, 30]) + tube3(3, [72, 69, -22], [72, 71, 30], [72, 78, 30]) +
    slab3(PAD, DARK, 3, [0, 4.5, 0], [60, 63, -19], [72, 63, -19], [72, 63, -8], [60, 63, -8]) + slab3(DARK, DARK, 2.5, [0, 0, -2], [61, 51, -9], [71, 51, -9], [71, 62, -8], [61, 62, -8]) +
    ring3(DARK, 3.8, [54, 12, -30], [78, 12, -30], [80, 14, -30], [80, 36, -28], [78, 38, -28], [54, 38, -28], [52, 36, -28], [52, 14, -30]) + slab3(PANEL, FAR, 3, [0, 0, -2], [61, 19, -28], [71, 19, -28], [71, 31, -28], [61, 31, -28]), 1),
  "hip abductor and adductor":
    floor3 + mirror(move(0, tower3(57, 17, -24, 27, 13) + tube3(4.4, [20, 60, -24], [60, 60, -26]) + tube3(5, [18, 78, 0], [102, 78, 0]) + tube3(4.6, [18, 78, -13], [18, 78, 13]) + tube3(5, [18, 78, 0], [18, 50, 0]) + tube3(5.4, [42, 77, 0], [42, 62, 0]) +
    arm3(4.2, [46, 68, -3], [58, 71, -7], [80, 71, -11]) + arm3(4.2, [63, 71, -7], [63, 56, -7]) + pad3([0, 0, -4], [56, 39, -3], [69, 39, -3], [69, 56, -3], [56, 56, -3]) +
    pad3([0, 4, 0], [30.5, 58, -9], [52, 58, -9], [52, 58, 9], [30.5, 58, 9]) + pad3([-4, 0, 0], [18, 20, 9], [18, 20, -9], [28, 51, -9], [28, 51, 9]) +
    tube3(4.6, [102, 78, -13], [102, 78, 13]) + tube3(5, [102, 78, 0], [102, 44, 0]) + face3(PAD, [102, 31, 5], [102, 31, -5], [102, 50, -5], [102, 50, 5]) + ring3(DARK, 4, [102, 18, 8], [102, 18, -8], [102, 22, -12], [102, 56, -12], [102, 60, -8], [102, 60, 8], [102, 56, 12], [102, 22, 12]) +
    arm3(4.2, [46, 68, 3], [58, 71, 7], [80, 71, 11]) + arm3(4.2, [63, 71, 7], [63, 56, 7]) + slab3(DARK, DARK, 5, [0, 0, -4], [56, 39, 7], [69, 39, 7], [69, 56, 7], [56, 56, 7]) + flat3("xy", [62.5, 47.5, 7], box(-4.2, -6.5, 8.4, 13, FRAME, 2)) + grip3([72, 71, 1], [72, 71, 19]) + grip3([79, 71, 2], [79, 71, 20]))),
  "hip adductor":
    floor3 + move(5, beside3(1, 18, 14, 13, 28) + slab3(DARK, PAD, 3, [0, 1.6, 0], [16, 76, -9], [60, 76, -9], [60, 76, 9], [16, 76, 9]) + times(7, (i) => line3(PAD, 1, [20 + i * 5, 76, -8.5], [20 + i * 5, 76, 8.5])) + tube3(4.6, [60, 78, 0], [98, 78, 0]) + tube3(4.4, [98, 78, -13], [98, 78, 13]) + curve3(FRAME, 5, [98, 78, 0], [106, 66, 0], [103, 48, 0], [97, 40, 0]) + tube3(5.4, [66, 77, 0], [66, 62, 0]) +
    grip3([48, 70, -14], [48, 70, -23]) + arm3(4.2, [64, 68, -3], [50, 70, -14], [44, 66, -15], [44, 58, -15]) + slab3(DARK, PAD, 5, [0, 0, -3], [37, 40, -13], [51, 40, -13], [51, 55, -13], [37, 55, -13]) + flat3("xy", [44, 47.5, -13], box(-4.5, -5.5, 9, 11, FRAME, 2)) +
    seat3(58, 77.5, 57, -9, 9, 4) + behind3(81.9, 55, 96, 18, -9, 9) +
    arm3(4.2, [64, 68, 3], [50, 70, 14], [44, 66, 15], [44, 56, 15]) + pad3([0, 0, -4], [37, 40, 20], [51, 40, 20], [51, 55, 20], [37, 55, 20]) + tube3(3, [77, 63, 6], [80, 68, 14]) + grip3([80, 68, 14], [66, 65, 14]) + grip3([53, 70, 14], [53, 70, 24]) + grip3([45, 70, 15], [45, 70, 25])),
  "hip abductor":
    floor3 + move(5, beside3(1, 18, 14, 13, 28) + slab3(DARK, PAD, 3, [0, 1.6, 0], [16, 76, -9], [60, 76, -9], [60, 76, 9], [16, 76, 9]) + times(7, (i) => line3(PAD, 1, [20 + i * 5, 76, -8.5], [20 + i * 5, 76, 8.5])) + tube3(4.6, [60, 78, 0], [98, 78, 0]) + tube3(4.4, [98, 78, -13], [98, 78, 13]) + curve3(FRAME, 5, [98, 78, 0], [106, 66, 0], [103, 48, 0], [97, 40, 0]) + tube3(5.4, [66, 77, 0], [66, 62, 0]) +
    arm3(4.2, [64, 68, -3], [50, 70, -6], [44, 66, -6], [44, 56, -6]) + pad3([0, 0, -4], [37, 40, -2], [51, 40, -2], [51, 55, -2], [37, 55, -2]) +
    seat3(58, 77.5, 57, -9, 9, 4) + behind3(81.9, 55, 96, 18, -9, 9) +
    arm3(4.2, [64, 68, 3], [50, 70, 7], [44, 66, 8], [44, 56, 8]) + slab3(DARK, DARK, 5, [0, 0, -4], [37, 40, 8], [51, 40, 8], [51, 55, 8], [37, 55, 8]) + flat3("xy", [44, 47.5, 8], box(-4.5, -5.5, 9, 11, FRAME, 2)) + tube3(3, [77, 63, 6], [80, 68, 14]) + grip3([80, 68, 14], [66, 65, 14]) + grip3([53, 70, 8], [53, 70, 18]) + grip3([45, 70, 9], [45, 70, 19])),
  // Chest, shoulders, back and arms
  "chest press":
    floor3 + move(12, beside3(2, 22, 6) + tube3(4.4, [15, 48, -19], [66, 48, -20]) + tube3(4, [15, 73, -19], [66, 74, -18]) + tube3(4.6, [66, 78, -22], [66, 78, 26]) + tube3(5.2, [66, 78, -20], [66, 11, -22]) + tube3(5, [56, 11, -20], [76, 11, -20]) +
    curve3(MOVING, 4.2, [78, 11, -20], [84, 10, -18], [94, 30, -4], [96, 38, 4]) + tube3(4.4, [66, 78, 16], [66, 60, 8]) + tube3(3.4, [66, 36, -11], [66, 24, -14]) + back3(58, 74, 34, 54, -4, 4.5) + back3(60, 72, 21.8, 26.8, -11, 1) + seat3(57, 75, 59, 3, 23) +
    curve3(MOVING, 4.2, [54, 11, -20], [48, 10, -18], [38, 30, -4], [36, 38, 4]) + grip3([36, 38, 4], [36, 47, 7], [49, 48, 8]) + grip3([96, 38, 4], [96, 47, 7], [84, 48, 10])),
  "chest press with low arms":
    floor3 + mirror(move(13, beside3(2, 20, 6) + tube3(4.4, [15, 48, -19], [64, 48, -20]) + tube3(4, [15, 73, -19], [64, 74, -18]) + tube3(4.6, [64, 78, -20], [64, 78, 20]) + tube3(4.8, [64, 78, -20], [64, 34, -20]) + tube3(4.4, [64, 78, 8], [64, 58, 2]) + back3(56, 72, 24, 50, -8, 6) + back3(58, 70, 13, 17, -15, 1) + seat3(55, 73, 56, 0, 18) +
    tube3(4.4, [47, 74.5, 22], [81, 74.5, 22]) + slab3(PAD, DARK, 3, [0, 3, 0], [52, 74, 14], [76, 74, 14], [76, 74, 28], [52, 74, 28]) + grip3([93.5, 34, 6], [84, 34, 6]) + curve3(MOVING, 4.6, [82, 76, 22], [96, 57, 20], [96, 44, 13], [95, 29, 6]) + grip3([37, 34, 6], [48, 34, 6]) + curve3(MOVING, 4.6, [46, 76, 22], [36, 56, 20], [36, 44, 13], [37, 29, 6]))),
  "chest press with a screen":
    floor3 + arm3(3.8, [43, 36, -11], [53, 39, -11], [66, 39, -11]) + grip3([66, 39, -11], [66, 39, -20]) + grip3([66, 40, -11], [66, 49, -11]) + smartFront3(30) + tube3(3.4, [40, 30, 0], [41, 21, 0], [47, 20.5, 0]) + screen3([49, 20.5, 0], 20, 14.5) +
    tube3(4.4, [54, 76, 0], [88, 76, 0]) + tube3(4.6, [74, 77, 0], [74, 62, 0]) + seat3(68.5, 81, 58, -7, 7) + behind3(84.8, 47, 86.6, 30, -6.5, 6.5) + tube3(5.4, [88.5, 77.5, 0], [88.5, 33, 0]) +
    curve3(MOVING, 3, [43, 36, 10], [34, 38, 10], [34, 50, 9]) + joint3([34, 50, 9], "xy", 2.6) + curve3(MOVING, 3, [53, 39, 10], [53, 52, 10], [43, 57, 9]) + joint3([43, 57, 9], "xy", 2.6) + arm3(3.8, [43, 36, 11], [53, 39, 11], [66, 39, 11]) + grip3([66, 40, 11], [66, 49, 11]) + grip3([66, 39, 11], [66, 39, 20]),
  "plate-loaded chest press":
    far("M45 78V16M75 78V16M45 46H75M45 63H75", 3.2) + tube("M38 21H82", 3.8) + tube("M36.5 8L29 79M83.5 8L91 79", 4.4) + tube("M33 74H87", 3.8) + tube("M60 74V62", 4) +
    [-1, 1].map((s) => line(`M${60 + s * 22} 36H${60 + s * 36}M${60 + s * 27} 63H${60 + s * 36}`, FAR, 2.4) + [27, 31.4].map((x) => box(60 + s * x - 2, 25, 4, 22, DARK, 1.3)).join("") + box(60 + s * 33 - 2, 56, 4, 14, DARK, 1.3)).join("") +
    arm("M38.5 9L39 46.4M81.5 9L81 46.4", 4.6) + joint(38.5, 9.5, 3.2) + joint(81.5, 9.5, 3.2) + box(53.5, 22, 13, 31, PAD, 3.6) + box(50, 58, 20, 6.5, PAD, 3.2) + grip("M39 47L49 44M81 47L71 44", 3.4) + disc(49, 44, 2.1, FRAME) + disc(71, 44, 2.1, FRAME),
  "shoulder press":
    floor3 + move(13, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [64, 48, -20]) + tube3(4, [15, 73, -19], [64, 74, -18]) + tube3(5, [64, 78, -18], [64, 78, 24]) + curve3(FRAME, 5, [64, 78, -16], [64, 30, -22], [64, 24, -10]) + tube3(4.4, [42, 36, -18], [86, 36, -18]) +
    curve3(MOVING, 4.2, [42, 36, -18], [35, 35, -6], [35, 33, 9]) + curve3(MOVING, 4.2, [86, 36, -18], [93, 35, -6], [93, 33, 9]) + tube3(4.4, [64, 78, 14], [64, 58, 8]) + back3(56, 72, 26, 51, 2, 7) + back3(58, 70, 15, 18, -7, 1) + seat3(55, 73, 56, 6, 24) +
    grip3([35, 33, 9], [41, 31, 11], [40, 36, 21]) + grip3([93, 33, 9], [87, 31, 11], [88, 36, 21])),
  "shoulder press with a screen":
    floor3 + smartFront3(30) + tube3(5, [38, 31, 0], [37.5, 23, 0]) + far3(2.6, [46, 45, -8], [53, 23.5, -9]) + arm3(3.8, [25, 18.5, -1.5], [37.5, 21.5, -2.5], [53, 23.5, -9], [80, 27.3, -16]) + grip3([80, 27.5, -15], [81, 27.8, -7]) + screen3([60, 43.5, 0], 20, 14) +
    tube3(4.4, [54, 76, 0], [88, 76, 0]) + tube3(4.6, [75, 77, 0], [75, 62, 0]) + seat3(72, 83, 58.5, -7, 7) + behind3(87, 57, 90.5, 34, -6.5, 6.5) + tube3(5.4, [89, 77.5, 0], [89, 58, 0], [92, 37, 0]) +
    line3(DARK, 5.6, [25, 18.5, -3], [25, 18.5, 3]) + tube3(2.6, [40, 41, 7], [46, 45, 8], [53, 23.5, 9]) + joint3([40, 41, 7], "xy", 3) + grip3([80, 27.5, 15], [81, 27.8, 6]) + arm3(3.8, [25, 18.5, 1.5], [37.5, 21.5, 2.5], [53, 23.5, 9], [80, 27.3, 16]),
  "plate-loaded shoulder press":
    tube("M35 8H85", 5.4) + far("M45 78V14M75 78V14M45 65H75", 3.2) + tube("M35 8L32 79M85 8L88 79", 4.6) + tube("M34 74H86", 3.8) + tube("M60 74V64", 4) +
    [-1, 1].map((s) => line(`M${60 + s * 25} 42H${60 + s * 35.5}M${60 + s * 27} 66H${60 + s * 35.5}`, FAR, 2.4) + [28.6, 33].map((x) => box(60 + s * x - 2, 30, 4, 24, DARK, 1.3)).join("") + box(60 + s * 32 - 2, 59, 4, 14, DARK, 1.3)).join("") +
    arm("M40.5 10L39.5 31.4M79.5 10L80.5 31.4", 4.6) + joint(40.5, 9.5, 3.2) + joint(79.5, 9.5, 3.2) + box(53.5, 25, 13, 29, PAD, 3.6) + box(50, 59, 20, 6.5, PAD, 3.2) + grip("M39.5 32H49M80.5 32H71", 3.4) + disc(49, 32, 2.1, FRAME) + disc(71, 32, 2.1, FRAME),
  "plate-loaded lateral raise":
    floor3 + move(-6, tube3(4.4, [36, 78, -13], [98, 78, -13]) + tube3(4.4, [98, 78, -13], [98, 78, 13]) + tube3(4.4, [58, 78, -13], [58, 78, 13]) + pad3([0, 0, -6], [36, 36, -13], [55, 33, -13], [55, 45, -13], [36, 47, -13]) + arm3(4.2, [82, 38, -15], [76, 22, -8]) + tube3(4.6, [58, 78, 0], [70, 24, 0]) + tube3(4.4, [98, 78, -9], [82, 22, -5]) + weight3([98, 36, 0], 9, "zy", 10) + weight3([106, 64, 0], 9, "zy", 10) + tube3(4.6, [98, 78, 9], [82, 22, 5]) + tube3(5, [80, 23, -10], [80, 23, 10]) + slab3(FAR, FRAME, 3, [0, 6, 0], [72, 13, -11], [80, 13, -11], [80, 13, -4], [72, 13, -4]) + slab3(FAR, FRAME, 3, [0, 6, 0], [72, 13, 4], [80, 13, 4], [80, 13, 11], [72, 13, 11]) +
    seat3(28.5, 49, 64, -8, 8, 3) + pad3([-4, 0, 0], [61.4, 52.5, 8], [61.4, 52.5, -8], [69, 20, -8], [69, 20, 8]) + tube3(4.6, [36, 78, 13], [98, 78, 13]) + pad3([0, 0, -7], [36, 34, 18], [55, 31, 18], [55, 43, 18], [36, 45, 18]) + arm3(4.2, [40, 41, 20], [82, 36, 20], [77, 22, 11]) + joint3([77, 22, 12], "xy", 3.8)),
  "cable lat pulldown":
    floor3 + move(-6, tower3(56, 21, -22) + curve3(FRAME, 3.6, [57, 36, -20], [56, 11.5, -17], [78, 11.5, -17], [77, 36, -20]) + tube3(5, [67, 12, -30], [67, 9, 16]) + flat3("zy", [67, 13.5, 13], disc(0, 0, 4.4, DARK) + disc(0, 0, 1.4, FRAME)) +
    tube3(4.4, [67, 78, -24], [67, 78, 34]) + curve3(FRAME, 4.4, [67, 48, -22], [67, 46, 0], [67, 60, 6], [67, 78, 8]) + roller3([57, 51, 2], [77, 51, 2], 4.6) + tube3(4.4, [67, 70, 8], [67, 64, 26]) + seat3(58, 76, 60, 12, 32) +
    cable3([67, 14, 17], [67, 24, 17]) + line3(DARK, 3.6, [48, 29, 17], [54, 24, 17], [80, 24, 17], [86, 29, 17]) + cap3([48, 29, 17]) + cap3([86, 29, 17]), 1),
  "lat pulldown":
    floor3 + move(8, beside3(1, 25, 6) + tube3(4, [15.5, 52, -17.5], [74, 52, -28]) + tube3(4, [15.5, 72, -17.5], [74, 72, -28]) + tube3(5.2, [74, 78, 24], [74, 78, -30], [74, 40, -30], [74, 40, -12], [74, 78, 24]) +
    line3(MOVING, 4.6, [57, 9, 4], [57, 35, -23], [61, 39, -27], [87, 39, -27], [91, 35, -23], [91, 9, 4]) + grip3([57, 9, 4], [57, 5, 8], [68, 4, 7], [68, 8, 3], [68, 20, -9]) + grip3([91, 9, 4], [91, 5, 8], [80, 4, 7], [80, 8, 3], [80, 20, -9]) +
    roller3([60, 53, 4], [73, 53, 4], 5) + roller3([75, 53, 4], [88, 53, 4], 5) + tube3(4.4, [74, 66, 13], [74, 64, 24]) + seat3(64, 84, 61, 16, 38, 4)),
  "lat pulldown with a screen":
    floor3 + smartFront3(32) + tube3(5, [40, 31, 0], [39.5, 23, 0]) + far3(2.6, [48, 44, -8], [53, 18.5, -9]) + arm3(3.8, [27, 25, -1.5], [39.5, 21.5, -2.5], [53, 18, -9], [79, 12, -16]) + grip3([79, 12.5, -15], [80, 13.2, -7]) + screen3([63, 38, 0], 20, 14.5) +
    tube3(4.4, [56, 76, 0], [83, 76, 0]) + tube3(3.6, [75, 66, 0], [75, 50, 0]) + roller3([75, 48.3, -10], [75, 48.3, -1.5], 4) + roller3([75, 48.3, 1.5], [75, 48.3, 10], 4) + tube3(4.6, [83, 77, 0], [83, 61, 0]) + seat3(75.5, 90, 57, -7, 7) +
    line3(DARK, 5.6, [27, 25, -3], [27, 25, 3]) + tube3(2.6, [42, 41, 7], [48, 44, 8], [53, 18.5, 9]) + joint3([42, 41, 7], "xy", 3) + grip3([79, 12.5, 15], [80, 13.2, 6]) + arm3(3.8, [27, 25, 1.5], [39.5, 21.5, 2.5], [53, 18, 9], [79, 12, 16]),
  "plate-loaded lat pulldown":
    floor3 + move(-5, pulldown3(32, tube3(4.4, [34, 78, -17], [34, 78, 17]) + curve3(FRAME, 4.4, [66, 46, 0], [46, 44, 0], [46, 78, 0]) + tube3(4.4, [34, 78, 0], [66, 78, 0]) + tube3(4, [66, 53, 0], [54, 50, 0]) + roller3([53, 49, -10], [53, 49, 10], 4.2) + seat3(24, 43, 62, -8, 8))),
  "plate-loaded front pulldown":
    floor3 + move(-1, pulldown3(22, tube3(4.4, [24, 78, -17], [24, 78, 17]) + tube3(4.4, [24, 78, 0], [40, 78, 0]) + curve3(FRAME, 4.4, [27, 78, 0], [27, 41, 0], [38, 41, 0]) + tube3(4.4, [38, 41, 0], [39, 78, 0]) + behind3(43.5, 55, 43.5, 41, -7, 7) + seat3(45, 60, 62, -8, 8))),
  "pullover machine":
    floor3 + move(7, beside3(1) + tube3(4, [15.5, 50, -19.4], [69, 50, -16]) + tube3(4, [15.5, 71, -19.4], [69, 71, -16]) + tube3(5, [69, 78, -18], [69, 40, -15]) + tube3(5, [33, 40, -15], [99, 40, -15]) + tube3(5, [69, 78, -20], [69, 78, 18]) + tube3(5, [69, 78, 12], [69, 62, 8]) +
    arm3(4, [30, 39, -8], [30, 47, 9]) + roller3([25, 47, 9], [34, 47, 9], 3.6) + flat3("zy", [33, 38, -8], disc(0, 0, 10.5, MOVING) + disc(0, 0, 3.2, DARK)) +
    curve3(DARK, 3.8, [50, 18, -8], [57, 31, -14], [69, 31, -14], [84, 31, -14], [91, 18, -8]) + back3(60, 78, 38.5, 54.5, -4, 2) + seat3(59, 79, 62, 0, 17) +
    arm3(4.4, [38, 38, -8], [46, 20, -8]) + arm3(4.4, [98, 40, -10], [94, 20, -8]) + joint3([99, 40, -9], "zy", 4.6) + pad3([0, -2, -5], [42, 13, -4], [53, 13, -4], [53, 22, 0], [42, 22, 0]) + pad3([0, -2, -5], [87, 13, -4], [98, 13, -4], [98, 22, 0], [87, 22, 0]) +
    arm3(4, [62, 72, 6], [54, 74, 34]) + arm3(4, [51, 73, 40], [51, 63, 38]) + slab3(PANEL, MOVING, 2, [0, 3.5, 0], [52, 72, 37], [78, 72, 37], [78, 72, 42], [52, 72, 42]) + roller3([50, 61, 38], [67, 61, 38], 3.8)),
  "low row":
    floor3 + tower3(48, 18, -26) + tube3(4.4, [59, 78, -28], [59, 78, 34]) + tube3(4.4, [59, 58, -26], [59, 53, -14]) + flat3("zy", [59, 51, -13], disc(0, 0, 4.6, DARK) + disc(0, 0, 1.5, FRAME)) + slab3(DARK, PAD, 3, [0, 2, -2], [42, 53, -16], [52, 53, -16], [52, 69, -8], [42, 69, -8]) + slab3(DARK, PAD, 3, [0, 2, -2], [66, 53, -16], [76, 53, -16], [76, 69, -8], [66, 69, -8]) +
    cable3([59, 48, -10], [59, 46, 2]) + arm3(2.6, [59, 46, 2], [54, 45, 8], [64, 45, 8], [59, 46, 2]) + tube3(4.4, [59, 78, 32], [59, 63, 32]) + tube3(4.4, [59, 78, 6], [59, 63, 6]) + seat3(51, 67, 59, 0, 38),
  "seated row":
    floor3 + move(4, beside3(1, 27, 4, 13, 26) + tube3(4, [15.5, 54, -18.3], [73, 54, -26]) + tube3(4, [15.5, 72, -18.3], [73, 72, -26]) + slab3(DARK, PAD, 3, [0, 2, 0], [60, 76, -30], [86, 76, -30], [86, 76, -6], [60, 76, -6]) + tube3(4.8, [73, 78, -28], [73, 26, -28], [73, 14, -6]) + tube3(5, [73, 78, -28], [73, 78, 26]) +
    bend3(DARK, 3.4, [60, 39, -20], [60, 50, -20], [50, 47, -20], [50, 39, -20], [52.5, 39, -20]) + bend3(MOVING, 4.2, [63, 9, 2], [52, 9, 2], [50, 22, 0], [54, 36, 0], [60, 36, -20], [60, 40, -20]) +
    bend3(MOVING, 4.2, [83, 9, 2], [94, 9, 2], [96, 22, 0], [92, 36, 0], [86, 36, -20], [86, 41, -20]) + bend3(DARK, 3.4, [86, 41, -20], [86, 50, -20], [96, 47, -20], [96, 39, -20], [91, 39, -20]) + cap3([90.5, 39, -20], 2) +
    tube3(6.4, [63, 9, 2], [83, 9, 2]) + tube3(5.4, [73, 78, 26], [73, 52, -2], [73, 28, -5], [73, 10, 1]) + tube3(4, [73, 49, -2], [73, 49, 6]) + back3(66, 80, 43, 55, 10, 1, 5) + tube3(4.4, [73, 68, 18], [73, 65, 26]) + seat3(63, 83, 62, 18, 40, 4)),
  "seated row with low arms":
    floor3 + move(6, beside3(1, 22, 6) + tube3(4, [15.5, 50, -17.5], [73, 50, -30]) + tube3(4, [15.5, 72, -17.5], [73, 72, -30]) + tube3(5.4, [73, 78, -32], [73, 17, -32], [73, 15, -28], [73, 22, -20], [73, 40, -18]) + tube3(5, [73, 78, -32], [73, 78, 22]) + tube3(5, [73, 78, 22], [73, 46, 6], [73, 42, 0], [73, 40, -20]) +
    tube3(4.4, [54, 77, -16], [92, 77, -16]) + curve3(MOVING, 4.4, [54, 77, -16], [54, 50, -20], [54, 40, -20], [54, 36, -10]) + grip3([54, 37, -10], [54, 21, -17]) + roller3([62, 66, -18], [84, 66, -18], 3.4) + curve3(MOVING, 4.4, [92, 77, -16], [92, 50, -20], [92, 40, -20], [92, 36, -10]) + grip3([92, 37, -10], [92, 21, -17]) +
    tube3(4, [73, 42, -6], [73, 34, -6]) + tube3(4, [73, 34, -14], [73, 34, 6]) + back3(65, 81, 25, 43, 11, 1, 5) + tube3(4.4, [73, 66, 16], [73, 64, 24]) + seat3(63, 83, 61, 18, 40, 4)),
  "seated row with a screen":
    floor3 + smartFront3(30) + arm3(3.8, [45, 35, -10], [54, 34.5, -13]) + grip3([54, 36, -13], [54.5, 46, -13]) + tube3(3.4, [40, 30, 0], [41, 21, 0], [47, 20.5, 0]) + screen3([49, 20.5, 0], 20, 14.5) +
    tube3(5.4, [56, 43, 0], [69, 42.5, 0]) + pad3([-4, 0, 0], [73, 35, 6], [73, 35, -6], [73, 48, -6], [73, 48, 6]) + tube3(4.4, [54, 76, 0], [79, 76, 0]) + tube3(4.6, [79, 77, 0], [79, 61, 0]) + seat3(73, 86, 57, -7, 7) +
    curve3(MOVING, 3.8, [47, 54, 7.5], [38, 50, 7.5], [40, 35, 9]) + joint3([47, 54, 8], "xy", 4) + arm3(3.8, [40, 35, 9], [54, 34.5, 13]) + grip3([54, 36, 13], [54.5, 46, 13]),
  "plate-loaded row":
    floor3 + move(7, tube3(4.6, [18, 78, -22], [18, 78, 20]) + tube3(4.6, [18, 78, 0], [100, 78, 0]) + tube3(4.6, [100, 78, -12], [100, 78, 12]) + tube3(4.6, [50, 78, -20], [50, 78, 18]) + tube3(4.6, [54, 78, -18], [43, 64, -18]) +
    curve3(MOVING, 4.2, [42, 64, -18], [44, 48, -18], [35, 29, -18]) + curve3(MOVING, 4.2, [28, 62, -18], [22, 44, -18], [33, 28, -18]) + arm3(4, [28, 62, -18], [42, 64, -18]) + weight3([28, 62, -21], 8) + line3(DARK, 3.6, [33, 28, -18], [29, 20, -18], [29, 19, -8]) + cap3([29, 19, -7], 2) +
    tube3(5, [84, 78, 0], [64, 34, 0]) + pad3([-5, 0, 0], [69, 26, 8], [69, 26, -8], [73, 50, -8], [73, 50, 8]) + tube3(4.4, [76, 62, 0], [84, 64, 0]) + pad3([0, 4, 0], [79, 60, -8], [99, 60, -8], [99, 60, 8], [79, 60, 8]) +
    tube3(4.6, [54, 78, 16], [43, 64, 16]) + curve3(MOVING, 4.6, [42, 64, 16], [44, 48, 16], [35, 29, 16]) + curve3(MOVING, 4.6, [28, 62, 16], [22, 44, 16], [33, 28, 16]) + arm3(4.4, [28, 62, 16], [42, 64, 16]) + joint3([43, 64, 17], "xy", 3.6) + line3(DARK, 3.6, [33, 28, 16], [29, 20, 16], [29, 19, 7]) + cap3([29, 19, 6], 2) + weight3([28, 62, 25], 8.5)),
  "pec fly":
    floor3 + move(3, tower3(2, 36, -20, 26, 12) + tube3(4, [28, 52, -24], [70, 52, -26]) + tube3(4, [28, 72, -24], [70, 72, -26]) + tube3(5.4, [70, 78, 18], [70, 78, -28], [70, 16.5, -28], [70, 14, -10]) + tube3(4.6, [58, 78, 6], [82, 78, 6]) +
    arm3(4.4, [90, 15, -8], [98, 34, -4], [97, 43, -3]) + grip3([97, 44, -3], [95, 57, -1]) + slab3(DARK, PAD, 4, [0, 4, 0], [48, 10, -14], [92, 10, -14], [88, 10, -4], [52, 10, -4]) + arm3(4.4, [50, 15, -8], [42, 34, -4], [43, 43, -3]) + grip3([43, 44, -3], [45, 57, -1]) +
    tube3(5, [70, 78, 10], [70, 14, -10]) + back3(62, 78, 35, 53, 3, 2) + tube3(4.4, [70, 70, 8], [70, 66, 14]) + seat3(61, 79, 63, 9, 28, 4), 2),
  "pec fly with bent handles":
    floor3 + move(3, beside3(1, 27, 4, 13, 26) + tube3(4, [15.5, 52, -18.3], [70, 52, -27]) + tube3(4, [15.5, 71, -18.3], [70, 71, -27]) + tube3(5.4, [70, 78, 23], [70, 78, -28], [70, 18, -28], [70, 14, -12]) + tube3(4.6, [59, 78, 24], [81, 78, 24]) +
    arm3(4.4, [51, 16, -9], [42, 25, -7], [42, 41, -6]) + joint3([42, 25, -4.5], "xy", 3.2) + grip3([42, 42.4, -6], [33.5, 42, -6], [33.5, 53, -6]) + slab3(DARK, PAD, 4, [0, 4, 0], [49, 11, -15], [91, 11, -15], [91, 11, -6], [49, 11, -6]) +
    tube3(5, [70, 78, 11], [70, 62, 3], [70, 16, -9]) + arm3(4.4, [89, 16, -9], [98, 25, -7], [98, 41, -6]) + joint3([98, 25, -4.5], "xy", 3.2) + grip3([98, 42.4, -6], [106.5, 42, -6], [106.5, 53, -6]) +
    back3(62, 78, 36, 54, 4, 2) + tube3(4.4, [70, 70, 8], [70, 66, 14]) + seat3(61, 79, 63, 10, 28, 4)),
  "pec fly with low arms":
    floor3 + move(8, tower3(42, 18, -26, 30, 13) + tube3(5, [52, 78, -26], [52, 78, 20]) + tube3(4.6, [42, 78, 20], [62, 78, 20]) + tube3(4.8, [52, 78, 10], [52, 62, 6]) + tube3(3.4, [52, 36, -11], [52, 22, -13]) + back3(43, 61, 33.5, 55, -4, 4.5) + back3(45, 59, 19.2, 26.2, -10, 1) + seat3(42, 62, 60, 1, 20, 4) +
    curve3(MOVING, 4.4, [64, 72, 4], [70, 68, 6], [77, 45, 6], [84, 45, 7], [93, 48, 8]) + joint3([64, 72, 5], "xy", 3.8) + flat3("xz", [93, 46, 8], disc(0, 0, 4.6, DARK)) + grip3([93, 46, 8], [93, 36, 8], [98, 24, 7]) +
    curve3(MOVING, 4.4, [40, 72, 6], [34, 68, 8], [27, 45, 8], [20, 45, 9], [11, 48, 10]) + joint3([40, 72, 7], "xy", 3.8) + flat3("xz", [11, 46, 10], disc(0, 0, 4.6, DARK)) + grip3([11, 46, 10], [11, 36, 10], [6, 24, 9])),
  "lateral raise":
    floor3 + move(13, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [63, 48, -20]) + tube3(4, [15, 73, -19], [63, 74, -18]) + tube3(4.8, [63, 78, -28], [63, 78, 16]) + curve3(FRAME, 5.2, [63, 78, -26], [63, 34, -34], [63, 32, -16], [63, 60, -2]) + tube3(4.6, [52, 32, -24], [74, 32, -24]) + joint3([75, 32, -24], "zy", 4) + tube3(4, [63, 46, -14], [63, 46, -4]) +
    curve3(MOVING, 4.2, [52, 32, -24], [42, 34, -22], [41, 43, -6]) + curve3(MOVING, 4.2, [75, 32, -24], [86, 34, -22], [87, 43, -6]) + curve3(DARK, 3, [41, 42, -11], [41, 29, -12], [51, 29, -11], [51, 41, -10]) + cap3([51, 41, -10], 1.9) + back3(57, 69, 37, 53, 0) + tube3(4.4, [63, 78, 10], [63, 62, 16]) + seat3(54, 72, 60, 10, 28) + roller3([41, 43, -8], [41, 43, 20], 5.6) + curve3(DARK, 3, [87, 42, -11], [87, 29, -12], [77, 29, -11], [77, 41, -10]) + cap3([77, 41, -10], 1.9) + roller3([87, 43, -8], [87, 43, 20], 5.6)),
  "biceps curl":
    floor3 + move(8, beside3(2) + tube3(4.6, [16.5, 50, -19.9], [58, 50, -26]) + tube3(4.6, [16.5, 72, -19.9], [58, 72, -26]) + tube3(5.4, [58, 78, 26], [58, 78, -26], [58, 46, -26]) +
    arm3(4, [74, 38, -6], [74, 45, -22]) + arm3(4, [40, 45, -22], [74, 45, -22]) + grip3([48, 42, -22], [49, 37, -34], [38, 35, -36]) + grip3([66, 42, -22], [66, 37, -34], [78, 35, -36]) +
    arm3(4, [30, 34, -6], [27, 30, 8]) + roller3([22, 30, 8], [30, 30, 8], 4.2) + flat3("zy", [35, 38, -6], disc(0, 0, 8.5, MOVING) + disc(0, 0, 2.8, DARK)) +
    tube3(6, [58, 78, 26], [58, 46, 0]) + pad3([0, 8, 0], [40, 39, 5], [72, 39, 5], [72, 40, -13], [40, 40, -13]) + joint3([75, 38, -6], "zy", 4.2) + tube3(4, [58, 68, 20], [58, 66, 30]) + seat3(47, 69, 62, 22, 44, 4)),
  "biceps curl with a screen":
    floor3 + smartSide3(43, 35.3, 16.3) + tube3(4.4, [54, 76.8, 2.2], [54, 76.8, -22]) + tube3(3.6, [37.5, 77.9, -8.8], [37.5, 77.9, 13.2]) + tube3(4.4, [37.5, 76.8, 2.2], [78.2, 76.8, 2.2]) + tube3(4.6, [63.9, 46, -15.4], [63.9, 46, 2.2]) + tube3(4.6, [63.9, 76.8, 2.2], [63.9, 43.8, 2.2]) +
    arm3(4, [65, 39.4, -14.3], [45.2, 47.1, -13.2], [45.2, 47.1, 12.1]) + cap3([45.2, 47.1, 12.1], 1.9) + arm3(2.8, [45.2, 47.1, -7.7], [46.3, 37.2, -7.7]) + arm3(2.8, [45.2, 47.1, 8.8], [46.3, 37.2, 8.8]) + line3(DARK, 3.4, [46.3, 32.8, -16.5], [46.3, 36.6, -8.8], [46.3, 36.6, 9.9], [46.3, 32.8, 18.7]) + cap3([46.3, 32.8, 18.7], 1.9) +
    slab3(DARK, PAD, 4, [-3.3, -4, 0], [59.5, 44.9, -9.9], [69.4, 37.2, -9.9], [69.4, 37.2, 13.2], [59.5, 44.9, 13.2]) + tube3(4.6, [78.2, 76.8, 2.2], [78.2, 58.1, 2.2]) + seat3(70.5, 85.9, 53.7, -5.5, 9.9),
  "seated biceps curl":
    floor3 + move(13, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [63, 48, -20]) + tube3(4, [15, 73, -19], [63, 74, -18]) + tube3(5, [63, 78, -18], [63, 78, 22]) + tube3(4.4, [42, 38, -14], [84, 38, -14]) + tube3(4.6, [63, 78, -14], [63, 38, -14]) + tube3(4.4, [63, 78, 10], [63, 60, 4]) + back3(39, 48, 37, 47, -5, 1) + back3(78, 87, 37, 47, -5, 1) + back3(55, 71, 18, 52, -4, 8) + seat3(53, 73, 58, 2, 20) +
    arm3(4.4, [93, 42, -8], [93, 62, 6]) + joint3([94, 42, -8], "zy", 4.6) + grip3([93, 62, 6], [87, 62, 11]) + arm3(4.4, [33, 42, -6], [33, 62, 8]) + joint3([34, 42, -6], "zy", 4.6) + grip3([33, 62, 8], [40, 62, 13])),
  "plate-loaded biceps curl":
    floor3 + move(-3, tube3(4.6, [63, 78, 0], [63, 46, -2]) + tube3(4.4, [63, 66, -4], [63, 66, -20]) + seat3(54, 72, 62, -36, -18) + tube3(4.6, [40, 78, -14], [40, 78, 10]) + tube3(4.6, [40, 78, 0], [86, 78, 0]) + tube3(4.8, [40, 78, 0], [40, 40, -4]) + curve3(FRAME, 4.6, [86, 48, -2], [86, 48, -24], [86, 78, -24]) + tube3(4.6, [86, 78, -28], [86, 78, 24]) +
    arm3(4.4, [83, 55, -18], [72, 71, 14]) + slab3(PAD, DARK, 2, [0, 0, -7], [40, 14, 0], [46, 14, 0], [46, 19, 0], [40, 19, 0]) + arm3(4.4, [43, 16, 2], [43, 40, -2], [43, 58, 8], [62, 58, 8]) + arm3(4.4, [62, 58, 8], [62, 48, 4]) + pad3([0, 4, -4], [51, 32, -7], [76, 32, -7], [76, 45, 7], [51, 45, 7]) + tube3(4.8, [86, 78, 0], [86, 36, -4]) + joint3([82, 40, 0], "zy", 5) + line3(DARK, 1.6, [82, 43, 4], [78, 63, 4]) +
    grip3([61, 58, 9], [58, 58, 12], [51, 60, 17]) + grip3([63, 58, 9], [66, 58, 12], [73, 60, 17]) + weight3([66, 71, 26], 8.5)),
  "triceps extension":
    floor3 + move(13, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [63, 48, -20]) + tube3(4, [15, 73, -19], [63, 74, -18]) + tube3(5, [63, 78, -28], [63, 78, 16]) + tube3(5, [63, 78, -22], [63, 48, -18]) + tube3(5, [63, 78, 4], [63, 48, -4]) + curve3(MOVING, 4.4, [45, 46, -8], [42, 24, -14], [54, 20, -13]) + pad3([0, 6, 0], [48, 42, -16], [78, 42, -16], [78, 39, 0], [48, 39, 0]) +
    curve3(MOVING, 4.4, [82, 46, -8], [85, 24, -14], [73, 20, -13]) + joint3([83, 46, -8], "zy", 4.6) + arm3(5.4, [52, 19, -13], [75, 19, -13]) + grip3([57, 20, -11], [56, 30, 3]) + grip3([70, 20, -11], [69, 30, 3]) + tube3(4.4, [63, 78, 10], [63, 62, 16]) + seat3(54, 72, 60, 10, 28) + back3(56, 70, 46.5, 60.5, 32.5, -1)),
  "triceps press":
    floor3 + mirror(move(6, beside3(2, 18, 6) + tube3(4, [15, 73, -19], [63, 74, -18]) + tube3(4.4, [15, 50, -19], [63, 52, -34]) + tube3(4.4, [63, 78, 22], [63, 78, -34]) + tube3(4.6, [63, 78, -34], [63, 40, -34], [63, 30, -14]) + tube3(4, [46, 60, -28], [80, 60, -28]) +
    arm3(4.4, [44, 57, -20], [44, 47, 0]) + grip3([44, 47, 0], [44, 41, 14]) + tube3(4.4, [63, 78, 10], [63, 60, 4]) + back3(54, 72, 18, 52, -4, 5) + seat3(53, 73, 58, 2, 20) +
    arm3(4.4, [82, 66, -38], [82, 47, 0]) + joint3([82, 60, -26], "zy", 3.6) + grip3([82, 47, 0], [82, 41, 14]))),
  // Core
  "ab crunch":
    floor3 + move(12, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [46, 48, -20]) + tube3(4, [15, 73, -19], [46, 74, -18]) + tube3(4.6, [66, 78, -20], [66, 78, 24]) + tube3(4.8, [46, 78, -16], [46, 48, -10]) + tube3(4.8, [86, 78, -16], [86, 48, -10]) + tube3(4.4, [46, 34, -18], [86, 34, -18]) + tube3(4.4, [46, 50, -16], [86, 50, -16]) + grip3([53, 34, -18], [53, 14, -19]) + grip3([79, 34, -18], [79, 14, -19]) + back3(59, 73, 27, 39, -13) + back3(58, 74, 45, 57, -9) +
    tube3(4.4, [66, 78, 12], [66, 64, 8]) + tube3(3.6, [66, 70, 18], [66, 73, 24]) + roller3([52, 73, 24], [63, 73, 24], 4.2) + roller3([69, 73, 24], [80, 73, 24], 4.2) + seat3(56, 76, 61, 0, 20) + curve3(MOVING, 4.2, [46, 48, -8], [41, 50, 6], [40, 34, 4]) + back3(35, 44, 21, 35, 6) + joint3([47, 48, -8], "zy", 4) + curve3(MOVING, 4.2, [86, 48, -8], [98, 50, 6], [99, 34, 4]) + back3(95, 104, 21, 35, 6) + joint3([87, 48, -8], "zy", 4)),
  "ab crunch with a screen":
    floor3 + smartSide3(45, 30.7, 38.3) + tube3(4.4, [86.8, 76.8, 2.2], [86.8, 76.8, -22]) + tube3(3.6, [39.5, 76.8, 2.2], [26, 60.4, 2.2]) + line3(DARK, 3.2, [25.2, 58.6, -7.7], [25.2, 58.6, 12.1]) + cap3([25.2, 58.6, 12.1], 1.9) + line3(DARK, 3.2, [30.7, 64.7, -7.7], [30.7, 64.7, 12.1]) + cap3([30.7, 64.7, 12.1], 1.9) +
    line3(DARK, 3.2, [36.2, 70.8, -7.7], [36.2, 70.8, 12.1]) + cap3([36.2, 70.8, 12.1], 1.9) + tube3(4.4, [39.5, 76.8, 2.2], [86.8, 76.8, 2.2]) + tube3(4.6, [59.3, 76.8, 2.2], [59.3, 59.2, 2.2]) + arm3(4, [67, 44.9, -14.3], [61.5, 31.7, -13.2]) + joint3([67, 44.9, -13.2], "xy", 4.2) + seat3(51.6, 67, 54.8, -6.6, 11) +
    roller3([61.5, 31.1, -12.1], [61.5, 31.1, 13.2], 4.4) + behind3(70.3, 53.7, 86.8, 29.5, -6.6, 11) + tube3(4.4, [59.3, 60.3, 2.2], [72, 60.8, 2.2], [88.5, 36.1, 2.2]),
  "ab coaster":
    floor3 + tube3(4.6, [60, 78, -26], [60, 78, 34]) + tube3(4.6, [44, 78, -26], [76, 78, -26]) + tube3(5, [60, 78, -24], [60, 40, -26]) + curve3(FAR, 3.4, [54, 69, 26], [54, 66, -4], [54, 42, -20]) + curve3(FAR, 3.4, [66, 69, 26], [66, 66, -4], [66, 42, -20]) + grip3([60, 30, -28], [47, 30, -28], [44, 17, -28]) + grip3([60, 30, -28], [73, 30, -28], [76, 17, -28]) + face3(PANEL, [55, 32, -27], [65, 32, -27], [65, 41, -17], [55, 41, -17]) +
    pad3([0, 4, 0], [44, 33, -28], [51, 32, -28], [51, 41, -16], [44, 44, -14]) + pad3([0, 4, 0], [69, 32, -28], [76, 33, -28], [76, 44, -14], [69, 41, -16]) + weight3([38.5, 71, 22], 7, "zy") + tube3(3, [40.2, 71, 22], [48, 71, 22]) + arm3(4.4, [54, 72, 20], [66, 72, 20]) + pad3([0, 5, 0], [49, 60, 10], [71, 60, 10], [71, 65, 32], [49, 65, 32]) + weight3([80, 72, 22], 8, "zy"),
  "ball-throw ab trainer":
    floor3 + move(-7, tube3(4, [56, 78, -26], [56, 50, -28]) + tube3(4, [80, 78, -26], [80, 50, -28]) + tube3(3, [56, 67, -26], [80, 67, -26]) + slab3(DARK, PAD, 5, [0, 0, -8], [56, 17, -26], [80, 17, -26], [80, 46, -26], [56, 46, -26]) + flat3("xy", [68, 28, -26], disc(0, 0, 9, PANEL) + disc(0, 0, 6.2, MOVING) + disc(0, 0, 3.2, PANEL)) + face3(PANEL, [58, 44, -26], [78, 44, -26], [78, 46, -26], [58, 46, -26]) + slab3(DARK, PAD, 3, [0, 3, 0], [55, 57, -26], [81, 57, -26], [81, 57, -16], [55, 57, -16]) + disc(...(on([72, 51, -20]) as [number, number]), 5, MOVING) +
    line3(FAR, 4.6, [66, 78, -16], [66, 78, 36]) + tube3(3.6, [66, 78, -15], [66, 69, -15]) + roller3([54, 69, -15], [64, 69, -15], 3.4) + roller3([68, 69, -15], [78, 69, -15], 3.4) + tube3(4.6, [66, 78, 12], [66, 66, 12]) + slab3(DARK, PAD, 5, [0, 4, 0], [58, 60, 4], [74, 60, 4], [74, 64, 20], [58, 64, 20]) +
    tube3(4.4, [66, 78, 27], [66, 60, 27]) + roller3([52.5, 58, 27], [80.5, 58, 27], 4.4) + bend3(FRAME, 3, [46, 57, 27], [46, 69, 32], [86, 69, 32], [86, 57, 27]) + tube3(2.4, [46, 63.5, 30], [86, 63.5, 30])),
  "vertical crunch":
    floor3 + move(-5, tube3(4.8, [40, 78, -20], [40, 78, 18]) + tube3(4.8, [90, 78, -20], [90, 78, 18]) + tube3(4.4, [40, 77, -16], [90, 77, -16]) + tube3(4.8, [40, 78, -12], [46, 40, -4]) + tube3(4.8, [90, 78, -12], [84, 40, -4]) + tube3(4.6, [46, 40, -6], [84, 40, -6]) + tube3(4.6, [65, 74, -14], [65, 62, 2]) + arm3(4.4, [50, 42, -10], [53, 25, -12]) + arm3(4.4, [80, 42, -10], [77, 25, -12]) + grip3([53, 25, -12], [53, 14, 6]) + tube3(3.4, [65, 32, -9], [65, 18, -11]) + back3(58, 72, 29.5, 52, -4, 3) + back3(59, 71, 15.8, 21.8, -8, 1) + grip3([77, 25, -12], [77, 14, 6]) +
    arm3(4.4, [65, 62, 14], [65, 70, 22]) + roller3([50, 71, 22], [62, 71, 22], 4.6) + roller3([68, 71, 22], [80, 71, 22], 4.6) + seat3(55, 75, 57, 0, 20)),
  "back extension":
    floor3 + tower3(58, 18, -20, 24) + ring3(FRAME, 2.8, [16, 78, -16], [42, 78, -16], [42, 78, 20], [16, 78, 20]) + tube3(4.6, [28, 78, 3], [94, 78, 3]) + tube3(4.4, [90, 78, -26], [90, 78, 4]) + tube3(4.6, [90, 78, 0], [86, 52, -10]) + arm3(4.8, [82, 54, -16], [68, 34, -16]) + joint3([82, 54, -15], "xy", 4.6) + tube3(4.6, [70, 78, 3], [70, 62, 3]) + roller3([66, 32, -15], [66, 32, 14], 5.8) + seat3(59, 77.5, 58, -6, 12) + behind3(82, 56, 86, 38, -6, 12),
  "back extension with a high seat":
    floor3 + move(6, tower3(46, 18, -26, 30, 13) + tube3(4.4, [56, 77, -26], [56, 77, 0]) + curve3(FRAME, 4.6, [46, 78, -17], [46, 43, -17], [62, 43, -17], [62, 75, -17]) + tube3(4.2, [35, 41, -16], [52, 46, -17]) + arm3(4.8, [35, 50, -15], [35, 40, -15], [28, 18, -15]) + joint3([35, 39.5, -13], "xy", 4) +
    curve3(FRAME, 5.4, [24, 50, 0], [18, 78, 0], [40, 78, 0], [60, 78, 0]) + tube3(5.4, [48, 78, 0], [74, 78, 0]) + curve3(FRAME, 5.2, [37, 51, 0], [47, 53, 0], [47, 77, 0]) +
    roller3([28, 17.5, -14], [28, 17.5, 12], 4.8) + tube3(4.4, [25, 52, 0], [22, 38, 0]) + pad3([-4, 0, 0], [25.5, 42, 11], [25.5, 42, -9], [22.5, 33, -9], [22.5, 33, 11]) + grip3([31, 46, -13], [47, 46, -13]) + seat3(31, 46, 47.5, -8, 10, 4) + bend3(FRAME, 3, [30, 56, 3], [27, 58, 14], [32, 56.5, 14]) + grip3([32, 56.5, 14], [44, 56.5, 14]) +
    slab3(DARK, PAD, 3, [0, 1.8, 0], [56, 73, -13], [70, 72, -13], [70, 72, 13], [56, 73, 13]) + slab3(DARK, PAD, 3, [1.6, 1, 0], [77.5, 65, -12], [84.5, 55, -12], [84.5, 55, 12], [77.5, 65, 12]) + curve3(FRAME, 5.4, [70, 78, 0], [89.5, 78, 0], [87.5, 60, 0])),
  "back extension with a screen":
    floor3 + smartSide3(49, 32.5, 37.2) + tube3(4.4, [88.6, 76.8, 2.2], [88.6, 76.8, -22]) + tube3(3.6, [19.3, 79, -8.8], [19.3, 79, 13.2]) + slab3(PANEL, FRAME, 4, [-2.2, 2.2, 0], [18.2, 58.1, -7.7], [18.2, 58.1, 11], [31.4, 73, 11], [31.4, 73, -7.7]) + tube3(4.4, [28.1, 76.8, 2.2], [88.6, 76.8, 2.2]) +
    tube3(4.6, [64.4, 76.8, 2.2], [64.4, 58.1, 2.2]) + arm3(4, [73.2, 47.1, -14.3], [61.1, 30.6, -13.2]) + joint3([73.2, 47.1, -13.2], "xy", 4.2) + seat3(55.6, 73.2, 53.7, -6.6, 11, 2.6) + roller3([61.1, 30, -12.1], [61.1, 30, 13.2], 4.4) + bend3(FRAME, 3, [82, 47, 2], [88, 47, 4], [88, 47, 15.4], [84, 47, 15.4]) + pad3([-5.5, 0, 0], [78.7, 51.5, 11], [78.7, 51.5, -6.6], [83.1, 39.4, -6.6], [83.1, 39.4, 11]) +
    curve3(FRAME, 3, [64.4, 68, 3], [60, 68, 15.4], [48.5, 60, 15.4], [46.8, 34, 15.4], [60, 37.2, 15.4], [84, 47, 15.4]) + bend3(DARK, 3.2, [80, 55, 9], [80, 55.5, 15.4], [61.5, 61, 15.4]) + cap3([61.5, 61, 15.4], 2),
  "rotary torso":
    floor3 + move(12, beside3(2, 18, 6) + tube3(4.4, [15, 48, -19], [66, 48, -20]) + tube3(4, [15, 73, -19], [66, 74, -18]) + tube3(4.8, [65, 78, -18], [65, 78, 26]) + curve3(FRAME, 4.8, [68, 78, -14], [88, 72, -14], [88, 42, -12], [80, 34, -6]) + arm3(4, [46, 30, -20], [86, 31, 0]) + roller3([34, 29, -25], [52, 30, -16], 5) + pad3([1.5, 0, -4], [58, 21, -11], [71, 21, -4], [71, 40, -4], [58, 40, -11]) + back3(58, 72, 47, 56, -5) + tube3(4.4, [65, 78, 10], [65, 66, 10]) + seat3(55, 75, 61, 0, 18) + roller3([74, 30.8, -6], [79, 31, -3.5], 5, DARK) + roller3([78, 31, -4], [95, 32, 4.5], 5) + tube3(4, [65, 78, 26], [65, 70, 26]) + post3(65, 26, 60.8, 75, 5)),
  "kneeling rotary torso":
    floor3 + move(-7, tower3(9, 19, -28, 30, 14) + tube3(4, [36, 74, -30], [66, 76, -6]) + tube3(5, [46, 78, 8], [98, 78, -4]) + curve3(FRAME, 5, [98, 78, -4], [110, 60, -4], [108, 38, -2], [100, 32, 0]) + tube3(4.2, [100, 32, -13], [100, 32, 13]) + grip3([100, 31, -13], [101, 22, -13], [105, 14, -13]) + flat3("xz", [66, 73, 6], disc(0, 0, 11, MOVING)) + tube3(5, [66, 74, 6], [66, 66, 6]) + bend3(MOVING, 4, [80, 69, 6], [49, 69, 6], [49, 50, 6]) + pad3([-4, 0, 0], [52, 43.5, 15.5], [52, 43.5, -2], [52, 57, -2], [52, 57, 15.5]) + seat3(58, 76, 62, -6, 18, 4) + pad3([-4, 0, 0], [86.5, 43.5, 15.5], [86.5, 43.5, -2], [86.5, 57, -2], [86.5, 57, 15.5]) + bend3(MOVING, 4, [78, 69, 6], [88, 69, 6], [88, 53, 6]) + grip3([100, 31, 13], [101, 22, 13], [105, 14, 13]), 2.5),
  // Cable stations
  "seated cable press":
    floor3 + move(-6, column3(63.5, 18, -20, 15) + tube3(5, [71, 77, -18], [71, 77, 10]) + tube3(4.4, [71, 71, 11], [71, 64, 2]) + seat3(64.5, 77.5, 60, -8, 8) + back3(64.5, 77.5, 40, 60, 13, -6) + tube3(5, [71, 78, 10], [71, 46, 21]) + tube3(5, [71, 53, 19.5], [54, 48, 24]) + tube3(5, [71, 53, 19.5], [88, 48, 24]) + strap3([53, 47.5, 25], 8) + strap3([89, 47.5, 25], 8)),
  "seated cable pulldown":
    floor3 + move(-8, tube3(5, [67, 34, -17], [52, 16, -4]) + column3(64, 21, -15, 14) + tube3(5, [75, 34, -15], [90, 16, -4]) + curve3(FRAME, 3, [60, 25, -11], [71, 33, -13], [82, 25, -11]) + strap3([52, 15, -3], 8) + strap3([90, 15, -3], 8) + tube3(5, [71, 77, -13], [71, 77, 16]) + thighs3(71, 54.5, -3) + tube3(4.6, [71, 77, 16], [71, 65, 8]) + seat3(65.5, 76.5, 62.5, 3, 15)),
  "seated cable row":
    floor3 + move(-7, column3(63.5, 15, -16, 15) + tube3(4.4, [65, 20, -21], [59, 20, -17]) + tube3(4.4, [78, 20, -21], [84, 20, -17]) + strap3([59, 20.5, -15]) + strap3([84, 20.5, -15]) + tube3(5, [71, 77, -14], [71, 77, 18]) + thighs3(71, 53, -3) + tube3(4.6, [71, 77, 18], [71, 64, 9]) + seat3(65, 77, 61.5, 3, 17)),
  "cable biceps curl":
    floor3 + move(-2, tube3(4, [36, 78, -16], [36, 78, 16]) + slab3(PANEL, FAR, 4, [0, 0, -11], [32, 17, 5.5], [42, 17, 5.5], [42, 76, 5.5], [32, 76, 5.5]) + flat3("zy", [44, 0, 0], chart(15)) + pulley3([47, 71, -6], "xy", 3.6) + tube3(5, [45, 77, 0], [92, 77, 0]) + tube3(4.6, [71, 77, 0], [71, 53, 0]) +
    slab3(DARK, PAD, 4, [-2.8, -3.8, 0], [67, 55, -8], [78, 47, -8], [78, 47, 10], [67, 55, 10]) + tube3(4.6, [92, 78, 0], [84, 64, 0]) + seat3(79, 92, 60, -6, 7) + hang3([48, 73, 8]) + pulley3([47, 71, 8], "xy", 3.6)),
  "cable triceps extension":
    floor3 + move(-7, column3(63.5, 15, -16, 15) + tube3(4.4, [65, 20, -21], [59, 20, -17]) + tube3(4.4, [78, 20, -21], [84, 20, -17]) + strap3([59, 20.5, -15]) + strap3([84, 20.5, -15]) + tube3(5, [71, 77, -14], [71, 77, 18]) + tube3(4, [71, 68, 2], [71, 54, 2]) + back3(65.5, 76.5, 38, 56.5, 4, 1.5) + tube3(4.6, [71, 77, 18], [71, 66, 10]) + seat3(65, 77, 63, 7.5, 21)),
  "cable step":
    floor3 + move(-7, tube3(4.4, [57, 69, 4], [56, 56, -20]) + slab3(PAD, DARK, 4, [0, 0, -4], [53.5, 49, -19], [58.5, 49, -19], [58.5, 60, -19], [53.5, 60, -19]) + column3(63.5, 15, -18, 15) + tube3(4.4, [71, 77, -16], [71, 63, -4]) + tube3(4.4, [85, 69, 4], [87, 56, -20]) + slab3(PAD, DARK, 4, [0, 0, -4], [84.5, 49, -19], [89.5, 49, -19], [89.5, 60, -19], [84.5, 60, -19]) +
    slab3(DARK, PAD, 4, [0, 2.5, 0], [60, 61, -13], [82, 61, -13], [82, 61, 3], [60, 61, 3]) + strap3([56, 69, 6], 2, 4) + slab3(FRAME, FAR, 4, [0, 2, 0], [60, 73, 6], [82, 73, 6], [84, 74, 24], [58, 74, 24]) + face3(FAR, [58, 75, 25], [84, 75, 25], [82, 78, 31], [60, 78, 31]) + strap3([86, 69, 6], 2, 4), -2.5),
  "cable lift platform":
    floor3 + move(-11, curve3(FRAME, 3.6, [57, 60, -12], [49, 62, -15], [51, 48, -20]) + slab3(PAD, DARK, 4, [0, 0, -4], [48.5, 41, -19], [53.5, 41, -19], [53.5, 49, -19], [48.5, 49, -19]) + column3(61, 15, -18, 20) + curve3(FRAME, 3.6, [85, 60, -12], [93, 62, -15], [91, 48, -20]) + slab3(PAD, DARK, 4, [0, 0, -4], [88.5, 41, -19], [93.5, 41, -19], [93.5, 49, -19], [88.5, 49, -19]) +
    slab3(FRAME, FAR, 4, [0, 2.5, 0], [61, 74, -14], [81, 74, -14], [81, 74, 20], [61, 74, 20]) + face3(FAR, [61, 76, 21.5], [81, 76, 21.5], [81, 78.5, 28], [61, 78.5, 28]) + line3(DARK, 4.2, [59, 57, -15], [54, 69, 12]) + strap3([53, 69.5, 13], 2, 4) + line3(DARK, 4.2, [83, 57, -15], [88, 69, 12]) + strap3([89, 69.5, 13], 2, 4), -2),
  "standing cable leg curl":
    floor3 + move(-11, curve3(DARK, 3.4, [62, 26, -28], [46, 26, -20], [46, 50, -16], [62, 52, -26]) + column3() + curve3(DARK, 3.4, [80, 26, -28], [98, 26, -20], [98, 50, -16], [80, 52, -26]) + back3(52, 60, 52, 64, -16) + back3(84, 92, 52, 64, -16) + slab3(FRAME, FAR, 4, [0, 6, 0], [58, 70, -18], [84, 70, -18], [84, 70, 34], [58, 70, 34]) +
    line3(DARK, 2.4, [71, 70, -14], [71, 70, 30]) + cable3([71, 70, -4], [71, 64, 6]) + ring3(MOVING, 3.2, [64, 60, 4], [78, 60, 4], [78, 66, 14], [64, 66, 14])),
  "dual cable cross":
    tube("M46 66L30 79M74 66L90 79", 4.5) + shape("M44 79L47 12Q47.5 6 53 6H67Q72.5 6 73 12L76 79Z", FAR) + shape("M49.5 79L51.5 11Q51.6 9 53.5 9H66.5Q68.4 9 68.5 11L70.5 79Z", PANEL) + box(54, 13, 12, 33, FRAME, 1.5) + box(54.4, 52, 4, 20, DARK, 1) + box(61.6, 52, 4, 20, DARK, 1) + box(54.4, 56, 4, 2.6, MOVING, 0.6) + box(61.6, 56, 4, 2.6, MOVING, 0.6) +
    tube("M50 43.3L18 14M70 43.3L102 14", 5) + pad("M50.5 43.8L54 46.9M69.5 43.8L66 46.9", 7) + disc(43, 37, 7, FRAME) + disc(43, 37, 3, DARK) + disc(77, 37, 7, FRAME) + disc(77, 37, 3, DARK) + pulley(16, 13, 5.5) + pulley(104, 13, 5.5) + cable("M12 15V26M108 15V26") + handle(12, 26) + handle(108, 26),
  "cable station with a seat":
    floor3 + move(-7, tube3(4.4, [56, 31, -30], [40, 35, -12]) + strap3([39, 36, -11], 8, 5) + duo3(55, 25, 23) + tube3(4.4, [79, 31, -30], [93, 35, -12]) + strap3([94, 36, -11], 8, 5) + tube3(4.4, [66.5, 77, -24], [66.5, 77, 16]) + line3(DARK, 4, [65, 40, -20], [65, 29, -22]) + back3(60, 73, 37.5, 57, -15, 3) + back3(61, 72, 26.8, 30.3, -19, 1) +
    tube3(4, [46, 72, 2], [87, 72, 2]) + strap3([44, 71, 4], 3, 4.2) + strap3([89, 71, 4], 3, 4.2) + tube3(4.4, [66.5, 77, 6], [66.5, 66, 2]) + seat3(59, 74, 62, -8, 8)),
  "cable station with a platform":
    floor3 + move(-8, duo3(61, 37, 18) + tube3(4, [63, 33, -32], [77, 33, -32]) + tube3(4.4, [66, 36, -32], [54, 17, -20]) + tube3(4.4, [74, 36, -32], [88, 17, -20]) + strap3([53, 16, -18], 8, 5) + strap3([89, 16, -18], 8, 5) + strap3([54, 70, -14], 3, 4.2) +
    slab3(DARK, FRAME, 4, [0, 3, 0], [61, 69, -23], [79, 69, -23], [79, 73, 28], [61, 73, 28]) + strap3([86, 70, -14], 3, 4.2)),
  "cable station with a bench":
    floor3 + move(-9, duo3(56, 28, 22) + tube3(5, [67, 34, -24], [67, 76, -14]) + slab3(FRAME, FAR, 2, [0, 0, -4], [59.5, 32, -18], [74.5, 32, -18], [74.5, 37, -18], [59.5, 37, -18]) + strap3([59, 43, -19], 4.5, 4.2) + strap3([75, 43, -19], 4.5, 4.2) + tube3(5, [67, 77, -22], [67, 77, 22]) +
    tube3(4, [67, 77, -8], [67, 60, -12]) + roller3([57, 60, -12], [77, 60, -12], 3.8) + tube3(4.4, [67, 77, 8], [67, 68, 13]) + strap3([76, 73, 22], 2, 3.8) + seat3(59, 75, 63.5, 8, 22) + strap3([58, 73, 22], 2, 3.8), -3.5),
  "cable station with high arms":
    floor3 + move(-15, duo3(61, 37, 18) + tube3(4, [61, 32, -32], [79, 32, -32]) + tube3(4.4, [65, 36, -32], [47, 19, -20]) + tube3(4.4, [75, 36, -32], [93, 19, -20]) + strap3([46, 18, -18], 8, 5) + strap3([94, 18, -18], 8, 5) + tube3(4.6, [70, 41, -24], [70, 76, -16]) + tube3(4.6, [70, 77, -22], [70, 77, 22]) + tube3(4, [64, 78, 22], [76, 78, 22]) +
    tube3(4, [70, 60, -18], [70, 59, -6]) + roller3([59, 59, -6], [81, 59, -6], 3.6) + tube3(4.4, [70, 77, 10], [70, 67, 12]) + seat3(62, 78, 63, 4, 19)),
  "cable wall":
    tube("M42 14H27M78 14H93M42 70H27M78 70H93", 4.6) + shape("M41 6Q60 4 79 6Q81 6 81 8V77Q81 79 79 79Q60 77 41 79Q39 79 39 77V8Q39 6 41 6Z", DARK) + box(55, 16, 10, 30, FAR, 2) + box(45, 52, 4.6, 14, FRAME, 2.3) + box(70.4, 52, 4.6, 14, FRAME, 2.3) +
    [41, 79].map((x) => disc(x, 14, 4.6, FRAME) + disc(x, 70, 4.6, FRAME)).join("") + [26, 94].map((x) => disc(x, 14, 5.6, DARK) + disc(x, 70, 5.6, DARK)).join("") + cable("M26 18V66M94 18V66") + arm("M26 62V52M94 62V52", 4.2),
  "cable column":
    tube("M52 76L34 79M68 76L86 79", 4) + tube("M50 37Q43.5 37 44.5 31L48 12Q49 6 55 6H65Q71 6 72 12L75.5 31Q76.5 37 70 37", 3.8) + tube("M49 43L30 48V68L49 62M71 43L90 48V68L71 62", 3.2) + grip("M30 51V65M90 51V65", 4.4) + box(46, 29, 28, 49, PANEL, 4.5) + box(46, 29, 28, 7.5, DARK, 3.5) + box(49, 46, 5.5, 11, DARK, 1) +
    upright(56.5, 4) + arm("M55.5 64H64.5", 6.5) + pulley(60, 64, 3.8) + cable("M60 68V72") + arm("M51 73.5H69", 3.6),
  "functional trainer":
    grip("M27 79H43M77 79H93", 3.4) + tube("M35 78V25Q35 13.5 47 11.5Q60 9.4 73 11.5Q85 13.5 85 25V78", 4) + stack(39, 23, 12) + stack(69, 23, 12) + box(53, 25, 14, 46, FAR, 2) + grip("M42.6 12.4L44.6 9Q45.2 8 46.4 7.8L55 6.4Q56.4 6.2 56.8 7.4L57.6 10M77.4 12.4L75.4 9Q74.8 8 73.6 7.8L65 6.4Q63.6 6.2 63.2 7.4L62.4 10", 2.7) +
    times(6, (i) => box(54.8 + (i % 2) * 5.6, 28 + Math.floor(i / 2) * 5.4, 4.8, 4.4, PANEL, 0.8)) + grip("M55.5 48H64.5", 1.8) + grip("M60 49L56 57H64Z", 1.5) + pulley(33.5, 33, 4.4) + pulley(86.5, 33, 4.4) + cable("M30 34V44M90 34V44") + handle(30, 44) + handle(90, 44),
  "twin-tower functional trainer":
    grip("M29 79H45M75 79H91", 3.4) + box(56, 29, 8, 45, FAR, 1.5) + grip("M60 33V44", 2) + shape("M39 26Q39 21 43 21L57 24V78H37.5Z", DARK) + shape("M81 26Q81 21 77 21L63 24V78H82.5Z", DARK) + box(49.5, 31, 5, 25, PANEL, 1) + box(65.5, 31, 5, 25, PANEL, 1) + tube("M34 26V78M86 26V78", 3) + tube("M34 26Q36 21.5 42 21.5H78Q84 21.5 86 26", 3.2) +
    grip("M52 21L50 7M50 8.4H43L35 13.4M50 8.4H53.6L55.8 12M68 21L70 7M70 8.4H77L85 13.4M70 8.4H66.4L64.2 12M51.4 16H68.6", 3.1) + arm("M34 33L26 28M86 33L94 28", 4.4) + pulley(24.5, 27, 4.2) + pulley(95.5, 27, 4.2) + cable("M22 29V38M98 29V38") + handle(22, 38) + handle(98, 38),
  // Racks and benches
  "Smith machine":
    floor3 + move(-5, weight3([40, 51, -20], 7.5, "zy", 2.5) + weight3([40, 67, -27], 7.5, "zy", 2.5) + tube3(4.4, [38, 78, -32], [84, 78, -32]) + tube3(4.4, [38, 78, -32], [38, 78, 14]) + tube3(4.4, [84, 78, -32], [84, 78, 14]) + tube3(4.4, [38, 17, -2], [38, 78, -30]) + tube3(4.4, [84, 17, -2], [84, 78, -30]) + weight3([98, 51, -18], 7.5, "zy", 2.5) + weight3([98, 67, -26], 7.5, "zy", 2.5) +
    tube3(6, [38, 78, 0], [38, 14, 0], [84, 14, 0], [84, 78, 0]) + far3(2.4, [47, 15, 5], [47, 78, 5]) + far3(2.4, [75, 15, 5], [75, 78, 5]) + line3(FAR, 2.4, [24, 35, 7], [98, 35, 7]) + line3(FRAME, 4.6, [20, 35, 7], [33, 35, 7]) + line3(FRAME, 4.6, [89, 35, 7], [102, 35, 7]) + arm3(5.5, [47, 32, 7], [47, 39, 7]) + arm3(5.5, [75, 32, 7], [75, 39, 7]) +
    tube3(4, [61, 77, -6], [61, 66, -6]) + tube3(4, [61, 77, 24], [61, 66, 24]) + tube3(4, [53, 78, 26], [69, 78, 26]) + seat3(54, 68, 63, -10, 30, 4)),
  "half rack":
    floor3 + move(-6, weight3([40, 44, -30], 7.5, "zy", 2.5) + weight3([40, 60, -30], 7.5, "zy", 2.5) + tube3(4.4, [44, 78, -30], [80, 78, -30]) + tube3(4.6, [44, 78, -30], [44, 36, -30]) + curve3(FRAME, 4.6, [44, 36, -30], [44, 25, -30], [44, 25, -3]) + tube3(4.6, [80, 78, -30], [80, 36, -30]) + curve3(FRAME, 4.6, [80, 36, -30], [80, 25, -30], [80, 25, -3]) + curve3(FRAME, 4.4, [44, 30, -2], [50, 9, -2], [74, 9, -2], [80, 30, -2]) +
    line3(DARK, 2.8, [56, 8, 5], [56, 9, -7]) + line3(DARK, 2.8, [68, 8, 5], [68, 9, -7]) + bend3(DARK, 3.4, [40, 11.5, 5], [50, 7.5, 5], [74, 7.5, 5], [84, 11.5, 5]) + tube3(4.4, [44, 78, -30], [44, 78, 26]) + tube3(4.4, [80, 78, -30], [80, 78, 26]) + weight3([94, 44, -30], 7.5, "zy", 2.5) + weight3([94, 60, -30], 7.5, "zy", 2.5) + upright3(44, 0, 20) + upright3(80, 0, 20) +
    arm3(3, [44, 38, 1], [44, 38, 7], [44, 33, 8]) + arm3(3, [80, 38, 1], [80, 38, 7], [80, 33, 8]) + line3(FAR, 2.4, [24, 35, 5], [100, 35, 5]) + line3(FRAME, 4.6, [22, 35, 5], [35, 35, 5]) + line3(FRAME, 4.6, [89, 35, 5], [102, 35, 5]) + arm3(5, [44, 58, 2], [44, 58, 24]) + arm3(5, [80, 58, 2], [80, 58, 24])),
  "power rack":
    floor3 + move(-4, times(3, (i) => weight3([40, 41 + i * 15, -30], 7.3, "zy")) + far3(4.6, [44, 78, -30], [44, 17, -30]) + far3(4.6, [80, 78, -30], [80, 17, -30]) + far3(4.4, [44, 17, -30], [80, 17, -30]) + far3(4, [44, 78, -30], [80, 78, -30]) + tube3(4.4, [44, 17, -30], [44, 17, 6]) + tube3(4.4, [80, 17, -30], [80, 17, 6]) + tube3(4.4, [44, 78, -30], [44, 78, 24]) + tube3(4.4, [80, 78, -30], [80, 78, 24]) +
    times(3, (i) => weight3([93, 41 + i * 15, -30], 7.3, "zy")) + tube3(4.4, [44, 19, 6], [80, 19, 6]) + upright3(44, 6, 16) + upright3(80, 6, 16) + bend3(DARK, 2.8, [53, 19, 8], [53.5, 12, 14], [60, 12, 14]) + bend3(DARK, 2.8, [74, 19, 8], [74, 12, 14], [66.5, 12, 14]) + arm3(3, [44, 41, 7], [44, 41, 13], [44, 36, 14]) + arm3(3, [80, 41, 7], [80, 41, 13], [80, 36, 14]) +
    line3(FAR, 2.4, [24, 38, 11], [100, 38, 11]) + line3(FRAME, 4.6, [22, 38, 11], [35, 38, 11]) + line3(FRAME, 4.6, [89, 38, 11], [102, 38, 11]) + arm3(5, [44, 60, 8], [44, 60, 26]) + arm3(5, [80, 60, 8], [80, 60, 26])),
  "rack rig":
    floor3 + move(-3, [20, 62, 104].map((x) => far3(4.4, [x, 78, -22], [x, 19, -22])).join("") + far3(4.4, [20, 19, -22], [104, 19, -22]) + times(10, (i) => line3(MOVING, 2.6, [26 + i * 8, 19, -22], [26 + i * 8, 19, 12])) + [20, 62, 104].map((x) => tube3(4.4, [x, 19, -22], [x, 19, 12]) + tube3(4.4, [x, 78, -22], [x, 78, 12])).join("") +
    tube3(4.8, [20, 19, 12], [104, 19, 12]) + times(3, (i) => weight3([112, 35 + i * 16, -22], 7.2, "zy")) + [20, 62, 104].map((x) => upright3(x, 14, 20)).join("") +
    [20, 62].map((x) => arm3(3, [x, 45, 15], [x, 45, 20], [x, 41, 21]) + arm3(4.8, [x, 62, 15], [x, 62, 30])).join("") + line3(FAR, 2.4, [14, 42, 19], [70, 42, 19]) + line3(FRAME, 4.6, [10, 42, 19], [18, 42, 19]) + line3(FRAME, 4.6, [66, 42, 19], [76, 42, 19])),
  "incline bench press":
    floor3 + move(-16, weight3([38, 46, -22], 7, "zy") + weight3([38, 63, -22], 8, "zy") + tube3(3, [40, 46, -22], [50, 46, -22]) + tube3(3, [40, 63, -22], [50, 63, -22]) + tube3(4.4, [50, 68, -18], [92, 68, -18]) + upright3(50, -16, 15, DARK) + tube3(4, [50, 77, -16], [50, 77, -30]) + tube3(3, [92, 46, -22], [100, 46, -22]) + tube3(3, [92, 63, -22], [100, 63, -22]) + upright3(92, -16, 15, DARK) + tube3(4, [92, 77, -16], [92, 77, -30]) + tube3(4.4, [71, 78, -14], [71, 78, 34]) + tube3(4.4, [58, 78, 34], [84, 78, 34]) + tube3(4.4, [71, 76, 26], [71, 64, 20]) + tube3(4, [71, 76, -4], [71, 54, -4]) + tube3(9, [71, 53, 0], [71, 66, 22]) +
    pad3([0, 3, -3], [62, 37, -15], [80, 37, -15], [80, 55, 6.6], [62, 55, 6.6]) + seat3(62, 80, 61, 17, 34) + weight3([106, 46, -22], 7, "zy") + weight3([106, 63, -22], 8, "zy") + line3(FAR, 2.4, [30, 26, -13], [112, 26, -13]) + line3(FRAME, 4.4, [28, 26, -13], [42, 26, -13]) + line3(FRAME, 4.4, [100, 26, -13], [114, 26, -13]), -2),
  "flat bench press":
    floor3 + move(-15, weight3([42, 58, -22], 9, "zy") + tube3(5, [50, 78, -18], [50, 20, -14]) + tube3(4.4, [50, 68, -16], [92, 68, -16]) + tube3(5, [92, 78, -18], [92, 20, -14]) + tube3(4.4, [71, 78, -16], [71, 78, 34]) + tube3(4.4, [58, 78, 34], [84, 78, 34]) + tube3(4.4, [71, 76, 26], [71, 62, 22]) + tube3(4.4, [71, 76, -6], [71, 62, -6]) + seat3(63, 79, 56, -22, 4, 4) + seat3(61, 81, 61.5, 20.5, 36, 4) + weight3([102, 58, -22], 9, "zy") +
    line3(FAR, 2.4, [30, 28, -11], [112, 28, -11]) + line3(FRAME, 4.4, [28, 28, -11], [42, 28, -11]) + line3(FRAME, 4.4, [100, 28, -11], [114, 28, -11]) + line3(DARK, 4, [50, 22, -12], [50, 31, -10], [51, 31, -7]) + line3(DARK, 4, [92, 22, -12], [92, 31, -10], [93, 31, -7]), -3),
  "flat bench":
    floor3 + line3(DARK, 4, [30, 78, -12], [30, 78, 14]) + line3(DARK, 4, [92, 78, -12], [92, 78, 14]) + tube3(4.4, [31, 77, 0], [92, 77, 0]) + tube3(5, [31, 77, 0], [36, 56, 0]) + tube3(5, [91, 77, 0], [86, 56, 0]) + seat3(20, 102, 49, -9, 9, 5),
  "adjustable bench":
    floor3 + line3(DARK, 4, [92, 78, -12], [92, 78, 14]) + tube3(5, [92, 77, 0], [88, 57, 0]) + bend3(DARK, 3.4, [91, 61, 0], [99, 61, 0], [99.5, 70, 0]) + cap3([99.5, 70, 0], 2) + curve3(FRAME, 5, [90, 60, 0], [44, 58, 0], [28, 77, 0]) + line3(DARK, 4.4, [28, 77, -11], [28, 77, 11]) + pulley3([26, 76, 14], "xy", 3.6) + curve3(MOVING, 3, [44, 39, 0], [50, 62, 0], [66, 62, 0]) + tube3(4, [77.4, 59, 0], [26, 28.1, 0]) +
    pad3([-2.6, 4.3, 0], [33.4, 22.1, -7], [33.4, 22.1, 7], [22.7, 15.7, 7], [22.7, 15.7, -7]) + pad3([-2.6, 4.3, 0], [74, 46.5, -7], [74, 46.5, 7], [39.7, 25.9, 7], [39.7, 25.9, -7]) + seat3(80.5, 95, 50.5, -7, 7, 4.5),
  "utility bench":
    floor3 + move(-9, line3(DARK, 4.4, [52, 78, -26], [84, 78, -26]) + tube3(5, [68, 77, -26], [68, 60, 0]) + tube3(5, [68, 66, -8], [68, 26, -14]) + bend3(FRAME, 3.4, [68, 27, -14], [68, 16, -19], [77, 16, -19]) + grip3([77, 16, -19], [88, 16, -19]) + tube3(5, [68, 62, 2], [68, 70, 26]) + line3(DARK, 4.4, [68, 78, 26], [68, 70, 26]) + back3(58, 78, 24, 51, -4, 5) + seat3(57, 79, 58, 2, 24, 4)),
  "decline bench":
    floor3 + slab3(DARK, PAD, 4, [0, 1.5, 0], [16, 77, -14], [44, 77, -14], [44, 77, 14], [16, 77, 14]) + tube3(4.6, [30, 77, 0], [36, 46, 0]) + tube3(4, [32, 66, 0], [20, 60, 0]) + roller3([20, 60, -14], [20, 60, 14], 4.8) + tube3(4.4, [30, 70, 0], [46, 68, 0]) + bend3(FRAME, 5, [46, 68, 0], [48, 68, -18], [84, 68, -18], [89.7, 74.4, -18]) + pad3([1, 5, 0], [44, 48, -10], [44, 48, 10], [102, 65, 10], [102, 65, -10]) + roller3([36, 43, -14], [36, 43, 14], 5) + bend3(FRAME, 5, [46, 68, 0], [48, 68, 19], [84, 68, 19], [92, 77, 19]),
  "preacher curl bench":
    floor3 + tube3(4.4, [62.6, 69, -16], [62.6, 69, 16]) + tube3(4.4, [62.6, 50, -16], [62.6, 50, 14]) + far3(4.6, [34, 78, -18], [40, 52, -14]) + far3(4.6, [92, 78, -18], [84, 52, -14]) + far3(4.4, [36.3, 69, -16.5], [89, 69, -16.5]) + holders3(-16, far3) +
    bend3(PAD, 3.8, [57, 29.5, -13], [57, 16.2, -13], [67.8, 25.8, -13]) + slab3(PAD, PAD, 3.8, [0, 0, 0], [57, 19, -13], [57, 19, 13], [57, 29.5, 13], [57, 29.5, -13]) + tube3(5, [62.6, 67.5, 0], [62.6, 25, 0]) +
    slab3(PAD, DARK, 3.8, [1.35, 1.2, 0], [57.5, 17.5, -13], [57.5, 17.5, 13], [59.25, 18.2, 13], [66.45, 24.6, 13], [66.45, 24.6, -13]) + bend3(DARK, 3.8, [57, 29.5, 13], [57, 16.2, 13], [67.8, 25.8, 13]) +
    tube3(4.6, [34, 78, 18], [40, 52, 14]) + tube3(4.6, [92, 78, 18], [84, 52, 14]) + tube3(4.4, [36.3, 69, 16.5], [89, 69, 16.5]) + holders3(14),
  "45 degree back extension":
    floor3 + line3(DARK, 4.4, [20, 78, -14], [20, 78, 14]) + line3(DARK, 4.4, [100, 78, -12], [100, 78, 12]) + tube3(5, [20, 77, 0], [100, 77, 0]) + tube3(5, [94, 77, 0], [48, 44, 0]) + tube3(4.4, [38, 77, 0], [56, 50, 0]) + grip3([60, 50, -14], [42, 54, -14]) + tube3(4, [60, 50, -14], [60, 50, 14]) + pad3([-4, 4, 0], [32, 24, -16], [32, 24, -6.5], [54, 44, -6.5], [54, 44, -16]) + pad3([-4, 4, 0], [32, 24, 6.5], [32, 24, 16], [54, 44, 16], [54, 44, 6.5]) + grip3([60, 50, 14], [42, 54, 14]) +
    slab3(DARK, PAD, 3, [3, 3, 0], [84, 72, -12], [84, 72, 12], [96, 58, 12], [96, 58, -12]) + tube3(4, [92, 72, 0], [82, 50, 0]) + roller3([80, 50, -13], [80, 50, 13], 5),
  "glute-ham bench":
    floor3 + line3(DARK, 4.4, [24, 78, -14], [24, 78, 14]) + line3(DARK, 4.4, [96, 78, -14], [96, 78, 14]) + tube3(5, [24, 77, 0], [96, 77, 0]) + tube3(5, [32, 77, 0], [22, 36, 0]) + slab3(DARK, PAD, 3, [-3, 0, 0], [18, 24, -12], [18, 24, 12], [22, 54, 12], [22, 54, -12]) + roller3([28, 33, -13], [28, 33, 13], 4.8) + roller3([32, 47, -13], [32, 47, 13], 4.8) + tube3(5, [72, 77, 0], [72, 48, 0]) + grip3([80, 54, -13], [94, 56, -13]) + tube3(4, [80, 54, -13], [80, 54, 13]) +
    roller3([70, 42, -14], [70, 42, -1.5], 9) + roller3([70, 42, 1.5], [70, 42, 14], 9) + grip3([80, 54, 13], [94, 56, 13]),
  "plate-loaded hip thrust":
    floor3 + move(-5, tube3(4.6, [59, 78, -46], [59, 78, 30]) + tube3(4.4, [46, 78, 28], [72, 78, 28]) + tube3(4.4, [45, 78, -44], [73, 78, -44]) + tube3(4, [48, 77, -38], [48, 65, -38]) + tube3(4, [70, 77, -38], [70, 65, -38]) + slab3(FRAME, DARK, 4, [0, 2.5, 0], [42, 57, -52], [76, 57, -52], [76, 67, -28], [42, 67, -28]) + times(5, (i) => line3(DARK, 0.9, [44, 58.6 + i * 1.7, -48 + i * 4], [74, 58.6 + i * 1.7, -48 + i * 4])) + weight3([31, 60, -13], 11, "zy", 3) + tube3(4.4, [43, 77, -13], [43, 60, -13]) + tube3(4.4, [75, 77, -13], [75, 60, -13]) + arm3(4.4, [30, 58, -13], [88, 58, -13]) +
    tube3(4.6, [59, 78, 18], [59, 60, 18]) + tube3(4.6, [59, 78, -4], [59, 60, -4]) + seat3(49, 69, 53, -7, 32, 4.5) + grip3([39, 57, -13], [38, 39, -12]) + grip3([79, 57, -13], [80, 39, -12]) + weight3([94, 58, -13], 11, "zy")),
  // Weights and storage
  "dumbbell rack":
    tube("M20 78L30 16M94 78L104 16", 3.6) + grip("M12 79H30M86 79H104", 3.4) +
    [[27, 26, 5], [22.5, 46, 5.6], [18, 67, 6.2]].map(([x, y, r]) => shape(`M${x} ${y + 3}H${x + 78}L${x + 81} ${y - 6}H${x + 3}Z`, FAR) + box(x - 1, y + 2.5, 80, 3.6, FRAME, 1.8) +
      times(5, (i) => disc(x + 12 + i * 15.2, y - 6, r * 0.88, PAD) + arm(`M${x + 8 + i * 15.2} ${y - 1.5}L${x + 11 + i * 15.2} ${y - 5}`, 3) + disc(x + 7 + i * 15.2, y - 1, r, DARK) + disc(x + 7 + i * 15.2, y - 1, r * 0.36, FRAME))).join(""),
  "dumbbell cart":
    grip("M19 25H13.5V37H19M101 25H106.5V37H101", 2.6) + tube("M20 74V20M100 74V20", 4) + disc(24, 76, 3.6, DARK) + disc(96, 76, 3.6, DARK) +
    [[26, 20], [14, 48]].map(([x, y]) => times(3, (i) => { const w = (120 - 2 * x) / 3, c = x + w * (i + 0.5), color = [MOVING, FRAME, PAD][i]; return line(`M${c - 8} ${y - 1}L${c + 5} ${y - 5}`, color, 3) + disc(c - 8, y - 1, 5, color) + disc(c + 6, y - 5, 5, color); }) +
      box(x, y, 120 - 2 * x, 22, DARK, 2) + times(6, (i) => box(x + (120 - 2 * x) * (i + 0.5) / 6 - 2.5, y + 5, 5, 12, [MOVING, FRAME, PAD][Math.floor(i / 2)], 2.5))).join(""),
  "kettlebell rack":
    tube("M24 78V34M96 78V34", 4.6) + grip("M16 79H32M88 79H104", 3.8) + [[24, 38, 20], [14, 66, 26]].map(([x, y]) => shape(`M${x} ${y + 5}L${x + 6} ${y - 3}H${114 - x}L${120 - x} ${y + 5}Z`, FAR) + box(x, y + 4, 120 - 2 * x, 4.4, FRAME, 2)).join("") +
    times(4, (i) => kettlebell(35 + i * 16.7, 32, 6.4)) + times(4, (i) => kettlebell(28 + i * 21.3, 59, 8)),
  "barbell rack":
    barRack3([33, 0], [60, 0], [87, 0]),
  "curl bar rack":
    barRack3([33, 0], [36, 0], [42, -2.6], [47, 2.2], [52, -1.2], [68, -1.2], [73, 2.2], [78, -2.6], [84, 0], [87, 0]),
  "hex bar":
    `<ellipse cx="60" cy="54" rx="57" ry="29" fill="#D9E5DF"/>` + `<g transform="rotate(-7 60 47)">${
    line("M33 49H28L24 42.5M87 49H92L96 42.5", FRAME, 3.6) + line("M22.5 41H4M97.5 41H116", FRAME, 5.4) + grip("M8.5 37.6V44.4M111.5 37.6V44.4", 2.6) +
    line("M48 30H72L88 41V58L72 69H48L32 58V41Z", FRAME, 4.6) + line("M48 27H72L88 38V55L72 66H48L32 55V38Z", PANEL, 4.6) +
    [31, 89].map((x) => line(`M${x} 58V32`, FRAME, 2) + [-4.4, 4.4].map((k) => grip(`M${x + k} 34V53`, 3.2)).join("") + line(`M${x - 6} 33H${x + 6}M${x - 6} 55H${x + 6}`, FRAME, 3.4)).join("")
    }</g>`,
  "barbell holder":
    [[42, 13], [67, 5]].map(([x, y]) => tube(`M${x} 70V${y}`, 2.8) + tube(`M${x} ${y}V${y + 13}`, 5) + box(x - 3.6, y + 13, 7.2, 2.4, DARK, 1)).join("") + tube("M54.5 70V56L50.5 51.5V32L54.5 27.5V10M54.5 56L58.5 51.5V32L54.5 27.5M50.5 36H58.5M50.5 42.6L58.5 39.8M50.5 45L58.5 47.8", 2.2) + tube("M54.5 10V22", 5) + box(50.9, 22, 7.2, 2.4, DARK, 1) +
    tube("M79.5 70V57L76 53V29L79.5 25V8", 2.8) + tube("M79.5 8V20", 5) + box(75.9, 20, 7.2, 2.4, DARK, 1) + grip("M76.5 34V47", 5.4) + grip("M88 34H92.5M88 47H92.5", 2.4) + pad("M79 34H86.5M79 47H86.5", 5.6) +
    [42, 54.5, 67, 79.5].map((x) => box(x - 4, 58, 8, 16, DARK, 2)).join("") + box(32, 71, 58, 8, DARK, 2.5),
  "plate tree":
    floor3 + weight3([60, 16, -8], 7) + weight3([47, 40, -8], 8) + weight3([73, 40, -8], 8) + weight3([42, 63, -8], 12) + weight3([78, 63, -8], 12) + tube3(4.4, [40, 78, -16], [40, 78, 16]) + tube3(4.4, [80, 78, -16], [80, 78, 16]) + tube3(5, [40, 77, 0], [59, 13, 0], [61, 13, 0], [80, 77, 0]) + tube3(4, [48, 52, 0], [72, 52, 0]) +
    weight3([60, 16, 9], 7) + weight3([47, 40, 9], 8) + weight3([73, 40, 9], 8) + weight3([42, 63, 9], 12) + weight3([78, 63, 9], 12),
  "ball rack":
    tube("M32 78V12M32 70L18 79M32 70L46 79", 4) + times(4, (i) => [22, 42].map((x) => disc(x, 14 + i * 16.5, 8.4, DARK) + shape(`M${x - 8} ${12 + i * 16.5}Q${x} ${7 + i * 16.5} ${x + 8} ${12 + i * 16.5}V${16 + i * 16.5}Q${x} ${11 + i * 16.5} ${x - 8} ${16 + i * 16.5}Z`, i % 2 ? FRAME : FAR)).join("")) +
    tube("M62 78V8H112V78M62 32H112M62 55H112M62 77H112", 3.6) + disc(98, 20, 11, MOVING) + disc(76, 43, 11, PAD) + disc(98, 43, 11, PAD) + disc(76, 66, 11, FRAME) + disc(98, 66, 11, FRAME),
  "mat rack":
    floor3 + move(-4, tube3(4.4, [46, 74, -12], [46, 12, -12], [78, 12, -12], [78, 74, -12]) + tube3(3, [55, 12, -12], [55, 12, 7]) + tube3(3, [69, 12, -12], [69, 12, 7]) + [46, 78].map((x) => line3(DARK, 4, [x, 75, -24], [x, 75, 16]) + pulley3([x, 78, -24], "zy", 2.4) + pulley3([x, 78, 16], "zy", 2.4)).join("") +
    [[-4, DARK, DARK], [0, FAR, FRAME], [4, PAD, DARK]].map(([z, color, edge]) => slab3(color as string, edge as string, 3, [0, 0, -1.5], [50, 16, +z], [74, 16, +z], [74, 72, +z], [50, 72, +z])).join("") + line3(DARK, 2.4, [55, 12, 7], [55, 20, 7]) + line3(DARK, 2.4, [69, 12, 7], [69, 20, 7])),
  "cable attachment rack":
    grip("M36 79H84", 4.4) + box(55, 8, 10, 70, DARK, 2.5) + tube("M34 14H86M30 38H90", 3.8) + line("M34 16L24 30H44Z", MOVING, 3.4) + grip("M22 30H46", 4.4) + rope("M86 15Q78 24 80 34M86 15Q94 24 92 34", 4.6) + disc(80, 35, 3.2, DARK) + disc(92, 35, 3.2, DARK) +
    line("M30 40Q22 46 20 58M30 40Q38 46 40 58", MOVING, 3) + grip("M20 54V62M40 54V62", 5) + line("M90 40V48", MOVING, 3) + grip("M74 56Q80 48 90 48Q100 48 106 56", 4.6) + tube("M44 66H76", 3.8) + line("M26 74L48 66M94 74L72 66", MOVING, 3.6),
  "accessory tower":
    grip("M36 79H84", 4.6) + tube("M60 78V28", 7) + [28, 42, 56, 70].map((y) => box(36, y, 48, 3.6, DARK, 1.5)).join("") + disc(60, 16.5, 11.5, MOVING) + pad("M44 37H76", 7.5) + line("M52 34.5V39.5M68 34.5V39.5", FAR, 1.6) + times(3, (i) => disc(46 + i * 14, 50, 6, i === 1 ? FRAME : DARK)) + times(4, (i) => kettlebell(42 + i * 12, 66, 4.4)),
  "accessory rack":
    tube("M36 78V23M84 78V23", 3.6) + [23, 37, 49.5, 63].map((y) => tube(`M33 ${y}H87`, 3)).join("") + grip("M29 78H91", 4) + disc(40, 12.5, 9, PAD) + disc(60, 12, 9.5, MOVING) + disc(80, 12.5, 9, PAD) + times(4, (i) => disc(40.5 + i * 13, 30.5, 5, DARK) + disc(41.5 + i * 12.3, 43.8, 4.2, i % 2 ? FRAME : DARK) + kettlebell(41.5 + i * 12.3, 57.5, 3.6) + kettlebell(41.5 + i * 12.3, 71.8, 3.9)) +
    line("M27.5 53V74M92.5 53V74", FRAME, 6),
  "accessory cart":
    line("M76 72L98 12", FAR, 3) + line("M70 72L88 8", FAR, 3) + box(28, 18, 12, 56, PAD, 5) + box(43, 26, 12, 48, MOVING, 5) + box(58, 14, 12, 60, DARK, 5) + [22, 30, 38, 46].map((y) => line(`M59.5 ${y}H68.5`, FRAME, 1.8)).join("") + tube("M18 76V44Q18 38 24 38H96Q102 38 102 44V76", 4.4) + tube("M18 56H102M18 72H102", 4) + disc(24, 77, 3.8, DARK) + disc(96, 77, 3.8, DARK),
  // Functional training
  "battle rope":
    [[46, 69, 32], [56, 61.5, 32], [49, 54, 31]].map(([x, y, r]) => rope(`M${x - r} ${y}A${r} 8.5 0 1 0 ${x + r} ${y}A${r} 8.5 0 1 0 ${x - r} ${y}Z`, 7)).join("") +
    rope("M78 70Q90 76 98 76", 7) + arm("M98 76H110", 7.5) + rope("M80 54Q94 56 100 64", 7) + arm("M99 63L108 70", 7.5),
  "rope trainer":
    tube("M49 78.4H80M53 70V78M76 64V78", 4.2) + tube("M50 8.5L67 48", 5.2) + grip("M47 14.6L56.5 11.5L62 17.5", 4) + rope("M49.4 18L62.5 47", 3.2) + rope("M42.6 16V68Q42.6 75 49 75L56 71", 3.4) + pulley(46.4, 15.6, 4.6) + pulley(49.6, 74, 3.6) +
    shape("M63.5 45L70.5 44L74 51.5L78 60L77.5 68L64 74.5L51.5 71L55.5 58L60.5 51.5Z", DARK) + disc(67, 58.5, 4.6, PAD) + line("M60.5 52L74 50.5", PAD, 1.4),
  "push sled":
    floor3 + move(0, times(2, (i) => { const z = i * 52 - 26, k = i ? FRAME : FAR; return (i ? slab3(PAD, DARK, 2, [0, 9, 0], [47, 61, -24], [55, 61, -24], [55, 61, 24], [47, 61, 24]) + face3(DARK, [57.5, 66, -22], [62.5, 66, -22], [62.5, 66, 22], [57.5, 66, 22]) + slab3(PAD, DARK, 2, [0, 9, 0], [65, 61, -24], [73, 61, -24], [73, 61, 24], [65, 61, 24]) : "") +
    weight3([39, 70.5, z * 0.9], 8.5, "zy", i ? 5 : 2) + line3(k, 3.4, [41, 70.3, z * 0.9], [i ? 47 : 81, 70.3, z * 0.9]) + line3(k, 3, [49, 61, z], [71, 61, z]) + [-1, 1].map((s) => curve3(k, 4.2, [60 + 8 * s, 74, z], [60 + 8 * s, 62, z], [60 + 20 * s, 52, z], [60 + 20 * s, 44, z], [60 + 10 * s, 32, z]) + curve3(DARK, 5, [60 + 17.9 * s, 42.7, z], [60 + 15.2 * s, 38.6, z], [60 + 10 * s, 32, z])).join("") +
    (i ? tube3(3.4, [73, 70, z * 0.9], [83, 70, z * 0.9]) : "") + weight3([86, 70.5, z * 0.9], 8.5, "zy"); }), -5),
  "tire flip trainer":
    shape("M16 54A44 28 0 0 1 104 54H80A20 12 0 0 0 40 54Z", DARK) + `<g transform="translate(60 54) scale(1 0.64)">${times(9, (i) => `<g transform="rotate(${-80 + i * 20})">${line("M0 -42.5V-38", FRAME, 3)}</g>`)}</g>` + tube("M12 77L34 70H86L108 77M20 70V46M100 70V46", 5) + box(15.5, 38, 25, 20, PAD, 3) + box(79.5, 38, 25, 20, PAD, 3) + [66, 60, 54].map((y) => box(43, y, 34, 5, DARK, 2.5)).join("") + tube("M60 54V46", 3.4) +
    disc(12, 76, 4, DARK) + disc(108, 76, 4, DARK),
  trampoline:
    tube("M34 66L24 79M86 66L96 79", 5) + disc(60, 41, 36, FRAME) + disc(60, 41, 31.5, PICTURE_BACKGROUND) + times(24, (i) => `<g transform="rotate(${i * 15} 60 41)">${line("M60 15V9.5", FRAME, 1.4)}</g>`) + disc(60, 41, 26.5, DARK) + disc(60, 41, 15, PAD) + disc(60, 41, 11.5, DARK),
  "boxing station":
    tube("M46 58V9H74V58", 4.4) + [31, 61].map((x) => box(x, 55, 28, 25, DARK, 7) + box(x, 61, 28, 3.2, MOVING, 0)).join("") + tube("M33 17H87M31 32H89M34 46H86", 3.2) + [[33, 17], [52, 18], [68, 18], [87, 17], [30, 32], [50, 34], [70, 34], [90, 32], [33, 47], [87, 47]].map(([x, y]) => disc(x, y, 7.6, DARK) + disc(x, y, 5.7, PAD) + disc(x, y, 1.9, PANEL)).join(""),
  "set of plyo boxes":
    floor3 + move(4, [[20, 20, 9, 12], [47, 36, 10, 14], [81, 56, 11, 17]].map(([x, h, a, b]) => far3(3, [x - b, 78, -b], [x + b, 78, -b]) + far3(3, [x - a, 78 - h, -a], [x - b, 78, -b]) + far3(3, [x + a, 78 - h, -a], [x + b, 78, -b]) + tube3(3.6, [x - b, 78, -b], [x - b, 78, b], [x + b, 78, b], [x + b, 78, -b]) + tube3(3.6, [x - a, 78 - h, a], [x - b, 78, b]) + tube3(3.6, [x + a, 78 - h, a], [x + b, 78, b]) + slab3(DARK, PAD, 3.5, [0, 3, 0], [x - a, 78 - h, -a], [x + a, 78 - h, -a], [x + a, 78 - h, a], [x - a, 78 - h, a])).join("")),
  "set of soft plyo boxes":
    [[12, 34, 20, 45], [40, 50, 58, 29], [40, 29, 58, 20]].map(([x, y, w, h]) => shape(`M${x} ${y + 1}L${x + 10} ${y - 8}H${x + w + 10}L${x + w} ${y + 1}Z`, FRAME) + shape(`M${x + w} ${y}L${x + w + 10} ${y - 8}V${y + h - 8}L${x + w} ${y + h}Z`, DARK) + box(x, y, w, h, PAD, 0.5)).join("") +
    line("M64 21.5L55 29.5V48M88 21.5L79 29.5V48", PANEL, 3) + line("M13 47H31M13 65H31", PANEL, 3),
  "training rig":
    grip("M6 79H20M34 79H46M74 79H86M100 79H114", 3.8) + line("M12 78V22Q12 14 20 14H32Q40 14 40 22V78M80 78V22Q80 14 88 14H100Q108 14 108 22V78", DARK, 4.6) + tube("M33 14L42 5.5H78L87 14", 3.6) + grip("M46.5 8L51 17.5H69L73.5 8M49 13H71", 2.4) + stack(86, 24) + pulley(108, 40, 4) +
    [34, 50, 66].map((y, i) => tube(`M14 ${y}H38`, 3.4) + (i < 2 ? disc(20.5, y - 7, 5, i ? DARK : MOVING) + disc(31.5, y - 7, 5, i ? MOVING : DARK) : kettlebell(20, y - 6, 4) + kettlebell(31, y - 6, 4))).join("") + cable("M55 17V36M65 17V36") + handle(55, 36) + handle(65, 36),
  "pull-up tower":
    floor3 + move(-7, curve3(FRAME, 5, [52, 78, -20], [52, 26, -24], [52, 15, -12]) + curve3(FRAME, 5, [88, 78, -20], [88, 26, -24], [88, 15, -12]) + curve3(FRAME, 5.4, [47, 18, -12], [58, 13, -12], [82, 13, -12], [93, 18, -12]) +
    bend3(DARK, 3.4, [49, 16, -11], [52, 9.5, -4], [62, 8.5, -4], [65, 13.5, -11]) + bend3(DARK, 3.4, [91, 16, -11], [88, 9.5, -4], [78, 8.5, -4], [75, 13.5, -11]) + tube3(4.4, [52, 47, -23], [88, 47, -23]) + back3(60, 80, 32, 58, -20) +
    [[52, 47], [88, 93]].map(([x, foot]) => line3(DARK, 6, [x, 78, -20.5], [x, 78, -19.5]) + tube3(3.8, [x, 69, -20], [x, 69, -13], [(x + foot) / 2, 74, 16]) + line3(DARK, 4, [x, 67.6, -9], [(x + foot) / 2 + (x - foot) * 0.1, 70.6, 7]) + tube3(4.6, [x, 50, -22], [x, 50, 12]) + tube3(4.6, [x, 50, 6], [foot, 77, 24]) + line3(DARK, 6, [foot, 78, 23.5], [foot, 78, 24.5]) +
    slab3(DARK, FRAME, 5, [0, 2.5, 0], [x - 4, 44, -16], [x + 2.5, 44, -16], [x + 2.5, 44, -4], [x - 4, 44, -4]) + grip3([x, 48, 12], [x, 32, 13]) + tube3(3, [x, 51, 8], [x, 57, 10]) + grip3([x, 57, 10], [x, 57.5, 24])).join(""), -1.5),
  "assisted pull-up and dip machine":
    floor3 + move(-6, tower3(56, 22, -30, 22, 10) + tube3(4.4, [54, 26, -22], [86, 26, -22]) + [54, 86].map((x) => bend3(FRAME, 5, [x, 78, -14], [x, 45, -14], [x, 30, -21], [x, 26.5, -22]) + tube3(4.6, [x, 30, -20], [x, 15, -9])).join("") + tube3(5, [54, 15, -9], [86, 15, -9]) + bend3(DARK, 3.8, [64, 15, -8], [63, 8.5, 3], [53, 7, 3], [39, 11, 2]) + cap3([39, 11, 2]) + bend3(DARK, 3.8, [76, 15, -8], [77, 8.5, 3], [87, 7, 3], [101, 11, 2]) + cap3([101, 11, 2]) + tube3(4.4, [54, 46, -16], [86, 46, -16]) + arm3(4.8, [70, 66, -22], [70, 62, 0]) + seat3(59, 81, 57, -6, 14, 4) +
    grip3([54, 45, -13], [53, 45, 13]) + grip3([86, 45, -13], [87, 45, 13]) + tube3(5, [54, 78, -30], [54, 78, 26]) + tube3(5, [86, 78, -30], [86, 78, 26]) + tube3(4.4, [54, 78, 4.6], [86, 78, 4.6]) + tube3(4.8, [54, 78, 24], [54, 69, 24]) + tube3(4.8, [86, 78, 24], [86, 69, 24]) + slab3(DARK, PAD, 3, [0, 2, 0], [48, 67, 18], [60, 67, 18], [60, 67, 30], [48, 67, 30]) + slab3(DARK, PAD, 3, [0, 2, 0], [80, 67, 18], [92, 67, 18], [92, 67, 30], [80, 67, 30]), -1.5),
  "assisted pull-up and dip machine with four steps":
    floor3 + move(-9, tube3(5, [50, 78, -18], [50, 24, -18]) + tube3(5, [80, 78, -18], [80, 24, -18]) + tube3(5, [50, 78, -18], [80, 78, -18]) + tube3(6.4, [50, 31, -18], [80, 31, -18]) + tube3(3.6, [50, 40, -18], [80, 40, -18]) +
    bend3(DARK, 3.6, [80, 11, 4], [72, 9.5, 4], [72, 14, -8]) + curve3(FRAME, 5, [50, 25, -18], [50, 17, -14], [50, 11, 4]) + curve3(FRAME, 5, [80, 25, -18], [80, 17, -14], [80, 11, 4]) + bend3(DARK, 3.6, [48, 11, 4], [42, 8, 4], [31, 11, 5]) + cap3([31, 11, 5]) + bend3(DARK, 3.6, [52, 11, 4], [57, 9.5, 4], [57, 13.6, -7]) + cap3([57, 13.6, -7], 1.9) + bend3(DARK, 3.6, [82, 11, 4], [88, 8, 4], [99, 11, 5]) + cap3([99, 11, 5]) +
    beside3(92, 30, -5, 12, 26) + arm3(4.8, [65, 64, -20], [65, 61, 0]) + seat3(54, 76, 57, -10, 10, 4) + grip3([50, 45, -18], [50, 45, 10]) + grip3([80, 45, -18], [80, 45, 10]) + tube3(5, [50, 78, -18], [50, 78, 18]) + tube3(5, [80, 78, -18], [80, 78, 18]) +
    [50, 80].map((x) => tube3(4, [x, 78, 12], [x, 65, 12]) + slab3(DARK, PAD, 3, [0, 2, 0], [x - 6, 63, 7], [x + 6, 63, 7], [x + 6, 63, 18], [x - 6, 63, 18]) + tube3(4, [x, 78, 16], [x, 74, 30]) + slab3(DARK, PAD, 3, [0, 2, 0], [x - 6, 72, 25], [x + 6, 72, 25], [x + 6, 72, 36], [x - 6, 72, 36])).join(""), -1.5),
  // Recovery
  "massage chair":
    floor3 + shape("M15 70L34 61L74 74V80L58 83L15 75Z", FRAME) + shape("M17 43.5C8 18 13 7 30 5.5C52 3.5 78 14 95 38C107 55 107 73 95 74H60L24 52Z", DARK) + shape("M23 28C20 14 26 10.5 36 10.5C54 10 68 18 78 32L93 52L90 66H56L34 40Z", PAD) +
    line("M51 17Q62 24 68 39", DARK, 1.6) + line("M31 23L43 21", FRAME, 14) + line("M27 26.5L47 23.4", PAD, 1.2) + line("M66 50L83 45", FRAME, 10) + shape("M75.6 23L85 30Q87 31.8 85.6 33.8L84 36Q82.6 37.6 80.6 36.2L72 29.4Z", PANEL) + times(3, (i) => disc(77.4 + i * 2.4, 28.8 + i * 1.8, 0.7, DARK)) +
    [69, 79.5, 90].map((x, i) => line(`M${x} ${61 - i * 3}V${74 - i * 2.5}`, PAD, 9) + line(`M${x - 5.2} ${59 - i * 3}V${76 - i * 2.5}`, DARK, 1.6)).join("") +
    shape("M17 34C19 24 30 26 42 33C62 45 72 62 66 75C62 83 42 74 29 63C19 54 15 42 17 34Z", DARK) + line("M21 29.6C27 26 36 30 42 33.6C60 45 69 59 66 71", FRAME, 1.2) + shape("M16.8 42C22 58 36 69 61 79.4C40 78 20 64 16.8 42Z", PANEL) +
    grip("M49 42L52 38", 3) + screen(43, 28, 16, 11, 12),
  "massage recliner":
    tube("M14 78Q34 48 78 56M36 62Q74 54 104 78", 6) + pad("M44 54L24 18", 9.5) + pad("M27 25L22.5 16", 12.5) + pad("M46 56L78 44L100 66", 9.5) + grip("M46 40Q58 33 72 36", 6) + tube("M60 37L64 52", 3.6),
  "pair of leg sleeves":
    grip("M42 79H78", 4.4) + tube("M60 78V9M34 11H86", 4.4) + [-1, 1].map((s) => shape(`M${60 + s * 14} 13H${60 + s * 34}L${60 + s * 33} 56L${60 + s * 46} 64Q${60 + s * 49} 71 ${60 + s * 43} 72H${60 + s * 18}Z`, PAD) + times(4, (i) => line(`M${60 + s * (15.2 + i * 0.8)} ${23 + i * 10}H${60 + s * 32.8}`, FRAME, 1.8)) + line(`M${60 + s * 24} 13V9`, DARK, 3)).join("") + box(51.5, 22, 17, 21, DARK, 4) + box(54.5, 26, 11, 7, MOVING, 1.5),
  "stretching bench":
    floor3 + curve3(DARK, 4, [30, 44, -11], [18, 78, -12], [40, 78, -12]) + line3(DARK, 4, [40, 78, -12], [98, 78, -12]) + line3(PANEL, 6, [34, 44, 0], [92, 74, 0]) + line3(DARK, 4, [94, 78, -13], [94, 78, 14]) + pad3([-2, 5, 0], [26, 26, -11], [26, 26, 11], [79.5, 54.7, 11], [79.5, 54.7, -11]) + pad3([-1, 3, 0], [27, 20, -10], [27, 20, 10], [40, 27, 10], [40, 27, -10]) + tube3(4, [84, 66, 0], [96, 58, 0]) + roller3([97, 56, -12], [97, 56, 12], 4.3) + roller3([87.5, 71.5, -12], [87.5, 71.5, 12], 4.3) + curve3(DARK, 4, [30, 44, 13], [18, 78, 14], [40, 78, 14]) + line3(DARK, 4, [40, 78, 14], [98, 78, 14]),
  "seated stretcher":
    floor3 + move(0, slab3(DARK, PAD, 3.5, [0, 2, 0], [74, 77, -16], [104, 77, -16], [104, 77, 14], [74, 77, 14]) + line3(DARK, 7, [16, 70, 0], [12, 78, 0]) + line3(PANEL, 7.5, [18, 70, 0], [78, 70, 0]) + tube3(5.4, [74, 72, 0], [80, 42, 0]) + pad3([0, 4.5, 0], [22.5, 51.5, -9], [47.5, 59.6, -9], [47.5, 59.6, 9], [22.5, 51.5, 9]) + tube3(4, [69, 70, 0], [69, 64, 0]) + roller3([69, 64, -12], [69, 64, 12], 5.4) +
    curve3(DARK, 4.4, [87, 40, -8], [91, 13, -15], [93, 7, 0], [91, 13, 15], [87, 40, 8]) + pad3([0, 5, 0], [64, 41, -8], [90, 38, -10], [90, 38, 10], [64, 41, 8]), -2),
  "stretch stool":
    floor3 + curve3(FRAME, 4.6, [32, 32, -6], [18, 74, -14], [34, 80, -14], [58, 77, 0]) + tube3(5, [54, 76, 0], [104, 77, 0]) + line3(DARK, 6.4, [104, 76, -5], [104, 76, 5]) + tube3(6.4, [66, 75, 0], [64, 50, 0]) + curve3(DARK, 3.6, [36, 27, -14], [64, 20, -14], [73, 33, -14], [66, 41, -14], [52, 38, -14]) + cap3([51.5, 38, -14], 2) +
    slab3(DARK, PAD, 3.5, [-1.5, 2, 0], [19, 15.6, -18], [40, 29, -18], [40, 29, 18], [19, 15.6, 18]) + line3(FRAME, 2.2, [30, 22, -10], [30, 22, 10]) + curve3(FRAME, 5, [32, 34, 6], [18, 74, 14], [34, 80, 14], [58, 77, 0]) + line3(DARK, 4.4, [88, 68, -9], [88, 68, 9]) + tube3(4, [88, 76, 0], [88, 68, 0]) +
    pad3([0, 5, 0], [52, 52, -9], [80, 40, -12], [80, 40, 12], [52, 52, 9]) + curve3(DARK, 3.6, [36, 28, 15], [64, 21, 15], [73, 34, 15], [66, 42, 15], [52, 39, 15]) + cap3([51.5, 39, 15], 2),
  "stretch cage":
    far("M50.5 32L42.5 18M55.2 32L48.5 10M60 32V8M64.8 32L71.5 10M69.5 32L77.5 18M52.8 24H67.2M44 32H76", 2) + tube("M36 74V28Q36 5 60 5Q84 5 84 28V74", 4) + tube("M44 72V30Q44 12 60 12Q76 12 76 30V72M44 45H76", 2.8) + times(5, (i) => tube(`M36 ${26 + i * 9.5}H44M76 ${26 + i * 9.5}H84`, 2.4)) + box(50, 33, 20, 11, DARK, 1.5) + times(4, (i) => box(52.2 + i * 4.2, 35, 3, 7, PANEL, 0.6)) + far("M47.5 70V54.5Q47.5 51 50.5 50L56 48.5M51.5 70V57.5Q51.5 54.5 53.5 54L56 53.2M72.5 70V54.5Q72.5 51 69.5 50L64 48.5M68.5 70V57.5Q68.5 54.5 66.5 54L64 53.2M56 46V70M64 46V70", 1.8) + box(55.4, 54, 9.2, 13, DARK, 1.2) +
    shape("M38 69H82L87 77H33Z", PAD) + grip("M34 78.5H86", 3.4) + line("M60 69V77", FRAME, 0.9),
  "recovery station":
    shape("M49 67H71L79 79H41Z", DARK) + line("M43.5 77.5L47.5 71.5M76.5 77.5L72.5 71.5M53 77.5H67", PANEL, 2.8) + tube("M60 71V30", 5.4) + times(3, (i) => disc(60, 41 + i * 4, 1.1, DARK)) + box(48, 3, 24, 34, DARK, 2.6) + box(50.4, 5.4, 19.2, 29.2, MOVING, 1.2) + box(44, 53, 32, 4, DARK, 1.6) + pad("M49 50.8H56", 4) +
    tube("M46 46H74", 2.6) + arm("M44 40V49", 5) + disc(44, 38, 3.8, PAD) + arm("M76 40V49", 5) + disc(76, 38, 3.8, PAD) + line("M76 52Q82 56 77.5 60Q73 64 78 68Q81 70 80 73", FRAME, 1.7),
  "fitness hub":
    grip("M40 79H80", 5) + box(46, 46, 28, 32, PAD, 5) + line("M51 53V71", FRAME, 1.8) + tube("M60 46V41", 6) + box(43, 3, 34, 39, DARK, 3) + box(46, 6, 28, 33, MOVING, 1.5),
} satisfies Record<string, string>;

export type EquipmentPicture = keyof typeof PICTURES;

export const wrapPicture = (picture: EquipmentPicture) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">${PICTURES[picture].startsWith("<ellipse") ? "" : FLOOR}${PICTURES[picture]}</svg>`;
