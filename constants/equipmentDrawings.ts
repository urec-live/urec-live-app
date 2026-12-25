import type { EquipmentKind } from "../utils/equipmentKind";

// Drawn for this app. Two sets, one picture per kind of machine (utils/equipmentKind.ts):
//  - GLYPHS: white icons on the map's round badges. The map needs bitmaps, so after changing one (or
//    a color) run `node scripts/render-equipment-icons.mjs`, which writes assets/equipment/.
//  - DRAWINGS: the placeholder picture on a machine's card until staff upload a real one.
// Both hold the inside of an <svg>; `wrapBadge` and `wrapDrawing` add the rest.

/** Badge icons on a 32 x 32 square, drawn with thick lines so they still read at 14 px. */
export const GLYPHS: Record<EquipmentKind | "wrench", string> = {
  treadmill: `<path d="M3.5 25.5H28.5" stroke-width="4.6"/><path d="M25.5 23L21.5 7H13.5" stroke-width="3.4"/>`,
  climber: `<path d="M4 28V22.5H10V17H16V11.5H22V6H28V28Z" fill="#fff" stroke-width="1.5"/>`,
  rower: `<circle cx="19" cy="7" r="3.2" fill="#fff" stroke="none"/><path d="M20 12.5L21.5 21.5L12.5 19L6 23.5M19.5 14L9 14.5M4 28H28"/>`,
  bike: `<circle cx="7.5" cy="21.5" r="4.7"/><circle cx="24.5" cy="21.5" r="4.7"/><path d="M7.5 21.5L12 12.5H21L24.5 21.5M12 12.5L16.5 21.5L21 12.5L20 8H23.5M10 9.5H14" stroke-width="2.4"/>`,
  elliptical: `<circle cx="9.5" cy="20.5" r="6"/><path d="M9.5 20.5L28 26.5M16.5 4.5L22.5 24.5" stroke-width="3"/>`,
  cable: `<path d="M7 28V4.5H20M3.5 28H11"/><circle cx="21" cy="7" r="3" fill="#fff" stroke="none"/><path d="M21 8V18M21 18L15.5 25.5H26.5Z"/>`,
  core: `<circle cx="8" cy="9.5" r="3.4" fill="#fff" stroke="none"/><path d="M10 15Q12.5 23 19 23.5L24.5 15.5L28 23.5" stroke-width="3.6"/><path d="M4 28.5H28"/>`,
  legs: `<path d="M8 5L19.5 13L15.5 26H23.5" stroke-width="5.4"/>`,
  upper: `<path d="M3.5 6H28.5" stroke-width="3"/><path d="M5 3V9M27 3V9" stroke-width="3.4"/><circle cx="16" cy="12.5" r="3.2" fill="#fff" stroke="none"/><path d="M9 6.5L10 16L16 19.5L22 16L23 6.5M16 19.5V28.5" stroke-width="3.2"/>`,
  machine: `<path d="M7 28V4H25V28M4 28H28"/><path d="M16 4V13" stroke-width="2"/><path d="M12 14.5H20M12 19H20M12 23.5H20" stroke-width="3.2"/>`,
  weights: `<path d="M4 13V19M28 13V19" stroke-width="3"/><path d="M9.5 9V23M22.5 9V23" stroke-width="4.6"/><path d="M10 16H22" stroke-width="3.4"/>`,
  rack: `<path d="M9 28V4M23 28V4M5.5 28H12.5M19.5 28H26.5"/><path d="M2.5 12H29.5" stroke-width="2.2"/><path d="M4.5 7.5V16.5M27.5 7.5V16.5" stroke-width="3.4"/>`,
  bench: `<path d="M5 19.5H15.5L26 7.5" stroke-width="4.8"/><path d="M8 21V28M18.5 18L22 28M5 28H25" stroke-width="2.6"/>`,
  functional: `<path d="M11 13C8 4 24 4 21 13" stroke-width="3.4"/><path d="M11 12.5H21C28 18.5 25.5 28 21 28H11C6.5 28 4 18.5 11 12.5Z" fill="#fff" stroke-width="1"/>`,
  pullup: `<path d="M3 5H29" stroke-width="3"/><circle cx="16" cy="10.5" r="3.2" fill="#fff" stroke="none"/><path d="M8.5 5.5L10.5 14.5L16 17L21.5 14.5L23.5 5.5M16 17V22.5L12.5 29M16 22.5L19.5 29" stroke-width="3"/>`,
  stretch: `<circle cx="11.5" cy="7.5" r="3.3" fill="#fff" stroke="none"/><path d="M11 13.5L8 24.5H28M11.5 14.5L23.5 19.5" stroke-width="3.4"/>`,
  storage: `<path d="M5.5 4V28M26.5 4V28M5.5 14.5H26.5M5.5 25H26.5"/><path d="M10.5 10H15M18.5 10H21.5M10.5 20.5H13.5M17 20.5H21.5" stroke-width="4.2"/>`,
  wrench: `<path d="M7.5 25L17 15.5" stroke-width="5.4"/><path d="M27.3 9.2L22.6 13.1L18.9 9.4L22.8 4.7A7.2 7.2 0 1 0 27.3 9.2Z" fill="#fff" stroke-width="1"/>`,
};


