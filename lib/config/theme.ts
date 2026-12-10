import { Platform } from 'react-native';
import { accentSplit } from './depth';
import { duration, spring } from './motion';

// Depth (elevation, glass, glow, scrim, light, radius, the accent split,
// `withAlpha`) and motion (durations, easings, springs, cues, the Next Week
// timeline) live in their own modules - SYSTEM §3 - and are re-exported here so
// `import { ... } from '@/lib/config/theme'` is the one import line.
export * from './depth';
export * from './motion';

/**
 * Design Token System — DeepLifeSim
 *
 * Single source of truth for COLOR, motion, elevation and type weight.
 *
 * The three geometric scales - spacing, font size and radius - deliberately do
 * NOT live here. They live in `@/utils/scaling` (`responsiveSpacing`,
 * `responsiveFontSize`, `responsiveBorderRadius`, `scale`, `fontScale`),
 * because a token that does not scale with the device is a bug on a tablet.
 * Each of the three had a raw twin in this file with the same key names and
 * different values; all three are gone, and the notes below record why so the
 * mistake is not made a fourth time.
 *
 * Usage:
 *   import { colors, accent, animation } from '@/lib/config/theme';
 *   import { responsiveSpacing, responsiveFontSize } from '@/utils/scaling';
 */

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const palette = {
  // Neutrals
  white: '#FFFFFF',
  black: '#000000',

  // Dark mode backgrounds (current default)
  dark900: '#071321',   // navy canvas
  dark800: '#102235',   // solid card material
  dark700: '#243B53',   // elevated surface
  dark600: '#475569',   // subtle border
  dark500: '#64748B',   // muted text

  // Light mode backgrounds
  light50: '#F8FAFC',
  light100: '#F1F5F9',
  light200: '#E2E8F0',
  light300: '#CBD5E1',
  light400: '#94A3B8',

  // Brand / Accent
  primary: '#168BFF',
  primaryLight: '#62B4FF',
  primaryDark: '#0864C8',

  // Semantic
  success: '#10B981',
  successLight: '#34D399',
  warning: '#F59E0B',
  warningLight: '#FBBF24',
  danger: '#EF4444',
  dangerLight: '#F87171',
  info: '#3B82F6',
  infoLight: '#60A5FA',

  // Game-specific. health/happiness/energy are deliberately ABSENT: stat
  // colour/icon identity lives in lib/config/statIdentity.ts (the HUD's
  // pairings). The values that used to sit here had zero consumers and
  // painted health GREEN where every surface the player sees paints it red -
  // exactly the trap a future reader would fall into. fitness/reputation stay
  // because DeathPopup and pulseTheme consume them (and they agree with
  // STAT_IDENTITY).
  fitness: '#8B5CF6',
  gems: '#6366F1',
  reputation: '#EC4899',

  // Gradients
  gradientPrimary: ['#6366F1', '#8B5CF6'] as const,
  gradientSuccess: ['#10B981', '#34D399'] as const,
  gradientDanger: ['#EF4444', '#F87171'] as const,
  gradientGold: ['#F59E0B', '#D97706'] as const,
  gradientDark: ['#1E293B', '#0F172A'] as const,
} as const;

