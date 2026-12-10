/**
 * Pins `lib/config/depth.ts` and the accent split against
 * `tasks/immersive/audit/SYSTEM.md` §1.6, §3.1-§3.4 and §5.2, and COMPUTES the
 * WCAG 2.1 contrast of every text token on the surfaces it is allowed on.
 *
 * The contrast helper is written here, not imported, so the test does not
 * trust the code it checks.
 */
import {
  accent,
  actionColors,
  colors,
  elevation,
  elevationBoxShadow,
  elevationStyle,
  glass,
  glassOpaque,
  glow,
  highlight,
  light,
  radius,
  scrim,
  withAlpha,
} from '@/lib/config/theme';
import * as depth from '@/lib/config/depth';
import { responsiveBorderRadius } from '@/utils/scaling';

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a 6-digit hex: ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function alphaOf(rgba: string): number {
  const m = /^rgba\(\s*\d+,\s*\d+,\s*\d+,\s*([0-9.]+)\)$/.exec(rgba);
  if (!m) throw new Error(`not rgba: ${rgba}`);
  return Number(m[1]);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// The surfaces text sits on (SYSTEM §3.1 / §1.6).
const E0 = '#071321';
const SURFACE = '#102235'; // today's card surface (colors.dark.surface)
const E1 = '#132840';
const E2 = '#1A3350';

describe('accent split (SYSTEM §3.2)', () => {
  it('pins every value', () => {
    expect(accent.brand).toBe('#168BFF');
    expect(accent.brandText).toBe('#4D9FFF');
    expect(accent.fill).toBe('#0864C8');
    expect(accent.tint).toBe('rgba(22, 139, 255, 0.14)');
    expect(accent.tintBorder).toBe('rgba(22, 139, 255, 0.35)');
    expect(accent.dangerText).toBe('#F87171');
    expect(accent.premiumText).toBe('#C084FC');
  });

  it('is the SAME colour as the existing tokens it names, not a fourth blue', () => {
    expect(accent.brand).toBe(colors.palette.primary);
    expect(accent.fill).toBe(actionColors.primary);
    expect(accent.fill).toBe(colors.palette.primaryDark);
    expect(accent.dangerText).toBe(colors.palette.dangerLight);
    expect(accent.tint).toBe(withAlpha(accent.brand, 0.14));
  });

  it('leaves the legacy accents unchanged (no visual change in this stage)', () => {
    expect(accent.info).toBe('#3B82F6');
    expect(accent.danger).toBe('#EF4444');
    expect(accent.purple).toBe('#A855F7');
    expect(colors.dark.surface).toBe(SURFACE);
    expect(colors.dark.background).toBe(E0);
  });
});

describe('contrast (WCAG 2.1, computed)', () => {
  const textTokens = {
    brandText: accent.brandText,
    dangerText: accent.dangerText,
    premiumText: accent.premiumText,
    textMuted: colors.dark.textMuted,
    textSecondary: colors.dark.textSecondary,
    text: colors.dark.text,
  };
  const surfaces = { e0: E0, surface: SURFACE, e1: E1, e2: E2 };

  it.each(Object.entries(textTokens))('%s reaches AA (4.5:1) on e0, the card surface, e1 and e2', (_name, color) => {
    for (const bg of Object.values(surfaces)) {
      expect(contrast(color, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('records the brandText ratios (SYSTEM says 5.4 on e1, 4.7 on e2)', () => {
    expect(round2(contrast(accent.brandText, E0))).toBe(6.87);
    expect(round2(contrast(accent.brandText, SURFACE))).toBe(5.93);
    expect(round2(contrast(accent.brandText, E1))).toBe(5.49);
    expect(round2(contrast(accent.brandText, E2))).toBe(4.73);
  });

  it('white on accent.fill passes AA for a button label; white on brand does not', () => {
    expect(round2(contrast('#FFFFFF', accent.fill))).toBe(5.73);
    expect(contrast('#FFFFFF', accent.brand)).toBeLessThan(4.5);
  });

  it('brand clears the 3:1 UI-component bar on every chrome surface', () => {
    for (const bg of [E0, SURFACE, E1, E2]) {
      expect(contrast(accent.brand, bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it('the colours being replaced as TEXT really do fail on a card (why the split exists)', () => {
    expect(contrast(accent.info, SURFACE)).toBeLessThan(4.5);
    expect(contrast(accent.danger, SURFACE)).toBeLessThan(4.5);
    expect(contrast(accent.purple, SURFACE)).toBeLessThan(4.5);
  });

  it('the surface lift separates cards from the canvas more than today', () => {
    expect(round2(contrast(SURFACE, E0))).toBe(1.16);
    expect(contrast(E1, E0)).toBeGreaterThanOrEqual(1.25);
    expect(contrast(E2, E0)).toBeGreaterThanOrEqual(1.45);
  });
});

describe('elevation ladder (SYSTEM §3.1)', () => {
  it('pins fills and borders', () => {
    expect(elevation.e0).toMatchObject({ fill: '#071321', border: null, highlight: null, shadow: null });
    expect(elevation.e1).toMatchObject({ fill: '#132840', border: 'rgba(255, 255, 255, 0.08)' });
    expect(elevation.e2).toMatchObject({ fill: '#1A3350', border: 'rgba(255, 255, 255, 0.12)' });
    expect(elevation.e3).toMatchObject({ fill: glass.sheet, border: 'rgba(255, 255, 255, 0.14)' });
    expect(elevation.e4).toMatchObject({ fill: '#1A3350', border: 'rgba(255, 255, 255, 0.16)' });
    expect(elevation.inset).toMatchObject({ fill: '#0B1B2C', border: 'rgba(255, 255, 255, 0.06)', highlight: null });
    expect(elevation.inset.fill).toBe(colors.dark.surfaceInset);
  });

  it('pins the box-shadow strings (highlight first)', () => {
    expect(elevationBoxShadow('e0')).toBeNull();
    expect(elevationBoxShadow('e1')).toBe('inset 0px 1px 0px rgba(255, 255, 255, 0.06), 0px 1px 2px rgba(0, 0, 0, 0.35)');
    expect(elevationBoxShadow('e2')).toBe('inset 0px 1px 0px rgba(255, 255, 255, 0.08), 0px 4px 12px rgba(0, 0, 0, 0.4)');
    expect(elevationBoxShadow('e3')).toBe('inset 0px 1px 0px rgba(255, 255, 255, 0.1), 0px 12px 32px rgba(0, 0, 0, 0.55)');
    expect(elevationBoxShadow('e4')).toBe('inset 0px 1px 0px rgba(255, 255, 255, 0.1), 0px 20px 48px rgba(0, 0, 0, 0.6)');
    expect(elevationBoxShadow('inset')).toBe('inset 0px 1px 2px rgba(0, 0, 0, 0.4)');
  });

  it('light comes from above: every shadow has x = 0 and y >= 0', () => {
    for (const t of Object.values(elevation)) {
      for (const layer of [t.highlight, t.shadow]) {
        if (!layer) continue;
        expect(layer.x).toBe(0);
        expect(layer.y).toBeGreaterThanOrEqual(0);
      }
      if (t.highlight) expect(t.highlight.inset).toBe(true);
    }
    expect(light).toEqual({ direction: 'top', key: 'upper-left' });
  });

  it('elevationStyle: web is one boxShadow, native is the legacy black shadow + elevation', () => {
    expect(elevationStyle('e1', 'web')).toEqual({ boxShadow: elevationBoxShadow('e1') });
    expect(elevationStyle('e0', 'web')).toEqual({});
    expect(elevationStyle('e1', 'ios')).toEqual({
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.35,
      shadowRadius: 1,
      elevation: 1,
    });
    expect(elevationStyle('e2', 'android')).toEqual({
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 6,
      elevation: 4,
    });
    expect(elevationStyle('e3', 'ios')).toMatchObject({ shadowOpacity: 0.55, shadowRadius: 16, elevation: 12 });
    expect(elevationStyle('e4', 'ios')).toMatchObject({ shadowOpacity: 0.6, shadowRadius: 24, elevation: 20 });
    // No legacy way to draw an inner shadow, and no colour ever (Android draws black).
    expect(elevationStyle('inset', 'ios')).toEqual({});
    expect(elevationStyle('e0', 'android')).toEqual({});
  });

  it('elevation is monotonic: each level casts a larger shadow than the last', () => {
    const blurs = (['e1', 'e2', 'e3', 'e4'] as const).map((l) => elevation[l].shadow?.blur ?? 0);
    expect([...blurs].sort((a, b) => a - b)).toEqual(blurs);
  });

  it('radius: five values, aliases of responsiveBorderRadius (no second ladder)', () => {
    expect(radius).toEqual({
      card: responsiveBorderRadius.lg,
      sheet: responsiveBorderRadius.xl,
      control: responsiveBorderRadius.md,
      pill: responsiveBorderRadius.full,
      stage: responsiveBorderRadius['2xl'],
    });
  });
});

describe('glass (SYSTEM §3.4)', () => {
  it('pins the fills', () => {
    expect(glass.sheet).toBe('rgba(19, 40, 64, 0.92)');
    expect(glass.bar).toBe('rgba(11, 27, 44, 0.88)');
    expect(glass.barHairline).toBe('rgba(255, 255, 255, 0.10)');
    expect(glass.toast).toBe('rgba(26, 51, 80, 0.94)');
  });

  it('every glass fill is at least 0.88 alpha (no "dirty overlay" with no real blur)', () => {
    for (const fill of [glass.sheet, glass.bar, glass.toast]) {
      expect(alphaOf(fill)).toBeGreaterThanOrEqual(0.88);
    }
  });

  it('the Reduce Transparency fills are the same colours at alpha 1', () => {
    expect(withAlpha(glassOpaque.sheet, 0.92)).toBe(glass.sheet);
    expect(withAlpha(glassOpaque.bar, 0.88)).toBe(glass.bar);
    expect(withAlpha(glassOpaque.toast, 0.94)).toBe(glass.toast);
  });
});

describe('world tokens (SYSTEM §3.3)', () => {
  it('glow.ambient / ambientQuiet default to the brand hue', () => {
    expect(glow.ambient()).toEqual({
      kind: 'radial',
      center: 'rgba(22, 139, 255, 0.22)',
      edge: 'rgba(22, 139, 255, 0)',
      diameter: 1.4,
      centerY: 0.35,
    });
    expect(glow.ambientQuiet().center).toBe('rgba(22, 139, 255, 0.12)');
  });

  it('a scene may pass its identity hue', () => {
    expect(glow.ambient('#10B981').center).toBe('rgba(16, 185, 129, 0.22)');
  });

  it('glow.active is lit from within; glow.critical is the danger hue at 0.35', () => {
    expect(glow.active()).toEqual({
      kind: 'active',
      outer: '0px 0px 20px 2px rgba(22, 139, 255, 0.45)',
      innerTop: 'rgba(22, 139, 255, 0.28)',
      innerBottom: 'rgba(22, 139, 255, 0.1)',
    });
    expect(glow.critical().outer).toBe(`0px 0px 20px 2px ${withAlpha(accent.danger, 0.35)}`);
  });

  it('scrims and highlight', () => {
    expect(scrim.image).toEqual({ curve: 'quadratic', strength: 0.72, color: E0 });
    expect(scrim.modal).toBe('rgba(2, 8, 16, 0.64)');
    expect(scrim.stageTop).toEqual({ color: E0, fromAlpha: 0, toAlpha: 1, extent: 0.24 });
    expect(scrim.stageBottom).toEqual(scrim.stageTop);
    expect(highlight).toEqual({ rim: 'rgba(255, 255, 255, 0.10)', rimWidth: 1 });
  });
});

describe('re-export from theme', () => {
  it('theme re-exports depth so the one import line keeps working', () => {
    expect(withAlpha).toBe(depth.withAlpha);
    expect(elevation).toBe(depth.elevation);
    expect(glass).toBe(depth.glass);
  });

  it('withAlpha behaves exactly as before the move', () => {
    expect(withAlpha('#3B82F6', 0.16)).toBe('rgba(59, 130, 246, 0.16)');
    expect(withAlpha('#fff', 2)).toBe('rgba(255, 255, 255, 1)');
    expect(withAlpha('rgba(0, 0, 0, 0.5)', 0.1)).toBe('rgba(0, 0, 0, 0.5)');
  });
});
