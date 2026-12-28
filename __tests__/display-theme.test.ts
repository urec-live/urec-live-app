import { contrastRatio, createDisplayColors, DEFAULT_DISPLAY, normalizeAccent, ORIGINAL_ACCENT, ORIGINAL_LIGHT_ACCENT, parseDisplayPreferences } from '@/constants/displayTheme';

describe('display color roles', () => {
  it('recovers safely from old, malformed or invalid saved preferences', () => {
    for (const raw of [null, 'invalid', 'null', '[]', '{"source":"unexpected","appearance":"blue","customAccent":"red"}']) {
      expect(parseDisplayPreferences(raw)).toEqual(DEFAULT_DISPLAY);
    }
    expect(parseDisplayPreferences('{"source":"custom","appearance":"dark","customAccent":"2d63ff"}'))
      .toEqual({ source: 'custom', appearance: 'dark', customAccent: '#2D63FF', background: 'none' });
    expect(normalizeAccent(' #cCfF35 ')).toBe(ORIGINAL_ACCENT);
    for (const bad of ['#fff', '#GG0000', '#12345678', 'transparent', null, 123456]) expect(normalizeAccent(bad)).toBeNull();
  });

  it('keeps text and action labels readable for arbitrary seeds in both appearances', () => {
    const seeds = [ORIGINAL_ACCENT, '#005035', '#7435C9', '#2D63FF', '#FFFFFF', '#000000', '#FF0000', '#00FFFF', '#FFFF00'];
    // Include mid-range seeds that can be illegible without a derived ink ramp.
    for (let i = 0; i <= 0xFFFFFF; i += 0x061337) seeds.push('#' + i.toString(16).padStart(6, '0'));
    for (const seed of seeds) for (const dark of [false, true]) {
      const c = createDisplayColors(seed, dark);
      for (const surface of [c.canvas, c.paper, c.pale, ...c.canvasGradient]) {
        expect(contrastRatio(c.green, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.forest, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.muted, surface)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.onError, c.error)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps semantic states independent of the brand and adapts the original accent to light mode', () => {
    const c = createDisplayColors(ORIGINAL_ACCENT, false);
    expect(c.primary).toBe(ORIGINAL_LIGHT_ACCENT);
    expect(c.onPrimary).toBe('#FAFAF2');
    expect(createDisplayColors(ORIGINAL_ACCENT, true).primary).toBe(ORIGINAL_ACCENT); expect(c.canvas).toBe('#FFFFFF'); expect(c.paper).toBe('#FFFFFF');
    for (const dark of [false, true]) {
      const original = createDisplayColors(ORIGINAL_ACCENT, dark), custom = createDisplayColors('#7435C9', dark);
      for (const status of ['success', 'warning', 'error', 'info'] as const) {
        expect(custom[status]).toBe(original[status]);
        expect(contrastRatio(custom[status], custom[`${status}Fill`])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});


it('derives readable gold highlights and green controls from a supplied gym palette', () => {
  for (const dark of [false, true]) {
    const c = createDisplayColors('#005035', dark, { secondary: '#B47D0A', surface: '#FFFFFF' });
    expect(c.secondarySeed).toBe('#B47D0A');
    expect(c.amber).toBe('#B47D0A');
    expect(contrastRatio(c.amber, c.hero)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(c.green, c.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.primary, c.onPrimary)).toBeGreaterThanOrEqual(4.5);
  }
});

it('keeps light backgrounds pure white even with a tinted gym surface', () => {
  const colors = createDisplayColors('#005035', false, { surface: '#F1F2EC' });
  expect(colors.canvas).toBe('#FFFFFF');
  expect(colors.paper).toBe('#FFFFFF');
});


it('derives card outlines from the active accent in light and dark appearances', () => {
  for (const dark of [false, true]) {
    const blue = createDisplayColors('#2D63FF', dark);
    const green = createDisplayColors('#005035', dark);
    expect(blue.cardOutline).not.toBe(green.cardOutline);
    for (const seed of [ORIGINAL_ACCENT, '#005035', '#2D63FF', '#7435C9', '#FFFFFF', '#000000']) {
      const c = createDisplayColors(seed, dark);
      expect(contrastRatio(c.cardOutline, c.paper)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c.cardOutline, c.hero)).toBeGreaterThanOrEqual(3);
    }
  }
});


it('keeps default streak numbers readable in light mode and preserves dark gold', () => {
  for (const seed of [ORIGINAL_ACCENT, '#2D63FF', '#005035', '#7435C9']) {
    const light = createDisplayColors(seed, false);
    expect(contrastRatio(light.amber, light.hero)).toBeGreaterThanOrEqual(3);
    expect(createDisplayColors(seed, true).amber).toBe('#F8CB81');
  }
});