export const colors = {
  palette,

  dark: {
    background: palette.dark900,
    surface: palette.dark800,
    surfaceElevated: palette.dark700,
    surfaceInteractive: '#163149',
    surfaceSelected: '#123F64',
    surfaceInset: '#0B1B2C',
    border: 'rgba(255, 255, 255, 0.1)',
    borderStrong: 'rgba(255, 255, 255, 0.2)',
    text: palette.white,
    // Dark-mode secondary/muted text on dark800 cards. The previous
    // dark500/dark600 grays were ~3.0:1 and ~1.9:1 contrast — muted labels
    // (Bank's "Cash/Bank/Debt", credit-score scale, account subtitles) were
    // nearly invisible. light300/light400 pass WCAG AA (~9.4:1 / ~5.9:1)
    // while keeping the secondary > muted hierarchy.
    textSecondary: palette.light300,
    // A step lighter than light400 (#94A3B8), which measured 4.49:1 on
    // surfaceElevated (dark700) and 4.26:1 on surfaceSelected - just under AA.
    // #A3B1C6 is 5.3:1 / 5.0:1 there and 7.4:1 on dark800, still below
    // textSecondary so the hierarchy holds.
    textMuted: '#A3B1C6',
    overlay: 'rgba(0, 0, 0, 0.6)',
    glassBg: 'rgba(15, 23, 42, 0.3)',
    glassBorder: 'rgba(255, 255, 255, 0.15)',
  },

  light: {
    background: palette.light50,
    surface: palette.white,
    surfaceElevated: palette.light100,
    surfaceInteractive: '#E8F1FA',
    surfaceSelected: '#D8EAFF',
    surfaceInset: '#EFF4F9',
    border: 'rgba(0, 0, 0, 0.08)',
    borderStrong: 'rgba(0, 0, 0, 0.15)',
    text: palette.dark900,
    // Light-mode secondary/muted text on the near-white light50 background.
    // The previous light400/light300 grays were ~2.6:1 and ~1.4:1 contrast —
    // both fail WCAG AA. Darker slate tokens keep secondary more prominent than
    // muted while passing AA (~7:1 and ~4.8:1 on light50).
    textSecondary: palette.dark600,
    textMuted: palette.dark500,
    overlay: 'rgba(0, 0, 0, 0.4)',
    glassBg: 'rgba(255, 255, 255, 0.3)',
    glassBorder: 'rgba(255, 255, 255, 0.4)',
  },
} as const;

/** Get theme colors for the current mode */
export function getThemeColors(darkMode: boolean) {
  return darkMode ? colors.dark : colors.light;
}

/**
 * Semantic accent colors — short, stable names for cross-component reuse.
 * Use these instead of hardcoded hex in new code.
 *
 *   accent.success   →  positive state (gains, completion)
 *   accent.warning   →  caution (high heat, missed payments, dirty BTC)
 *   accent.danger    →  failure (late payments, scams, debt)
 *   accent.info      →  DEPRECATED for text (see below)
 *   accent.purple    →  premium / identity / dark-web tier (icons; text = premiumText)
 *   accent.gold      →  reputation stars / premium tier
 *   accent.amber     →  middle band (warm heat, mid-tier mixer)
 *
 * The one accent (SYSTEM §3.2, values in `./depth` `accentSplit`):
 *
 *   accent.brand       →  icons, rings, focus, active segment icon, glow colour
 *   accent.brandText   →  any brand-coloured TEXT (>= 4.5:1 on e0/surface/e1/e2)
 *   accent.fill        →  the filled primary button, ONE per viewport
 *   accent.tint        →  tonal button / selected chip fill (+ accent.tintBorder)
 *   accent.dangerText  →  red TEXT on a card (danger #EF4444 is 4.3:1 there)
 *   accent.premiumText →  purple TEXT on premium/identity surfaces only
 *
 * Semantic colour is for meaning only. Category hues (`financeColors`,
 * `STAT_IDENTITY`, the in-phone app palettes) are identity, not accent: never
 * button fills, never card borders.
 */
export const accent = {
  success: palette.success,       // #10B981
  warning: palette.warning,       // #F59E0B
  danger: palette.danger,         // #EF4444
  /**
   * #3B82F6. 4.4:1 on a card, so it FAILS AA as body text there (SYSTEM §1.6).
   * @deprecated for text: use `accent.brandText`; for icons use `accent.brand`.
   * Value unchanged so no screen moves; the literal sweep re-points callers.
   */
  info: palette.info,
  brand: accentSplit.brand,             // #168BFF (= palette.primary)
  brandText: accentSplit.brandText,     // #4D9FFF
  fill: accentSplit.fill,               // #0864C8 (= actionColors.primary)
  tint: accentSplit.tint,               // brand @ 0.14
  tintBorder: accentSplit.tintBorder,   // brand @ 0.35
  dangerText: accentSplit.dangerText,   // #F87171 (= palette.dangerLight)
  premiumText: accentSplit.premiumText, // #C084FC
  purple: '#A855F7',
  gold: '#FACC15',
  amber: '#F97316',
  // Inactive/neutral tint. NOT dark500 (#64748B): that is the exact value the
  // contrast pass above condemns at ~3.0:1 on dark cards, and it survived here.
  // #7C8BA1 is the midpoint that clears WCAG's 3:1 UI-component bar on BOTH
  // themes (4.2:1 on dark800, 3.3:1 on light50) — a single static accent can't
  // reach 4.5:1 both ways, so keep it to icons, large text, and states that are
  // also signified by something other than color.
  muted: '#7C8BA1',
} as const;

