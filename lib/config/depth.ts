import { Platform } from 'react-native';
import { responsiveBorderRadius } from '@/utils/scaling';

/**
 * Depth tokens - colour, elevation, glow, scrim, glass and light.
 *
 * Spec: `tasks/immersive/audit/SYSTEM.md` §3.1-§3.4 and §5.2. The ground rule
 * for the whole file is "the chrome stays quiet; the world carries the depth":
 *
 *   - CHROME tokens (`elevation`, `radius`, `glass`, the accent split) are for
 *     surfaces, text, borders and buttons, and get MORE disciplined.
 *   - WORLD tokens (`glow`, `scrim`, `highlight`, `light`) are new and are only
 *     legal inside the world primitives (`HeroStage`, `Glow`, `GlowMask`, the
 *     active state of the tier-1 `DepthCard`). Never behind text-only cards,
 *     never on buttons (SYSTEM §5.1).
 *
 * This module imports nothing from `theme.ts` (theme re-exports it), so the
 * literal values below are pinned against `theme.ts` by
 * `__tests__/tokens/depthTokens.test.ts` instead of being imported - an
 * import in both directions would be a cycle on the theme module, which every
 * screen loads.
 *
 * Dark is the designed theme. Light mode is a legacy path: every token that
 * has a light reading is FLAT there (no glow, no highlight).
 *
 * Stage 1 adds these tokens with NO consumers, so no screen changes. In
 * particular the e1 fill (#132840) is NOT yet `colors.dark.surface`
 * (#102235): that surface lift is SYSTEM §6.3 step 2 and is screenshot-checked
 * on its own.
 */

// ---------------------------------------------------------------------------
// Colour helper
// ---------------------------------------------------------------------------

/**
 * `withAlpha('#3B82F6', 0.16)` -> `'rgba(59, 130, 246, 0.16)'`.
 *
 * The ONE tint helper. Before it existed the 19 phone apps carried four
 * different techniques for the same job - `withAlpha()` in Education,
 * `${color}22` string suffixes in Pets/Hustle, `rgba(${IDENTITY_RGB}, x)`
 * templates in Luxury, and ~120 hand-typed `rgba(...)` literals everywhere
 * else - which is how one accent ended up at eleven slightly different
 * opacities across the app. Accepts 3- or 6-digit hex; anything else (an
 * rgba string, a theme token that is already rgba) is returned untouched so a
 * caller can pass whatever it holds.
 *
 * It lives here rather than in `theme.ts` because the depth tokens are built
 * from it and `theme.ts` re-exports this module; `theme.ts` re-exports it so
 * `import { withAlpha } from '@/lib/config/theme'` is unchanged.
 */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// ---------------------------------------------------------------------------
// §3.2 The one accent
// ---------------------------------------------------------------------------

/** `palette.primary` in theme.ts - the brand blue. */
const BRAND = '#168BFF';
/** `palette.dark900` in theme.ts - the navy canvas. */
const CANVAS = '#071321';
/** `palette.danger` in theme.ts. */
const DANGER = '#EF4444';

/**
 * The accent split (SYSTEM §3.2). Three blues used to compete - `#168BFF`
 * brand, `#3B82F6` info and `#0864C8` fill - with no token for "brand-coloured
 * TEXT", so call sites reached for `#3B82F6`, which is 4.4:1 on a card and
 * fails AA as body text. Each job now has exactly one token:
 *
 *   brand        icons, rings, focus, active segment icon, glow colour.
 *                UI-component 3:1 everywhere; NOT for small text on e2.
 *   brandText    any text that is brand-coloured (links, "See all", tonal
 *                button labels). >= 4.5:1 on e0, surface, e1 and e2.
 *   fill         the filled primary button, ONE per viewport. White label 5.7.
 *   tint         tonal/secondary button and selected chip background,
 *                with `tintBorder` on all four sides.
 *   dangerText   red TEXT on a card (`accent.danger` #EF4444 is 4.3:1 there).
 *   premiumText  purple TEXT, premium/identity surfaces only
 *                (`accent.purple` #A855F7 is 4.1:1 on a card).
 *
 * Contrast is computed, not asserted by eye: see
 * `__tests__/tokens/depthTokens.test.ts`. None of the text tokens reach 4.5:1
 * on the LEGACY `surfaceElevated` (#243B53) or `surfaceSelected` (#123F64):
 * brand-coloured text belongs on e0/e1/e2.
 */
export const accentSplit = {
  brand: BRAND,
  brandText: '#4D9FFF',
  fill: '#0864C8',
  tint: withAlpha(BRAND, 0.14),
  tintBorder: withAlpha(BRAND, 0.35),
  dangerText: '#F87171',
  premiumText: '#C084FC',
} as const;

