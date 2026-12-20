/**
 * Glassmorphism Design System Utilities
 *
 * The names are historical: these helpers predate the depth system and most of
 * them were never glass. Since immersive Stage 2 (S2B) every helper reads the
 * depth tokens in `lib/config/depth.ts` (SYSTEM §3.1, §3.4, §5.2, §6.3 step 2)
 * instead of mixing its own rgba literals:
 *
 *   getGlassCard / getGlassContainer / getGlassHeader  -> e1 (e2 for a lead card)
 *   getGlassButton / getGlassTab                        -> e1 / inset, e2 + tint when active
 *   getGlassIconContainer / getGlassCategoryTabsContainer -> inset (wells, tracks)
 *   getGlassTabBar                                      -> glassOpaque.bar (content scrolls under it)
 *   getPlatformShadows                                  -> elevationStyle(level)
 *
 * Glass (`glass.*`) is only for things that float over other content (§3.4).
 * The tab bar floats over scrolling content with no blur behind it, so it
 * takes the opaque fill. Everything else is chrome on the canvas or inside a
 * card.
 *
 * Light mode reads `elevationLight`: flat, no highlight and no shadow (light is
 * a legacy path, depth.ts). Signatures are unchanged so the ~60 importers move
 * for free; parameters the token ladder no longer honours are kept and
 * documented as ignored.
 */

import {
  accentSplit,
  elevation as elevationTokens,
  elevationLight,
  elevationStyle,
  glass,
  glassOpaque,
  radius,
} from '@/lib/config/theme';
import type { ElevationLevel, ElevationStyle } from '@/lib/config/theme';
import { Platform, ViewStyle } from 'react-native';
import { responsiveBorderRadius, scale } from './scaling';

/** Levels with a fill and a border in both themes (everything but e0). */
type SurfaceLevel = Exclude<ElevationLevel, 'e0'>;

/**
 * Fill + four-sided border of one level, in the active theme. Never one
 * without the other (§3.1: "one unit per level").
 */
export function surfaceColors(
  level: SurfaceLevel,
  darkMode: boolean,
): Pick<ViewStyle, 'backgroundColor' | 'borderColor'> {
  const token = darkMode ? elevationTokens[level] : elevationLight[level];
  return {
    backgroundColor: token.fill,
    ...(token.border ? { borderColor: token.border } : null),
  };
}

/**
 * The shadow half of a level: `elevationStyle()` in dark mode, nothing in
 * light mode (the light ladder is flat).
 */
function surfaceShadow(level: SurfaceLevel, darkMode: boolean): ElevationStyle {
  return darkMode ? elevationStyle(level) : {};
}

/**
 * Map the legacy numeric `elevation` argument onto the ladder. Measured over
 * the 40 importers on 2026-12-10: 3-5 are CTA/bubble lifts (e1, the lightest
 * shadow, because buttons carry no glow and nothing inside a card carries a
 * real shadow), 6-10 are card and panel lifts (e2), 12-16 are the modal and
 * popup shells (e3). Nothing maps to e4: that level is only for
 * `MilestoneSheet` (SYSTEM §5.1).
 */
export function elevationLevelFor(legacyElevation: number): 'e1' | 'e2' | 'e3' {
  if (legacyElevation >= 12) return 'e3';
  if (legacyElevation >= 6) return 'e2';
  return 'e1';
}

/**
 * Platform-specific shadow for a legacy elevation number.
 *
 * Returns `elevationStyle(elevationLevelFor(elevation))`: on web one
 * `boxShadow` (top highlight + drop), on native the black `shadow*` props plus
 * Android `elevation`. Light comes from above, so the shadow always falls
 * straight down; the old per-call `opacity`, `offsetY` and `radius` (which let
 * one composer cast its shadow UPWARD) are kept in the signature for the
 * importers and ignored.
 */
export function getPlatformShadows(
  elevation: number = 8,
  _opacity: number = 0.15,
  _offsetY: number = 0,
  _radius: number = 20,
): ElevationStyle {
  return elevationStyle(elevationLevelFor(elevation));
}

/**
 * Base container: an e1 surface (SYSTEM §6.3 step 2 - containers sit on the
 * canvas, they do not float, so they are not glass). `opacity` is ignored: a
 * low-alpha fill over busy content is what read as a "dirty overlay" (§3.4).
 * Border width is unchanged so no layout moves.
 */