/** Financial identity. Use in summaries, charts and action icons. */
export const financeColors = {
  cash: palette.successLight,
  investment: '#A78BFA',
  property: '#F472B6',
  vehicle: '#FB923C',
  business: '#38BDF8',
  premium: palette.gems,
  debt: palette.dangerLight,
} as const;

/** Compatible names for fixed-theme art/chrome. Prefer getThemeColors in UI. */
export const uiPalette = {
  artCanvas: '#102334', // Bundled catalogue artwork and its letterbox surround.
  navy: palette.dark900,
  surface: palette.dark800,
  raised: palette.dark700,
  ink: '#0F172A',
  slate: '#334155',
  muted: palette.light400,
  secondary: palette.light300,
  white: palette.white,
  paper: palette.light50,
  lightSurface: palette.light100,
  line: palette.light200,
  lightMuted: palette.dark500,
  lightSecondary: palette.dark600,
  blue: palette.infoLight,
} as const;

/**
 * `withAlpha` now lives in `./depth` (the depth tokens are built from it) and
 * is re-exported below, so `import { withAlpha } from '@/lib/config/theme'`
 * is unchanged.
 */

// ---------------------------------------------------------------------------
// Spacing (4px base grid)
// ---------------------------------------------------------------------------

/**
 * There is no `spacing` export here. That is the resolution of a real problem,
 * so it is recorded rather than left as an absence.
 *
 * This file used to export a raw ladder — `md: 12`, `lg: 16` — while
 * `utils/scaling.ts` exported `responsiveSpacing` with the SAME key names and
 * different values (`md: scale(16)`, `lg: scale(24)`). Same names, different
 * numbers, and only one of the two scaled with the device: on a tablet a screen
 * mixing them drifted, and a reviewer reading `spacing.md` could not tell which
 * ladder was meant without checking the import line.
 *
 * The two were never reconciled because reconciling them looked like a
 * 156-file migration. It was not: by the time anyone measured, this ladder had
 * ZERO importers left — every screen had already drifted onto
 * `responsiveSpacing` on its own. Deleting it costs nothing and leaves exactly
 * one spacing scale in the app.
 *
 * Use `responsiveSpacing` / `scale()` from `@/utils/scaling`. Do not
 * reintroduce an unscaled ladder here; that is the bug, not the fix.
 */

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

/**
 * Typography. `size` is GONE - see the `spacing` note above, which is the same
 * failure repeated: it was a RAW ladder whose keys collided with
 * `responsiveFontSize` in `utils/scaling.ts` at different values (`md` was 14
 * here, `fontScale(15)` there; `lg` 16 vs `fontScale(16)`), so `size.lg` meant
 * two things depending on the import line and only one of them scaled with the
 * device. It had two importers when it was measured. `responsiveFontSize` /
 * `fontScale()` are the one type scale.
 *
 * `weight` and `lineHeight` stay: `utils/scaling.ts` has no competing ladder
 * for either, so there is nothing for them to collide with.
 *
 * Weight policy (SYSTEM §3.5): 400 body, 500 metadata, 600 titles and numbers,
 * 700 only for `tier1Title` and the `display` style. 800 and 900 are RETIRED:
 * the shared tokens map them to 700, the heaviest allowed weight. The frozen
 * size ladder, `snapFontWeight` and `textCaps` live in `./hierarchy`.
 */
export const typography = {
  weight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    /**
     * @deprecated 800 is retired (SYSTEM §3.5). Resolves to '700', the
     * heaviest allowed weight; use `typography.weight.bold`.
     */
    extrabold: '700' as const,
    /**
     * @deprecated 900 is retired (SYSTEM §3.5). Resolves to '700', the
     * heaviest allowed weight; use `typography.weight.bold`.
     */
    black: '700' as const,
  },

  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  },
} as const;

// ---------------------------------------------------------------------------
// Border Radii
// ---------------------------------------------------------------------------

/**
 * `radii` is GONE - the third instance of the collision documented above.
 * `radii.lg` was a raw 12 while `responsiveBorderRadius.lg` is `scale(12)`;
 * `radii.xl` 16 vs `scale(16)`. Same names, different values, only one scaling
 * with the device. It had ONE importer (BaseModal), now migrated.
 * `responsiveBorderRadius` in `utils/scaling.ts` is the one radius scale.
 */

