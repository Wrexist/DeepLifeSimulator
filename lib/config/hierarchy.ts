/**
 * The visual weight scale and the vertical rhythm scale - Master Program 4.
 *
 * Programs 1 and 3 gave every screen the same primitives at the same size, so
 * the remaining machine-made tell was STRUCTURAL: equal cards, equal tiles,
 * equal gaps, nothing dominant. These two ladders are how a screen says
 * "this matters most, this is next, this can wait". Rules and the reasoning
 * are in `tasks/ui-hierarchy.md`; the short version:
 *
 *   - ONE tier-1 element per screen, chosen from player state where the state
 *     changes what matters (a promotion you can take, a disease you can
 *     treat, the goal closest to done). Everything else is tier 2 or lower.
 *   - Asymmetry changes at least two axes (scale + position, weight + colour,
 *     span + density). One axis looks accidental.
 *   - Whitespace explains grouping: `micro` and `tight` inside one thing,
 *     `section` and `major` between hierarchy changes. The steps are the
 *     existing `responsiveSpacing` values under names that say what the gap
 *     MEANS - no new numbers, no second ladder (see the note in
 *     `lib/config/theme.ts` about why `spacing` was deleted).
 *   - Colour is never the only axis and never decoration: the primary action
 *     and semantic state, nothing else.
 *
 * Text styles are plain objects so they spread into any `StyleSheet.create`
 * entry; every size is `fontScale`d and every line box is scaled with it
 * (`__tests__/render/hudLegibility.test.ts` sweeps for the raw-line-box bug).
 */
import type { TextStyle } from 'react-native';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { accent } from '@/lib/config/theme';

/** Tier 1 - the one dominant element: a headline that names the situation. */
export const tier1Title: TextStyle = {
  fontSize: fontScale(20),
  lineHeight: fontScale(26),
  fontWeight: '700',
  letterSpacing: -0.3,
};

/** Tier 1 - the one dominant NUMBER (net worth, take-home, salary). */
export const tier1Value: TextStyle = {
  fontSize: fontScale(28),
  lineHeight: fontScale(34),
  fontWeight: '600',
  letterSpacing: -0.4,
  fontVariant: ['tabular-nums'],
};

/** Tier 2 - primary supporting content: card titles, section headings. */
export const tier2: TextStyle = {
  fontSize: fontScale(15),
  lineHeight: fontScale(20),
  fontWeight: '600',
};

/** Tier 3 - secondary content: body copy, list rows. Regular weight so that
 *  bold means something again. */
export const tier3: TextStyle = {
  fontSize: fontScale(14),
  lineHeight: fontScale(20),
  fontWeight: '400',
};

/** Tier 4 - metadata: captions, fractions, timestamps. Always muted colour. */
export const tier4: TextStyle = {
  fontSize: fontScale(12),
  lineHeight: fontScale(16),
  fontWeight: '500',
};

/**
 * Tier 4 kicker - the small label above a tier-1 or tier-2 title.
 *
 * Sentence case, no tracking (owner, 2026-12-12: "less AI look"). It used to
 * be 10 pt tracked caps, the generic dashboard label every template ships;
 * now it reads as a quiet line of text, the way Apple and Linear set it. The
 * label is shown as written, so write it in sentence case.
 */
export const kicker: TextStyle = {
  fontSize: fontScale(12),
  lineHeight: fontScale(16),
  fontWeight: '500',
};

/**
 * Vertical rhythm. Named by what the gap separates, not by size, so a reader
 * of a style sheet can tell whether two things are one thought or two.
 */
export const rhythm = {
  /** Inside one fact: a label and its value, an icon and its word. */
  micro: responsiveSpacing.xs,
  /** Between related rows of one component. */
  tight: responsiveSpacing.sm,
  /** Between cards in one band - the `Card` primitive's own margin. */
  group: scale(12),
  /** Between bands of different kinds of content. */
  section: responsiveSpacing.md,
  /** A hierarchy change: after the dominant element, before "everything else". */
  major: responsiveSpacing.lg,
} as const;

/**
 * THE vital-state model (Program 5). Nine different answers to "when is a
 * vital low" lived in the app - 25 in the tips, 30 in the issues card, 40 in
 * a dead HUD grader, 50 on the pet rail - so the same number could be silent
 * on Home, amber on Health and red in the HUD at once. One ladder now:
 *
 *   critical  <= 20   danger   the HUD glows, the number goes red, a tip fires
 *   low       <= 40   warning  listed as an issue, amber
 *   fair      <  80   quiet
 *   good      >= 80   quiet    (the word exists; the colour does not - a number
 *                               that is fine says nothing, like the HUD's)
 *
 * The rule the HUD already followed: a stat's IDENTITY colour (STAT_IDENTITY)
 * paints its icon, ring and label; the graded STATE paints only the number
 * and any badge. Identity says which stat; state says how it is doing.
 */
export const CRITICAL_VITAL = 20;
export const LOW_VITAL = 40;
export const GOOD_VITAL = 80;

export type VitalLevel = 'critical' | 'low' | 'fair' | 'good';

export interface VitalState {
  level: VitalLevel;
  /** Danger / warning from `accent`; undefined for fair AND good - only a
   *  problem takes a colour, so a screen full of fine numbers stays quiet. */
  color: string | undefined;
  /** The one word every surface uses for the band. */
  word: 'Critical' | 'Low' | 'Fair' | 'Good';
}

