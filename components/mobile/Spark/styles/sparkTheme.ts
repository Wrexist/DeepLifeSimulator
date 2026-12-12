/**
 * Spark theme tokens — app-specific overlays on the global theme.
 *
 * The identity colour is ONE value, `SPARK_COLORS.accent` (rose), tinted at the
 * call site with `withAlpha` from `@/lib/config/theme`. It is a flat fill on
 * the one primary action (Like, the premium upsell CTA) and a flat tint
 * everywhere else. No Spark surface draws a gradient any more.
 */

import { accent, colors } from '@/lib/config/theme';

/** Legacy rose → orange pair. No Spark surface renders it; kept for importers outside the app. */
export const SPARK_GRADIENT = ['#F43F5E', '#FB923C'] as const;

/**
 * Swipe-action GLYPH colours. Pass and Super-like are neutral bubbles with a
 * coloured glyph (the dating-app convention: red X, blue star); Like is the one
 * filled, branded primary (flat rose). Rewind and Boost are `plain`
 * Buttons under the action row and take no colour of their own.
 */
export const SPARK_ACTION = {
  pass: accent.dangerText,             // X / pass
  superLike: accent.brandText,         // ⭐ super-like
} as const;

/**
 * The deck's geometry (audit/S3.md §A1). The next profile peeks behind the top
 * card at `peekScale`, `peekOffset` pt lower; a drag rotates the top card by at
 * most `maxRotateDeg` (none under Reduce Motion).
 */
export const SPARK_DECK = {
  peekScale: 0.95,
  peekOffset: 8,
  maxRotateDeg: 8,
} as const;

/**
 * The profile card's portrait plate: the face at `avatarSize` pt on a plate
 * taking `plateShare`% of the card (`plateShareExpanded`% while the prompt is
 * open), one ambient glow of `glowSize` pt behind the head.
 */
export const SPARK_CARD = {
  avatarSize: 260,
  glowSize: 280,
  plateShare: 62,
  plateShareExpanded: 42,
} as const;

/** Spark motion timings (ms). Respect reduced-motion at call site. */
export const SPARK_MOTION = {
  cardSnap: 280,
  cardSwipeOut: 360,
  matchCelebration: 800,
  matchCelebrationHold: 1600,
  buttonPress: 180,
  modalIn: 300,
} as const;

/** Pulse-style semantic colors. Use named tokens at call sites. */
export const SPARK_COLORS = {
  // Brand
  accent: '#F43F5E',                    // matches SPARK_GRADIENT[0]
  accentSecondary: '#FB923C',           // matches SPARK_GRADIENT[1]
  // Semantic
  danger: colors.palette.danger,
  warning: colors.palette.warning,
  success: colors.palette.success,
  info: colors.palette.info,
  // Premium tiers
  tierFree: colors.palette.dark500,
  tierPlus: colors.palette.primary,
  tierUltra: '#F59E0B',                 // gold
  // Engagement (matches Pulse for visual consistency across the phone)
  like: colors.palette.danger,
  pass: colors.palette.dark500,
  superLike: '#3B82F6',
} as const;