// ---------------------------------------------------------------------------
// §3.1 Canvas, surfaces and elevation (chrome)
// ---------------------------------------------------------------------------

export type ElevationLevel = 'e0' | 'e1' | 'e2' | 'e3' | 'e4' | 'inset';

/** One shadow layer in CSS `box-shadow` terms. Light comes from above, so
 *  `x` is always 0 and `y` is never negative (SYSTEM §3.1 rules). */
export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

export interface ElevationToken {
  /** Surface fill. `null` for e3, whose fill is `glass.sheet`. */
  fill: string;
  /** 1 px border on ALL FOUR sides (Hard Rule #7); `null` = no border. */
  border: string | null;
  /** Inset top-edge highlight, `null` = none. */
  highlight: ShadowLayer | null;
  /** Drop (or, for `inset`, inner) shadow, `null` = none. */
  shadow: ShadowLayer | null;
  /** What the level is for. */
  use: string;
}

const drop = (y: number, blur: number, alpha: number): ShadowLayer => ({
  x: 0,
  y,
  blur,
  spread: 0,
  color: `rgba(0, 0, 0, ${alpha})`,
  inset: false,
});

const topHighlight = (alpha: number): ShadowLayer => ({
  x: 0,
  y: 1,
  blur: 0,
  spread: 0,
  color: `rgba(255, 255, 255, ${alpha})`,
  inset: true,
});

/**
 * §3.4 Glass - overlays only. Opacity is high (0.88-0.94) on purpose: with no
 * real blur in this build, a low-alpha fill over busy content is what reads as
 * a "dirty overlay". Never on cards, chips, icon bubbles or list rows (those
 * are e1/e2/inset). Under Reduce Transparency use `glassOpaque`.
 *
 * RULE: translucent glass only over a real blur. This build draws none
 * (`expo-blur` was pulled for the iOS 26 TurboModule crash, and
 * `BlurViewFallback` is a plain tinted View), so a translucent fill over
 * content is just a see-through panel: at 0.92 the text behind a Sheet or a
 * popover stays readable (stage-2 shots: Open Account, Loan quote, Sickness,
 * the HUD quick actions). A surface that floats over CONTENT uses
 * `glassOpaque` until a real blur is drawn behind it; `Sheet` and the HUD
 * quick-action popover do, and so does the tab bar (`getGlassTabBar`): a
 * stacked 0.986 still showed "Earn $500" through it on a device (art reset
 * phase 4). The HUD bar keeps `glass.bar` because it sits above the content,
 * not over it.
 */
export const glass = {
  /** Bottom sheets, modals, popovers. Border/highlight come from `e3`. */
  sheet: 'rgba(19, 40, 64, 0.92)',
  /** Floating tab bar, sticky composer, the decisions pill. */
  bar: 'rgba(11, 27, 44, 0.88)',
  /** Top hairline of a `glass.bar` surface (a structural divider). */
  barHairline: 'rgba(255, 255, 255, 0.10)',
  /** Toasts, `WeekChangeToast`. */
  toast: 'rgba(26, 51, 80, 0.94)',
} as const;

/** The same glass fills at alpha 1.0, for Reduce Transparency (iOS). */
export const glassOpaque = {
  sheet: '#132840',
  bar: '#0B1B2C',
  toast: '#1A3350',
} as const;

/**
 * The elevation ladder. ONE unit per level: fill + border + top highlight +
 * shadow; never set one without the others (the `DepthCard` primitive is the
 * intended consumer). Nesting: a child is at most one level above its parent,
 * never e2 inside e2, and nothing inside a card carries a shadow.
 *
 * One e2 per screen (the tier-1 element), e3 only on things that float, e4
 * only inside `MilestoneSheet` (SYSTEM §5.1).
 */
export const elevation: Record<ElevationLevel, ElevationToken> = {
  e0: {
    fill: CANVAS,
    border: null,
    highlight: null,
    shadow: null,
    use: 'screen background',
  },
  e1: {
    fill: '#132840',
    border: 'rgba(255, 255, 255, 0.08)',
    highlight: topHighlight(0.06),
    shadow: drop(1, 2, 0.35),
    use: 'feed cards, list groups',
  },
  e2: {
    fill: '#1A3350',
    border: 'rgba(255, 255, 255, 0.12)',
    highlight: topHighlight(0.08),
    shadow: drop(4, 12, 0.4),
    use: 'the ONE tier-1 card per screen, selected rows, popovers',
  },
  e3: {
    fill: glass.sheet,
    border: 'rgba(255, 255, 255, 0.14)',
    highlight: topHighlight(0.1),
    shadow: drop(12, 32, 0.55),
    use: 'sheets, modals, toasts, the floating tab bar',
  },
  e4: {
    fill: '#1A3350',
    border: 'rgba(255, 255, 255, 0.16)',
    highlight: topHighlight(0.1),
    shadow: drop(20, 48, 0.6),
    use: 'celebration sheets only (optionally with a glow.*)',
  },
  inset: {
    fill: '#0B1B2C',
    border: 'rgba(255, 255, 255, 0.06)',
    highlight: null,
    shadow: { x: 0, y: 1, blur: 2, spread: 0, color: 'rgba(0, 0, 0, 0.4)', inset: true },
    use: 'wells, inputs, segmented track',
  },
};