export function vitalState(value: number | undefined | null): VitalState {
  const v = typeof value === 'number' && Number.isFinite(value) ? value : 100;
  if (v <= CRITICAL_VITAL) return { level: 'critical', color: accent.danger, word: 'Critical' };
  if (v <= LOW_VITAL) return { level: 'low', color: accent.warning, word: 'Low' };
  if (v < GOOD_VITAL) return { level: 'fair', color: undefined, word: 'Fair' };
  return { level: 'good', color: undefined, word: 'Good' };
}

/** Semantic names for the existing, device-scaled hierarchy. */
export const textStyles = {
  // 34, not 32: 32 is off the frozen ladder (SYSTEM §3.5). Zero consumers when
  // it moved, so nothing on screen changed.
  display: { fontSize: fontScale(34), lineHeight: fontScale(40), fontWeight: '700' } as TextStyle,
  h1: tier1Title,
  h2: { ...tier2, fontSize: fontScale(18), lineHeight: fontScale(24) } as TextStyle,
  h3: tier2,
  body: tier3,
  bodyStrong: { ...tier3, fontWeight: '600' } as TextStyle,
  caption: tier4,
  micro: kicker,
  numericLarge: tier1Value,
};

// ---------------------------------------------------------------------------
// The frozen type ladder, the weight policy and text caps (SYSTEM §3.5)
// ---------------------------------------------------------------------------

/**
 * The type ladder, FROZEN at 13 steps (from 34 distinct `fontScale(N)` sizes,
 * 117 of them half-steps, when measured). These are the only `N` a
 * `fontScale(N)` may take. The values are design points; `fontScale` still does
 * the device scaling.
 */
export const TYPE_LADDER = [10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 34, 40] as const;
export type TypeStep = (typeof TYPE_LADDER)[number];

export function isTypeStep(size: number): size is TypeStep {
  return (TYPE_LADDER as readonly number[]).includes(size);
}

/**
 * Snap a design size onto the ladder: the largest step that is <= `size`, so
 * half-steps snap DOWN (11.5 -> 11, 12.5 -> 12, 13.5 -> 13; under a pixel on a
 * 375 pt screen). Anything below the bottom step clamps to it, anything above
 * the top step to the top. For the literal sweep; not a runtime fallback.
 */
export function snapToTypeLadder(size: number): TypeStep {
  let snapped: TypeStep = TYPE_LADDER[0];
  for (const step of TYPE_LADDER) {
    if (step <= size) snapped = step;
  }
  return snapped;
}

/** The weights the policy allows: 400 body, 500 metadata, 600 titles and
 *  numbers, 700 only for `tier1Title` and `textStyles.display`. */
export const ALLOWED_FONT_WEIGHTS = ['400', '500', '600', '700'] as const;
export type AllowedFontWeight = (typeof ALLOWED_FONT_WEIGHTS)[number];

/** The heaviest allowed weight; where retired 800/900 resolve. */
export const HEAVIEST_FONT_WEIGHT: AllowedFontWeight = '700';

/**
 * Map any RN `fontWeight` onto the policy: 800/900 (retired) and `'bold'`
 * resolve to 700, `'normal'` to 400, 100-300 to 400 (no light weights in the
 * system). The shared tokens already return only allowed weights; this is for
 * the literal sweep and for primitives that accept a weight prop.
 */
export function snapFontWeight(weight: TextStyle['fontWeight']): AllowedFontWeight {
  if (weight === undefined || weight === 'normal') return '400';
  if (weight === 'bold') return HEAVIEST_FONT_WEIGHT;
  const n = typeof weight === 'number' ? weight : Number(weight);
  if (!Number.isFinite(n)) return '400';
  if (n >= 700) return HEAVIEST_FONT_WEIGHT;
  if (n >= 600) return '600';
  if (n >= 500) return '500';
  return '400';
}

/**
 * `maxFontSizeMultiplier` policy. `fontScale()` scales with screen WIDTH; the
 * OS text-size setting multiplies on top, and React 19 has no global
 * `Text.defaultProps`, so each primitive spreads the cap for its role:
 *
 *   chrome  1.3   HUD, tab bar, chips, segmented, button labels
 *   body    2.0   body copy may grow
 *   number  1.2   hero numbers are already big
 *   kicker  1.3   small-caps labels
 *
 * `textCapProps.chrome` etc. are ready to spread onto a `<Text>`.
 */
export const textCaps = {
  chrome: 1.3,
  body: 2.0,
  number: 1.2,
  kicker: 1.3,
} as const;

export type TextCapRole = keyof typeof textCaps;

export const textCapProps: Record<TextCapRole, { maxFontSizeMultiplier: number }> = {
  chrome: { maxFontSizeMultiplier: textCaps.chrome },
  body: { maxFontSizeMultiplier: textCaps.body },
  number: { maxFontSizeMultiplier: textCaps.number },
  kicker: { maxFontSizeMultiplier: textCaps.kicker },
};

/**
 * Number styles (SYSTEM §3.5 `number.*`). Tabular figures throughout, so a
 * counting number does not jitter.
 *
 *   hero    the ONE hero number in a `NumberHero` (40/46, 600); spread
 *           `textCapProps.number` with it
 *   large   = `tier1Value` (28/34, 600), secondary hero / stage caption
 *   medium  stat tiles, list-row values (20/26, 600)
 *   delta   "+$420 this week" (13/18, 500); colour by sign, never green or
 *           red for 0
 */
export const numberStyles = {
  hero: {
    fontSize: fontScale(40),
    lineHeight: fontScale(46),
    fontWeight: '600',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  } as TextStyle,
  large: tier1Value,
  medium: {
    fontSize: fontScale(20),
    lineHeight: fontScale(26),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  } as TextStyle,
  delta: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  } as TextStyle,
};