// Shared colors of the drawings: frame, padding, and light parts. `C` is the family's color.
const D = "#33443C", M = "#8A9A92", L = "#C9D4CE", C = "COLOR";
const floor = `<ellipse cx="60" cy="83" rx="50" ry="4.5" fill="#1D3828" opacity="0.09"/>`;
const line = (d: string, color: string, width: number) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const box = (x: number, y: number, w: number, h: number, color: string, r = 2) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const disc = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const plate = (x: number, y: number, r: number, color = D) => disc(x, y, r, color) + disc(x, y, r * 0.62, M) + disc(x, y, r * 0.2, L);
/** A stack of weight plates in its guard, as on selectorized machines. */
const stack = (x: number, y: number) =>
  box(x, y, 17, 82 - y, D, 3) + box(x + 2.5, y + 3, 12, 76 - y, L, 1) +
  [0, 1, 2, 3, 4, 5].map((i) => box(x + 3.5, 74 - i * 5, 10, 3.6, i < 3 ? M : C, 1)).join("");

/** Side views on a 120 x 90 canvas. */
export const DRAWINGS: Record<EquipmentKind, string> = {
  treadmill:
    line("M88 70L78 22", D, 5) + line("M80 40H58", D, 4) + box(14, 68, 88, 9, D, 4.5) + box(18, 65.5, 72, 4.5, C, 2.2) +
    disc(20, 78, 3.5, M) + disc(96, 78, 3.5, M) + `<path d="M66 12L88 18L86 27L64 21Z" fill="${D}"/><path d="M69 14.5L84 18.6L83 23L68 19Z" fill="${C}"/>`,
  climber:
    `<path d="M22 80V66H38V54H54V42H70V80Z" fill="${C}"/>` + line("M22 66H38M38 54H54M54 42H70", L, 3) + box(70, 38, 22, 42, D, 3) +
    line("M88 40L82 14M82 14H70M84 26L46 30L36 44", D, 4) + `<path d="M72 8L92 10L91 20L73 18Z" fill="${D}"/>` + box(76, 11, 11, 5, C, 1),
  rower:
    line("M34 66H108", D, 5) + line("M36 68L30 80M100 67L104 80M22 80H40M96 80H112", D, 4) + disc(26, 56, 17, D) + disc(26, 56, 12, C) +
    disc(26, 56, 4, L) + box(70, 54, 22, 6, C, 3) + line("M74 60V65M88 60V65", D, 3) + line("M40 48H62", M, 2) + line("M62 42V54", D, 4) +
    line("M28 40L38 22", D, 4) + box(32, 12, 16, 11, D, 2),
  bike:
    disc(34, 60, 19, D) + disc(34, 60, 14.5, L) + disc(34, 60, 6, C) + line("M34 60L58 62L84 78M58 62L50 26M66 64L76 34", D, 5) +
    line("M20 80H48M72 80H100", D, 5) + line("M50 26L38 20M38 20L32 26", D, 4) + `<path d="M66 28H90C90 34 84 36 76 36C70 36 66 33 66 28Z" fill="${C}"/>` +
    disc(60, 64, 8, M) + line("M60 64L68 74M64 75H73", D, 3.5) + box(42, 13, 14, 9, D, 2),
  elliptical:
    disc(30, 58, 19, D) + disc(30, 58, 13, C) + disc(30, 58, 4, L) + line("M22 80H104", D, 5) + line("M34 66L92 74", D, 4) +
    box(56, 64, 26, 5, C, 2.5) + line("M36 50L98 62", M, 4) + box(72, 52, 24, 5, C, 2.5) + line("M62 78L56 20", D, 5) +
    line("M66 66L70 14M80 56L46 16", M, 3.5) + box(46, 12, 18, 10, D, 2),
  cable:
    line("M18 80V12H102V80", D, 5) + line("M8 80H30M90 80H112", D, 5) + stack(20, 26) + stack(83, 26) + disc(46, 20, 5, M) + disc(74, 20, 5, M) +
    line("M46 24V48M74 24V48", D, 1.8) + `<path d="M46 47L39 58H53ZM74 47L67 58H81Z" fill="none" stroke="${C}" stroke-width="4" stroke-linejoin="round"/>`,
  core:
    line("M22 80H98M36 80L44 58M84 80L74 52", D, 5) + line("M34 62L64 54", C, 10) + line("M70 50L92 24", C, 10) + line("M40 62L28 72", D, 4) +
    line("M20 72H36", M, 8) + line("M92 24L100 32M94 18H106", D, 4),
  legs:
    line("M14 80H106M26 80L40 62M92 80L70 24", D, 5) + line("M22 40L42 66", C, 10) + line("M44 68L62 66", C, 9) + line("M54 60L88 28", M, 4) +
    `<path d="M76 14L104 38L98 45L70 21Z" fill="${D}"/><path d="M79 18L99 35L96 39L76 22Z" fill="${C}"/>` + plate(80, 52, 12),
  upper:
    stack(90, 14) + line("M98 14H58L52 26M52 26V44", D, 5) + line("M26 80H92M46 80V64", D, 5) + line("M34 62H56", C, 9) + line("M62 58L68 28", C, 10) +
    line("M52 40L34 42M34 34V50", D, 5) + line("M62 14V20", M, 3),
  machine:
    stack(80, 14) + line("M88 14H40V26", D, 5) + line("M24 80H90M40 80V62", D, 5) + line("M28 60H50", C, 9) + line("M58 56V28", C, 10) + line("M40 26L30 40", D, 4) + disc(40, 20, 5, M),
  weights:
    `<path d="M16 34L104 34L98 46L22 46Z" fill="${M}"/><path d="M12 58L108 58L102 71L18 71Z" fill="${M}"/>` + line("M24 30L18 80M96 30L102 80M10 80H28M92 80H110", D, 5) +
    [30, 52, 74].map((x) => box(x, 24, 5, 16, D, 1.5) + box(x + 11, 24, 5, 16, D, 1.5) + box(x + 4, 30, 8, 4, C, 1)).join("") +
    [26, 51, 76].map((x) => box(x, 46, 6, 20, D, 2) + box(x + 13, 46, 6, 20, D, 2) + box(x + 5, 54, 9, 4.5, C, 1)).join(""),
  rack:
    line("M30 80V10M90 80V10M30 12H90", D, 6) + line("M18 80H42M78 80H102", D, 6) + line("M6 34H114", M, 3.5) + box(10, 20, 6, 28, C, 2) + box(17, 24, 4, 20, D, 2) +
    box(104, 20, 6, 28, C, 2) + box(99, 24, 4, 20, D, 2) + line("M30 38H36M90 38H84", D, 4) + line("M30 62H44M90 62H76", C, 4),
  bench:
    line("M20 80H40M84 80H104M30 80V60M94 80L72 58M30 66H76", D, 5) + line("M24 54H54", C, 11) + line("M64 50L92 18", C, 11) + line("M74 60L82 34", M, 4),
  functional:
    `<path d="M24 36H64V80H24Z" fill="${C}"/><path d="M24 36L34 26H74L64 36Z" fill="${L}"/><path d="M64 36L74 26V70L64 80Z" fill="${D}"/>` + box(36, 50, 16, 5, L, 2.5) +
    `<path d="M84 60C80 44 104 44 100 60" fill="none" stroke="${D}" stroke-width="5"/>` + disc(92, 68, 13, D) + disc(92, 68, 5.5, C),
  pullup:
    line("M36 80V12M84 80V12M26 80H50M70 80H94", D, 6) + line("M24 14H96M24 14L18 20M96 14L102 20", D, 4.5) + line("M36 46H62M84 46H58", M, 4) +
    line("M52 44H64M68 44H78", C, 7) + line("M60 26V38", C, 13) + line("M42 74H78", D, 4),
  stretch:
    box(12, 68, 96, 9, C, 4.5) + disc(40, 26, 8, D) + line("M40 40L34 62", D, 11) + line("M36 62H92", D, 9) + line("M42 42L78 56", M, 6) + line("M92 62V52", D, 7),
  storage:
    line("M24 80V12M96 80V12", D, 5) + line("M24 34H96M24 56H96M24 78H96", M, 4) + disc(38, 25, 7, C) + disc(55, 25, 7, D) + box(68, 18, 20, 14, L, 2) +
    box(30, 42, 24, 12, D, 2) + disc(70, 47.5, 7, C) + disc(86, 48.5, 6, M) + box(30, 62, 54, 5, C, 2.5) + box(30, 69, 54, 5, D, 2.5),
};

export const wrapDrawing = (kind: EquipmentKind, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">${floor}${DRAWINGS[kind].replaceAll(C, color)}</svg>`;

/** A round badge, 36 across on a 40 x 40 square that leaves room for its shadow. */
export const wrapBadge = (glyph: string, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="0.8" stdDeviation="0.8" flood-color="#13291B" flood-opacity="0.35"/></filter><circle cx="20" cy="20" r="16.8" fill="${color}" stroke="#fff" stroke-width="2.4" filter="url(#s)"/><g transform="translate(9 9) scale(0.6875)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></svg>`;