/** `ShadowLayer` -> one CSS `box-shadow` entry. */
export function shadowLayerToCss(layer: ShadowLayer): string {
  const parts = [`${layer.x}px`, `${layer.y}px`, `${layer.blur}px`];
  if (layer.spread !== 0) parts.push(`${layer.spread}px`);
  return `${layer.inset ? 'inset ' : ''}${parts.join(' ')} ${layer.color}`;
}

/** The full `box-shadow` string for a level (highlight first), or `null`. */
export function elevationBoxShadow(level: ElevationLevel): string | null {
  const t = elevation[level];
  const layers = [t.highlight, t.shadow].filter((l): l is ShadowLayer => l !== null);
  return layers.length ? layers.map(shadowLayerToCss).join(', ') : null;
}

/**
 * Android `elevation` per level for the legacy (Phase A) path. Android draws
 * these shadows black regardless of colour, which is why coloured
 * `shadowColor` glows are banned (SYSTEM §5.1 rule 5).
 */
const ANDROID_ELEVATION: Record<ElevationLevel, number> = {
  e0: 0,
  e1: 1,
  e2: 4,
  e3: 12,
  e4: 20,
  inset: 0,
};

export interface WebElevationStyle {
  boxShadow?: string;
}

export interface NativeElevationStyle {
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
}

export type ElevationStyle = WebElevationStyle | NativeElevationStyle;

const BLACK_RGBA = /^rgba\(0, 0, 0, ([0-9.]+)\)$/;

/**
 * The shadow half of a level as a style fragment (SYSTEM §5.2, Phase A):
 *
 *   web     `boxShadow` with the inset top highlight and the drop shadow;
 *   native  the legacy `shadowColor/Offset/Opacity/Radius` + Android
 *           `elevation`, i.e. today's behaviour from one source. The inset
 *           highlight cannot be drawn this way; a primitive that needs it on
 *           native draws a full-width 1 px top hairline (structural, allowed
 *           by Hard Rule #7).
 *
 * `shadowRadius` is half the CSS blur, which is how iOS's Gaussian radius
 * relates to a CSS blur length. Phase B (after a device check) switches native
 * to RN 0.81's `boxShadow` string. Fill and border are NOT included: read them
 * from `elevation[level]`.
 *
 * `platform` is injectable so tests can pin each branch.
 */
export function elevationStyle(
  level: ElevationLevel,
  platform: typeof Platform.OS = Platform.OS,
): ElevationStyle {
  if (platform === 'web') {
    const css = elevationBoxShadow(level);
    return css ? { boxShadow: css } : {};
  }
  const shadow = elevation[level].shadow;
  if (!shadow || shadow.inset) {
    return {};
  }
  const m = BLACK_RGBA.exec(shadow.color);
  return {
    shadowColor: '#000',
    shadowOffset: { width: shadow.x, height: shadow.y },
    shadowOpacity: m ? Number(m[1]) : 0.35,
    shadowRadius: shadow.blur / 2,
    elevation: ANDROID_ELEVATION[level],
  };
}

/**
 * Light-mode reading of the ladder: flat. Legacy path, no glow, no highlight,
 * no shadow - the existing `colors.light` surfaces are used as they are.
 */
export const elevationLight: Record<ElevationLevel, { fill: string; border: string | null }> = {
  e0: { fill: '#F8FAFC', border: null },
  e1: { fill: '#FFFFFF', border: 'rgba(0, 0, 0, 0.08)' },
  e2: { fill: '#FFFFFF', border: 'rgba(0, 0, 0, 0.15)' },
  e3: { fill: '#FFFFFF', border: 'rgba(0, 0, 0, 0.15)' },
  e4: { fill: '#FFFFFF', border: 'rgba(0, 0, 0, 0.15)' },
  inset: { fill: '#EFF4F9', border: 'rgba(0, 0, 0, 0.08)' },
};

/**
 * The five radii (SYSTEM §3.1). Every other radius is drift (52 distinct
 * values when measured). Named aliases of `responsiveBorderRadius`, not a
 * second ladder: the geometry still lives in `utils/scaling.ts`.
 */