// ---------------------------------------------------------------------------
// Shadows
// ---------------------------------------------------------------------------

/**
 * A react-native-web box-shadow, as a typed style fragment.
 *
 * `boxShadow` is a react-native-web property that React Native's own
 * `ViewStyle` does not declare, which is why the four shadow tiers below each
 * carried an `as any` — and why `no-restricted-syntax`'s own message names this
 * exact case ("for RN-web style shadows, use a typed helper"). This is that
 * helper: one named shape, declared once, instead of four anonymous escapes
 * from the type system.
 */
interface WebBoxShadow {
  boxShadow: string;
}

/** The native side of the same tier — RN's own elevation-shadow props. */
interface NativeBoxShadow {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
}

/**
 * `Platform.select` infers its generic from the FIRST branch it sees, so a
 * web-only return type makes the native branch a type error. Naming the union
 * explicitly is what lets both branches be checked instead of silenced.
 */
type PlatformShadow = WebBoxShadow | NativeBoxShadow;

const webBoxShadow = (value: string): WebBoxShadow => ({ boxShadow: value });

export const shadows = {
  sm: {
    ...Platform.select<PlatformShadow>({
      web: webBoxShadow('0px 1px 2px rgba(0, 0, 0, 0.1)'),
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
    }),
    elevation: 2,
  },
  md: {
    ...Platform.select<PlatformShadow>({
      web: webBoxShadow('0px 2px 4px rgba(0, 0, 0, 0.15)'),
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
      },
    }),
    elevation: 4,
  },
  lg: {
    ...Platform.select<PlatformShadow>({
      web: webBoxShadow('0px 4px 8px rgba(0, 0, 0, 0.2)'),
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
    }),
    elevation: 8,
  },
  xl: {
    ...Platform.select<PlatformShadow>({
      web: webBoxShadow('0px 8px 16px rgba(0, 0, 0, 0.25)'),
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
    }),
    elevation: 16,
  },
} as const;

// ---------------------------------------------------------------------------
// Animation Timing
// ---------------------------------------------------------------------------

/**
 * The OLD motion scale, kept as deprecated aliases so `MotiStub`,
 * `usePressableScale`, `AnimatedMoney`, `CollapsibleSection` and
 * `SectionGroup` keep compiling and keep their exact timing. The new scale is
 * `duration` / `easing` / `spring` in `./motion` (SYSTEM §3.6); each alias
 * names its successor. The durations are deliberately NOT re-pointed at the
 * new values (100 -> 120 etc.): a token change in this stage must not move a
 * screen, so the switch happens per call site when it migrates.
 *
 * @deprecated use `duration`, `easing` and `spring` from `@/lib/config/motion`
 * (re-exported here).
 */
export const animation = {
  /** @deprecated 100 ms; successor `duration.press` (120). */
  micro: 100,
  /** @deprecated 150 ms; successor `duration.fast` (180). */
  fast: 150,
  /** @deprecated 300 ms; successor `duration.base` (260). */
  normal: 300,
  /** @deprecated 500 ms; successor `duration.reveal` (400). */
  slow: 500,

  spring: {
    /** @deprecated alias of `spring.snappy`. */
    snappy: spring.snappy,
    /** @deprecated alias of `spring.gentle`. */
    gentle: spring.gentle,
    /** @deprecated retired: overshoot reads as a toy (SYSTEM §3.6). No successor. */
    bouncy: { damping: 10, stiffness: 200 },
  },
} as const;

/**
 * Successor token for each deprecated `animation` duration, for the call-site
 * migration and for the test that pins the aliases.
 */
export const animationSuccessor = {
  micro: duration.press,
  fast: duration.fast,
  normal: duration.base,
  slow: duration.reveal,
} as const;

/** Solid action fills paired with white labels; quieter than page-level gradients. */
export const actionColors = {
  primary: palette.primaryDark,
  success: '#047857',
  danger: '#B91C1C',
} as const;

/** Fictional creator platforms: recognizable video red and broadcast violet. */
export const creatorBrand = {
  video: { accent: '#FF6974', action: '#B91C32' },
  stream: { accent: '#BD8AFF', action: '#7136C4' },
} as const;
