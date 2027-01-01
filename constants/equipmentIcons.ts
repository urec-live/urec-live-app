import type { EquipmentKind } from "../utils/equipmentKind";

// The white icons on the map's round badges, drawn for this app: one per kind of machine
// (utils/equipmentKind.ts). The map needs bitmaps, so after changing one (or a color) run
// `node scripts/render-equipment-icons.mjs`, which writes assets/equipment/.
// The pictures in the machine bubble are in constants/equipmentPictures.ts.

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

/** A round badge, 36 across on a 40 x 40 square that leaves room for its shadow. */
export const wrapBadge = (glyph: string, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="0.8" stdDeviation="0.8" flood-color="#13291B" flood-opacity="0.35"/></filter><circle cx="20" cy="20" r="16.8" fill="${color}" stroke="#fff" stroke-width="2.4" filter="url(#s)"/><g transform="translate(9 9) scale(0.6875)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></svg>`;