export const radius = {
  /** Cards and list groups. */
  card: responsiveBorderRadius.lg,
  /** Sheets - TOP corners only. */
  sheet: responsiveBorderRadius.xl,
  /** Buttons, inputs, segmented controls. */
  control: responsiveBorderRadius.md,
  /** Chips and pills. */
  pill: responsiveBorderRadius.full,
  /** Hero stages. */
  stage: responsiveBorderRadius['2xl'],
} as const;

// ---------------------------------------------------------------------------
// §3.3 World tokens: glow, scrim, highlight, light
// ---------------------------------------------------------------------------

/** A radial glow pool, in the shape the SVG `Glow` primitive draws. */
export interface RadialGlow {
  kind: 'radial';
  /** Centre colour; the edge is the same hue at alpha 0. */
  center: string;
  edge: string;
  /** Diameter as a multiple of the stage width. */
  diameter: number;
  /** Centre position from the top, as a fraction of stage height. */
  centerY: number;
}

/** "Lit from within": an outer glow plus a top-to-bottom inner fill. */
export interface ActiveGlow {
  kind: 'active';
  /** Outer glow as a CSS `box-shadow` (renders on Android via boxShadow). */
  outer: string;
  /** Inner linear fill, top colour -> bottom colour. */
  innerTop: string;
  innerBottom: string;
}

const radialGlow = (hue: string, alpha: number): RadialGlow => ({
  kind: 'radial',
  center: withAlpha(hue, alpha),
  edge: withAlpha(hue, 0),
  diameter: 1.4,
  centerY: 0.35,
});

const activeGlow = (hue: string, outerAlpha: number): ActiveGlow => ({
  kind: 'active',
  outer: `0px 0px 12px 1px ${withAlpha(hue, outerAlpha)}`,
  innerTop: withAlpha(hue, 0.14),
  innerBottom: withAlpha(hue, 0.05),
});

/**
 * Glows are INFORMATION (owned, active, ready, critical), never decoration.
 * `hue` defaults to `accent.brand`; a scene may pass its identity hue.
 * Light mode: glows are off (callers render nothing when `darkMode` is false).
 */
/*
 * Strengths halved on 2026-12-12 (owner: "less AI look"): the coloured halo
 * behind every object was the loudest generic tell in the app. The light that
 * carries meaning lives in the art (`GlowMask` lit parts); the pool behind it
 * is now a faint warmth, not a halo.
 */
export const glow = {
  /** The soft pool behind a hero object. */
  ambient: (hue: string = BRAND): RadialGlow => radialGlow(hue, 0.1),
  /** Secondary stages, and the default under Reduce Transparency. */
  ambientQuiet: (hue: string = BRAND): RadialGlow => radialGlow(hue, 0.05),
  /** The Atlas active state. Masked asset regions use the same hue via `GlowMask`. */
  active: (hue: string = BRAND): ActiveGlow => activeGlow(hue, 0.22),
  /**
   * `active` in danger red at 0.35: replaces the HUD's hand-rolled vital glow.
   * NOT halved with the others: it carries state (a vital below 30), and the
   * plain pass keeps every glow that means something.
   */
  critical: (): ActiveGlow => activeGlow(DANGER, 0.35),
} as const;

/** A linear blend from the canvas colour at `from` alpha to `to` alpha. */
export interface StageFade {
  color: string;
  fromAlpha: number;
  toAlpha: number;
  /** Fraction of the stage height the fade covers. */
  extent: number;
}

export const scrim = {
  /** The `ImageScrim` curve (t squared), now named. Unchanged. */
  image: { curve: 'quadratic' as const, strength: 0.72, color: CANVAS },
  /** Replaces `colors.dark.overlay` (0.6 black) and the per-modal scrims. */
  modal: 'rgba(2, 8, 16, 0.64)',
  /** Blend a stage into the canvas at its top edge, so there is no box edge. */
  stageTop: { color: CANVAS, fromAlpha: 0, toAlpha: 1, extent: 0.24 } as StageFade,
  /** Same at the bottom edge. */
  stageBottom: { color: CANVAS, fromAlpha: 0, toAlpha: 1, extent: 0.24 } as StageFade,
} as const;

export const highlight = {
  /** The 1 px top-edge rim highlight of §3.1. */
  rim: 'rgba(255, 255, 255, 0.10)',
  rimWidth: 1,
} as const;

/**
 * Light direction. UI light comes from ABOVE: highlights on the top edge,
 * shadows straight down (x = 0, y > 0). `key` documents the bake rig
 * (`art/game-assets-v1/source`): key upper-left, soft fill, rim from behind,
 * AO in seams, transparent background, rendered at 3x. Close enough to "top"
 * that chrome and baked assets agree; never offset UI shadows sideways.
 */
export const light = {
  direction: 'top' as const,
  key: 'upper-left' as const,
} as const;
