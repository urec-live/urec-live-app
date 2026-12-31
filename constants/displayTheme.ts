/** Color roles derived from the Railform theme rules; layout and typography stay screen-owned. */
export type ThemeSource = 'gym' | 'original' | 'custom';
export type AppearancePreference = 'light' | 'dark' | 'system';
export const BACKGROUND_OPTIONS = [
  { value: 'none', title: 'None', description: 'Just your theme' },
  { value: 'soft', title: 'Soft shapes', description: 'Airy, rounded forms' },
  { value: 'geometry', title: 'Geometry', description: 'Clean lines and angles' },
  { value: 'stars', title: 'Hazy stars', description: 'A quiet celestial glow' },
  { value: 'petals', title: 'Petals', description: 'Soft, flowing blooms' },
  { value: 'contours', title: 'Contours', description: 'Sculpted, layered lines' },
] as const;
export type BackgroundPattern = typeof BACKGROUND_OPTIONS[number]['value'];
export interface DisplayPreferences {
  background: BackgroundPattern;
  source: ThemeSource;
  appearance: AppearancePreference;
  customAccent: string | null;
}
export const DISPLAY_STORAGE_KEY = 'rackhaven:display:v1';
export const DEFAULT_DISPLAY: DisplayPreferences = { source: 'gym', appearance: 'system', customAccent: null, background: 'none' };
export const ORIGINAL_ACCENT = '#CCFF35';
export const ORIGINAL_LIGHT_ACCENT = '#31594B';
export const DEFAULT_CUSTOM_ACCENT = '#2D63FF';

export function normalizeAccent(value: unknown): string | null {
  return typeof value === 'string' && /^#?[\da-f]{6}$/i.test(value.trim())
    ? `#${value.trim().replace(/^#/, '').toUpperCase()}` : null;
}
export function parseDisplayPreferences(raw: string | null): DisplayPreferences {
  try {
    const value = JSON.parse(raw ?? 'null');
    return {
      source: ['gym', 'original', 'custom'].includes(value?.source) ? value.source : 'gym',
      appearance: ['light', 'dark', 'system'].includes(value?.appearance) ? value.appearance : 'system',
      customAccent: normalizeAccent(value?.customAccent),
      background: BACKGROUND_OPTIONS.some(option => option.value === value?.background) ? value.background : 'none',
    };
  } catch { return { ...DEFAULT_DISPLAY }; }
}
function rgb(hex: string): number[] {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}
export function mixColor(from: string, to: string, amount: number): string {
  const a = rgb(from), b = rgb(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('').toUpperCase();
}
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(value => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
export function contrastRatio(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function readable(color: string, backgrounds: string[], dark: boolean, minimum = 4.5): string {
  const target = dark ? '#FAFAF2' : '#151715';
  for (let step = 0; step <= 100; step++) {
    const candidate = mixColor(color, target, step / 100);
    if (backgrounds.every(background => contrastRatio(candidate, background) >= minimum)) return candidate;
  }
  return target;
}
export function createDisplayColors(seed: string, dark: boolean, palette?: { secondary?: string | null; surface?: string | null }) {
  seed = normalizeAccent(seed) ?? ORIGINAL_ACCENT;
  const secondarySeed = normalizeAccent(palette?.secondary);
  const canvas = dark ? '#151715' : '#FFFFFF';
  const paper = dark ? '#20251F' : '#FFFFFF';
  const forest = dark ? '#FAFAF2' : '#151715';
  const pale = seed === ORIGINAL_ACCENT ? (dark ? '#2B2B2B' : '#F0F0F0') : mixColor(paper, seed, dark ? 0.13 : 0.09);
  const accent = seed === ORIGINAL_ACCENT && !dark ? ORIGINAL_LIGHT_ACCENT : seed;
  // A restrained brand wash keeps the canvas tied to the active theme.
  const canvasGradient = [
    mixColor(canvas, accent, dark ? 0.10 : 0.09),
    mixColor(canvas, accent, dark ? 0.035 : 0.025),
    canvas,
  ] as const;
  const green = readable(accent, [canvas, paper, pale, ...canvasGradient], dark);
  let primary = dark ? readable(accent, [paper], true, 3) : accent;
  const onPrimary = contrastRatio(primary, '#151715') >= contrastRatio(primary, '#FAFAF2') ? '#151715' : '#FAFAF2';
  // Mid-luminance seeds can fail with both off-white and charcoal text.
  // Adjust only the action ramp, preserving the user's original seed.
  if (contrastRatio(primary, onPrimary) < 4.5) {
    primary = readable(primary, [onPrimary], onPrimary === '#151715');
  }
  return {
    canvas, canvasGradient, paper, forest, green, pale,
    onPale: dark ? '#FFFFFF' : green,
    muted: dark ? '#B6C0B2' : '#4D564E',
    line: dark ? '#414B3D' : '#D7DED4',
    cardOutline: readable(mixColor(green, pale, 0.3), [paper, pale], dark, 3),
    outline: dark ? '#9BA694' : '#798479',
    lime: primary, primary, onPrimary, seed,
    secondarySeed,
    // Shared empty/activity ramp keeps calendar cells and weekly bars consistent.
    activityEmpty: mixColor(dark ? '#414B3D' : '#D7DED4', dark ? '#B6C0B2' : '#4D564E', 0.35),
    activityRamp: [mixColor(paper, green, 0.44), mixColor(paper, green, 0.74), green] as const,
    // Secondary highlights are used by the large, bold Profile streak numbers (3:1 contrast).
    amber: secondarySeed ? readable(secondarySeed, [canvas, paper, pale], dark, 3) : dark ? '#F8CB81' : readable('#FFD889', [canvas, paper, pale], false, 3),
    success: dark ? '#9CE8B5' : '#145A3B',
    successFill: dark ? '#18382A' : '#E4F4E9',
    warning: dark ? '#F8CB81' : '#744407',
    warningFill: dark ? '#3C2D19' : '#FFF0D5',
    error: dark ? '#FFB6B7' : '#982D34',
    onError: dark ? '#151715' : '#FAFAF2',
    onInfo: dark ? '#151715' : '#FAFAF2',
    errorFill: dark ? '#42272A' : '#FCE9E9',
    info: dark ? '#B5D5FF' : '#1D4F91',
    infoFill: dark ? '#203550' : '#E8F0FD',
    // Preserve hero geometry while resolving its surface and text for each appearance.
    hero: pale, onHero: forest, heroMuted: dark ? "#B6C0B2" : "#4D564E",
  };
}
export type AppColors = ReturnType<typeof createDisplayColors>;