export function getGlassContainer(darkMode: boolean = false, _opacity: number = 0.3): ViewStyle {
  return {
    ...surfaceColors('e1', darkMode),
    borderWidth: 1.5,
    borderRadius: radius.card,
    ...surfaceShadow('e1', darkMode),
  };
}

/**
 * Card surface. `elevation >= 10` is the "lead" card of a screen (the hero
 * cards pass 10-12) and gets e2; everything else is e1.
 */
export function getGlassCard(darkMode: boolean = false, elevation: number = 8): ViewStyle {
  const level: SurfaceLevel = elevation >= 10 ? 'e2' : 'e1';
  return {
    ...surfaceColors(level, darkMode),
    borderWidth: 1,
    borderRadius: radius.card,
    ...surfaceShadow(level, darkMode),
  };
}

/**
 * Secondary button chrome. Buttons sit inside cards, and nothing inside a card
 * carries a shadow (§3.1 nesting), so this is fill + border only: e1 at rest,
 * e2 with the accent tint border when active (the DepthCard "selected" unit).
 */
export function getGlassButton(darkMode: boolean = false, active: boolean = false): ViewStyle {
  return {
    ...surfaceColors(active ? 'e2' : 'e1', darkMode),
    ...(active ? { borderColor: accentSplit.tintBorder } : null),
    borderWidth: 1.5,
    borderRadius: responsiveBorderRadius.lg,
  };
}

/**
 * Tab inside a segmented track: the inset well at rest, e2 + tint border when
 * active. No shadow (it is inside the track).
 */
export function getGlassTab(darkMode: boolean = false, active: boolean = false): ViewStyle {
  return {
    ...surfaceColors(active ? 'e2' : 'inset', darkMode),
    ...(active ? { borderColor: accentSplit.tintBorder } : null),
    borderWidth: 1.5,
    borderRadius: responsiveBorderRadius.lg,
  };
}

/**
 * Round icon well. Always inside a card, so the inset level (its inner shadow
 * renders on web only; native gets fill + border).
 */
export function getGlassIconContainer(darkMode: boolean = false, size: number = 48): ViewStyle {
  return {
    width: scale(size),
    height: scale(size),
    borderRadius: scale(size / 2),
    ...surfaceColors('inset', darkMode),
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    ...surfaceShadow('inset', darkMode),
  };
}

/**
 * Header panel: an e1 surface with its padding.
 */
export function getGlassHeader(darkMode: boolean = false): ViewStyle {
  return {
    ...surfaceColors('e1', darkMode),
    borderRadius: radius.card,
    padding: scale(18),
    borderWidth: 1,
    ...surfaceShadow('e1', darkMode),
  };
}

/**
 * Tab bar container style. Content scrolls under the bar, so the fill is
 * OPAQUE (`glassOpaque.bar`, the same colour at alpha 1).
 *
 * It used to be `glass.bar` (0.88) spread into both `tabBarStyle` and a
 * `tabBarBackground` view, for a stacked 0.986. On a device that 1.4% was
 * still readable: the owner's 2026-12-19 screenshots show "Earn $500" and
 * "Hold $2,500 in cash" through the bar (pixels #0B1B2C -> #0E1E2E under the
 * text). There is no backdrop blur on iOS or Android (`expo-blur` was pulled),
 * and depth.ts's rule is "translucent glass only over a real blur", so the bar
 * is one opaque layer now and `app/(tabs)/_layout.tsx` draws no second one.
 *
 * The top edge is the token hairline, a structural divider (Hard Rule #7
 * allows it). No shadow: light comes from above, and the old upward shadow
 * fell the wrong way.
 */
export function getGlassTabBar(darkMode: boolean = false): ViewStyle {
  return {
    backgroundColor: darkMode ? glassOpaque.bar : elevationLight.e3.fill,
    borderTopWidth: 1,
    borderTopColor: darkMode ? glass.barHairline : (elevationLight.e1.border ?? undefined),
    ...Platform.select({
      android: {
        elevation: 0,
      },
      default: {},
    }),
  };
}

/**
 * Glass app card style
 */
export function getGlassAppCard(darkMode: boolean = false): ViewStyle {
  return getGlassCard(darkMode, 2);
}

/**
 * Category tabs track: the inset well (SYSTEM §3.1 "segmented track").
 */
export function getGlassCategoryTabsContainer(darkMode: boolean = false): ViewStyle {
  return {
    ...surfaceColors('inset', darkMode),
    borderRadius: responsiveBorderRadius.xl,
    padding: scale(4),
    borderWidth: 1,
    ...surfaceShadow('inset', darkMode),
  };
}
