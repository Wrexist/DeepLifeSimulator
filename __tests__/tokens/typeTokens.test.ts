/**
 * Pins the frozen type ladder, the weight policy (800/900 retired), the
 * `textCaps` policy and the number styles against
 * `tasks/immersive/audit/SYSTEM.md` §3.5.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { TextStyle } from 'react-native';
import { typography } from '@/lib/config/theme';
import {
  ALLOWED_FONT_WEIGHTS,
  HEAVIEST_FONT_WEIGHT,
  TYPE_LADDER,
  isTypeStep,
  kicker,
  numberStyles,
  snapFontWeight,
  snapToTypeLadder,
  textCapProps,
  textCaps,
  textStyles,
  tier1Title,
  tier1Value,
  tier2,
  tier3,
  tier4,
} from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';

describe('type ladder (frozen at 13 steps)', () => {
  it('pins the steps', () => {
    expect([...TYPE_LADDER]).toEqual([10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 34, 40]);
  });

  it('half-steps snap down; out-of-range clamps', () => {
    expect(snapToTypeLadder(11.5)).toBe(11);
    expect(snapToTypeLadder(12.5)).toBe(12);
    expect(snapToTypeLadder(13.5)).toBe(13);
    expect(snapToTypeLadder(17)).toBe(16);
    expect(snapToTypeLadder(32)).toBe(28);
    expect(snapToTypeLadder(8.5)).toBe(10);
    expect(snapToTypeLadder(56)).toBe(40);
    for (const step of TYPE_LADDER) expect(snapToTypeLadder(step)).toBe(step);
    expect(isTypeStep(14)).toBe(true);
    expect(isTypeStep(14.5)).toBe(false);
  });

  it('every fontSize: fontScale(N) in the shared hierarchy is a ladder step', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../lib/config/hierarchy.ts'), 'utf8');
    const sizes = [...src.matchAll(/fontSize: fontScale\((\d+(?:\.\d+)?)\)/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(8);
    const off = sizes.filter((n) => !isTypeStep(n));
    expect(off).toEqual([]);
  });
});

describe('weight policy (800/900 retired)', () => {
  it('the shared typography tokens resolve the retired weights to 700', () => {
    expect(typography.weight.extrabold).toBe('700');
    expect(typography.weight.black).toBe('700');
    expect(HEAVIEST_FONT_WEIGHT).toBe('700');
    for (const w of Object.values(typography.weight)) {
      expect(ALLOWED_FONT_WEIGHTS).toContain(w);
    }
  });

  it('snapFontWeight maps any RN weight onto 400/500/600/700', () => {
    expect(snapFontWeight('900')).toBe('700');
    expect(snapFontWeight('800')).toBe('700');
    expect(snapFontWeight('bold')).toBe('700');
    expect(snapFontWeight(800)).toBe('700');
    expect(snapFontWeight('700')).toBe('700');
    expect(snapFontWeight('600')).toBe('600');
    expect(snapFontWeight('500')).toBe('500');
    expect(snapFontWeight('normal')).toBe('400');
    expect(snapFontWeight('300')).toBe('400');
    expect(snapFontWeight(undefined)).toBe('400');
  });

  it('no shared text style uses a retired weight, and 700 only on tier1Title and display', () => {
    const styles: Record<string, TextStyle> = {
      tier1Title,
      tier1Value,
      tier2,
      tier3,
      tier4,
      kicker,
      ...textStyles,
      numberHero: numberStyles.hero,
      numberLarge: numberStyles.large,
      numberMedium: numberStyles.medium,
      numberDelta: numberStyles.delta,
    };
    const heavy: string[] = [];
    for (const [name, style] of Object.entries(styles)) {
      expect(ALLOWED_FONT_WEIGHTS).toContain(String(style.fontWeight));
      if (style.fontWeight === '700') heavy.push(name);
    }
    // h1 is tier1Title under its semantic name.
    expect(heavy.sort()).toEqual(['display', 'h1', 'tier1Title']);
  });
});

describe('textCaps (maxFontSizeMultiplier policy)', () => {
  it('pins the caps', () => {
    expect(textCaps).toEqual({ chrome: 1.3, body: 2.0, number: 1.2, kicker: 1.3 });
  });

  it('textCapProps spread straight onto a <Text>', () => {
    expect(textCapProps.chrome).toEqual({ maxFontSizeMultiplier: 1.3 });
    expect(textCapProps.body).toEqual({ maxFontSizeMultiplier: 2 });
    expect(textCapProps.number).toEqual({ maxFontSizeMultiplier: 1.2 });
    expect(textCapProps.kicker).toEqual({ maxFontSizeMultiplier: 1.3 });
  });
});

describe('number styles (SYSTEM §3.5)', () => {
  it('pins hero, large, medium and delta', () => {
    expect(numberStyles.hero).toEqual({
      fontSize: fontScale(40),
      lineHeight: fontScale(46),
      fontWeight: '600',
      letterSpacing: -0.8,
      fontVariant: ['tabular-nums'],
    });
    expect(numberStyles.large).toBe(tier1Value);
    expect(numberStyles.medium).toEqual({
      fontSize: fontScale(20),
      lineHeight: fontScale(26),
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    });
    expect(numberStyles.delta).toEqual({
      fontSize: fontScale(13),
      lineHeight: fontScale(18),
      fontWeight: '500',
      fontVariant: ['tabular-nums'],
    });
  });
});
