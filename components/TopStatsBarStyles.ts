/**
 * Styles for TopStatsBar - the quiet two-row HUD (immersive Stage 2, S1 U1).
 *
 *   row 1  cash · gems · season + date line · Next week
 *   row 2  three vital rings (number beside) · age / lineage · settings · store
 *
 * Quiet chrome: one glass bar from the depth tokens, numbers white, ONE filled
 * control (Next week), no tinted pills, full borders only (Hard Rule #7). Both
 * rows are exactly one touch target tall, so the bar's height is fixed by
 * arithmetic rather than by whatever its contents happen to measure:
 *
 *   HUD_HEIGHT = pad + row + gap + row + pad = 8 + 44 + 8 + 44 + 8 = 112 pt
 *
 * (it was about 203 pt by the same arithmetic over the old four-row left
 * column, and 160 pt minimum: see `/home/claude/swarm/stage2/S2C.md`).
 */
import { StyleSheet } from 'react-native';
import { responsiveFontSize, responsiveSpacing, touchTargets, scale, fontScale } from '@/utils/scaling';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { MIN_TOUCH_TARGET } from '@/utils/touchTargets';
import {
  accentSplit,
  colors,
  elevation as depthElevation,
  elevationStyle,
  glass,
  glassOpaque,
  radius,
  typography,
} from '@/lib/config/theme';
import { numberStyles, tier3, tier4 } from '@/lib/config/hierarchy';

/** One HUD row: exactly one touch target tall. */
export const HUD_ROW_HEIGHT = touchTargets.minimum;
/** Top and bottom padding of the bar. */
export const HUD_PAD_V = scale(8);
/** Space between the two rows. */
export const HUD_ROW_GAP = scale(8);
/** Horizontal padding of the bar. */
export const HUD_PAD_H = scale(10);
/** Gap between neighbours inside a row. */
export const HUD_ITEM_GAP = scale(6);
/** The Buy gems '+' is drawn this wide (VIS-5); hitSlop makes up the 44 pt. */
export const GEM_PURCHASE_WIDTH = scale(20);
/**
 * Buy gems' hitSlop. ASYMMETRIC on purpose: the date line is a LATER sibling
 * past the row gap, and a later sibling wins an overlapping hit test, so the
 * slop may reach at most one row gap to the right or the date line's left
 * edge takes the taps. The rest goes LEFT, over the gem balance, which opens
 * the very same wallet, so the overlap costs no action.
 */
export const GEM_PURCHASE_SLOP = {
  right: HUD_ITEM_GAP,
  left: Math.max(0, Math.ceil(scale(MIN_TOUCH_TARGET) - GEM_PURCHASE_WIDTH - HUD_ITEM_GAP)),
  top: 0,
  bottom: 0,
} as const;
/** Next week is drawn this tall (a filled pill inside the 44 pt row). */
export const NEXT_WEEK_HEIGHT = scale(36);
/**
 * Next week's hitSlop: the pill is centred in its 44 pt row, so the slop is
 * exactly the space above and below it - the target is the full row height
 * and never reaches past the row (a rounded `hitSlopToMinTarget` overshot it
 * by half a point at 390). No horizontal slop: the pill is already at least
 * 84 pt wide, and a left slop would only creep toward the date line.
 */
export const NEXT_WEEK_SLOP = {
  top: (HUD_ROW_HEIGHT - NEXT_WEEK_HEIGHT) / 2,
  bottom: (HUD_ROW_HEIGHT - NEXT_WEEK_HEIGHT) / 2,
  left: 0,
  right: 0,
} as const;
/** A vital quick-action button's drawn height: a full touch target, no slop. */
export const QUICK_ACTION_HEIGHT = scale(MIN_TOUCH_TARGET);
/** The whole bar: 112 pt at the 375 pt baseline. */
export const HUD_HEIGHT = HUD_PAD_V * 2 + HUD_ROW_HEIGHT * 2 + HUD_ROW_GAP;

/** Vital ring geometry (S1 U1: 32 pt, the number beside it). */
export const HUD_RING_SIZE = scale(32);
export const HUD_RING_STROKE = scale(4);
export const HUD_RING_GLYPH = scale(14);
/** Drawn size of the settings and store discs inside their 44 pt targets. */
export const HUD_DISC_SIZE = scale(36);
const DISC_INSET = (HUD_ROW_HEIGHT - HUD_DISC_SIZE) / 2;

/** The HUD's one quiet outline (gems): the e2 border, neutral. */
const QUIET_OUTLINE = depthElevation.e2.border ?? colors.dark.border;

export const styles = StyleSheet.create({
  // The bar is dark in both themes: everything on it is white-on-glass, and
  // the legacy light theme had no reading of the new chrome (depth.ts: light
  // mode is a flat legacy path). No border: the bar is full-bleed, so a border
  // would only draw its two side edges on the screen frame; the e2 drop shadow
  // separates it from the content below.
  container: {
    flexDirection: 'column',
    height: HUD_HEIGHT,
    paddingHorizontal: HUD_PAD_H,
    paddingTop: HUD_PAD_V,
    paddingBottom: HUD_PAD_V,
    rowGap: HUD_ROW_GAP,
    backgroundColor: glass.bar,
    // Above the screen content, so the vital quick-action popover that opens
    // below row 2 is never drawn under it (the bar no longer clips).
    zIndex: Z_INDEX.DROPDOWN,
    ...elevationStyle('e2'),
  },

  /** Both rows: one line, never wrapped. What yields is named per row. */
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    height: HUD_ROW_HEIGHT,
    columnGap: HUD_ITEM_GAP,
  },
  // Free space between the left and right groups of a row. Row 2 shows the
  // transient "Saved" chip in it when there is room.
  // It sits between two column gaps, so when it collapses to zero (a tight
  // row 2) it still cost two gaps; the negative margin hands one back. That
  // gap is what row 2's age needed: on a 393 pt iPhone it rendered "A..."
  // (owner TestFlight shots, 2026-12-20).
  spacer: {
    flex: 1,
    minWidth: 0,
    marginRight: -HUD_ITEM_GAP,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  // ── Row 1: cash ─────────────────────────────────────────────────────────
  // Stage 0 (S1 U1): the cash never shrinks below its text. The figure is
  // `formatHudMoney`, at most HUD_MONEY_MAX_CHARS (7) characters, so its
  // natural width is bounded; squeezing it is what printed "$9....". No pill
  // and no wallet glyph: the "$" names it, and the number is the chrome.
  moneyChipTarget: {
    flexShrink: 0,
    minHeight: HUD_ROW_HEIGHT,
    justifyContent: 'center',
  },
  chipTextContainer: {
    flexShrink: 0,
  },
  cashText: {
    ...numberStyles.medium,
    color: colors.palette.white,
    flexShrink: 0,
  },

  // ── Row 1: gems ─────────────────────────────────────────────────────────
  /** The gem figure (and the base of every white HUD number). */
  chipText: {
    color: colors.palette.white,
    fontWeight: '600',
    /**
     * PLAYER REPORT (1.4 bug-reports): "the money, savings, and diamonds (or
     * gems) the font(or size) of them is very tiny". `base` (14 pt) rather than
     * caption-size `sm`, with a SCALED line box so the descenders never clip
     * once `fontScale` climbs on a tablet.
     */
    fontSize: responsiveFontSize.base,
    lineHeight: scale(20),
    fontVariant: ['tabular-nums'],
  },
  // Sibling hit areas share one quiet outline; neither intercepts the other's
  // tap. The group never shrinks: squeezed, a two-digit balance read '2..'.
  gemChipGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    minHeight: HUD_ROW_HEIGHT,
  },
  /** The outline both gem targets sit in. Full border, no fill. */
  gemChipBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: scale(30),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: QUIET_OUTLINE,
    backgroundColor: 'transparent',
  },
  gemBalanceTarget: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    flexShrink: 0,
  },
  gemBalanceContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: scale(6),
    paddingRight: scale(2),
  },
  chipIcon: {
    marginRight: scale(4),
    flexShrink: 0,
  },
  gemNumberContainer: { flexShrink: 0, minWidth: scale(10), justifyContent: 'center', alignItems: 'center' },
  gemNumber: { lineHeight: undefined, includeFontPadding: false, textAlign: 'center', textAlignVertical: 'center' },
  // Drawn narrow (VIS-5); GEM_PURCHASE_SLOP brings it to 44 pt wide.
  gemPurchaseTarget: {
    width: GEM_PURCHASE_WIDTH,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  /** A bare glyph slot inside the outline: no fill, no second pill. */
  gemChipPlus: {
    width: scale(16),
    height: scale(16),
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  // ── Row 1: date line ────────────────────────────────────────────────────
  // ONE line ("Jan · wk 1") with the season glyph inline; it replaces the
  // four-line date box and the season disc. It is the element that yields
  // if row 1 ever runs out of room (it shrinks its type; the cash never does).
  dateLine: {
    // Pushes the date and Next week to the right edge without a spacer view
    // (a spacer would cost two row gaps of the 375 pt budget).
    marginLeft: 'auto',
    gap: scale(3),
    flexShrink: 1,
    minWidth: 0,
  },
  dateText: {
    ...tier3,
    color: colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },

  // ── Row 1: Next week, the one fill ──────────────────────────────────────
  nextWeekContainer: { flexShrink: 0 },
  nextWeekButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: NEXT_WEEK_HEIGHT,
    minWidth: scale(84),
    paddingHorizontal: scale(8),
    borderRadius: radius.control,
  },
  nextWeekLabel: {
    color: colors.palette.white,
    fontSize: responsiveFontSize.base,
    lineHeight: fontScale(18),
    fontWeight: '600',
  },

  // ── Row 2: vitals ───────────────────────────────────────────────────────
  vitalsRingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // 6, not 8: each vital is already ring + number, so the pairs read as
    // separate at 6 and the four points go to the age (row 2 budget test).
    columnGap: scale(6),
    flexShrink: 0,
  },
  vitalRingCell: {
    position: 'relative',
  },
  /** Ring and number side by side; the pair is one 44 pt target. */
  vitalRingTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: scale(3),
    minHeight: HUD_ROW_HEIGHT,
  },
  vitalRingWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vitalRingLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  /** Long-press affordance on vitals that carry quick actions - see TopStatsBar. */
  vitalRingMoreDot: {
    width: scale(3),
    height: scale(3),
    borderRadius: scale(1.5),
    backgroundColor: colors.dark.textMuted,
  },
  /** The vital's number: white, like every HUD number (the identity hue is
   *  on the ring and glyph; state paints only the number - Program 4). */
  vitalRingValue: {
    color: colors.palette.white,
    fontSize: responsiveFontSize.base,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    lineHeight: fontScale(18),
  },
  /** A vital at or under CRITICAL_VITAL: colour AND weight change together,
   *  so the one number that needs a decision is the one that reads bold. */
  vitalRingValueCritical: {
    color: accentSplit.dangerText,
    fontWeight: typography.weight.bold,
  },
  vitalRingDisease: {
    position: 'absolute',
    top: -scale(3),
    right: -scale(5),
    backgroundColor: colors.palette.warning,
    borderRadius: scale(7),
    width: scale(14),
    height: scale(14),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: glass.bar,
    zIndex: 10,
  },
  diseaseIndicatorSerious: {
    backgroundColor: colors.palette.danger,
  },
  diseaseIndicatorCritical: {
    backgroundColor: '#DC2626',
  },

  // ── Row 2: age and lineage ──────────────────────────────────────────────
  // "Age 20", plus "Gen 2 · P1" only when there IS a lineage (a first life
  // does not need "Gen 1"). Quiet metadata, two short lines in one row.
  lifeMeta: {
    flexShrink: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  lifeMetaText: {
    ...tier4,
    color: colors.dark.textMuted,
    fontVariant: ['tabular-nums'],
  },
  lineageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: scale(2),
  },

  // ── Row 2: discs ────────────────────────────────────────────────────────
  discRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  /** A 44 pt target drawing a 36 pt disc (the padding is the difference). */
  iconButton: {
    width: HUD_ROW_HEIGHT,
    height: HUD_ROW_HEIGHT,
    padding: DISC_INSET,
    borderRadius: HUD_ROW_HEIGHT / 2,
    backgroundColor: 'transparent',
  },

  // ── Vital quick actions: a popover on the opaque sheet glass ────────────
  // It opens OVER the identity card, and no blur is drawn behind it, so the
  // translucent `glass.sheet` let the character's name read through it
  // (stage-2 shots). Translucent glass only over a real blur (depth.ts).
  quickActionsContainer: {
    position: 'absolute',
    top: HUD_ROW_HEIGHT,
    left: 0,
    minWidth: scale(150),
    backgroundColor: glassOpaque.sheet,
    borderWidth: 1,
    borderColor: depthElevation.e3.border ?? colors.dark.border,
    borderRadius: radius.card,
    padding: responsiveSpacing.sm,
    rowGap: responsiveSpacing.xs,
    zIndex: Z_INDEX.DROPDOWN,
    ...elevationStyle('e3'),
  },
  quickActionButton: {},
  /**
   * Secondary (tonal) button: tint fill, tint border on all four sides. Drawn
   * a full 44 pt tall: the buttons stack `rowGap` (xs) apart, so a hitSlop
   * large enough to lift a 26 pt button to 44 would reach into its neighbour.
   */
  quickActionContent: {
    minHeight: QUICK_ACTION_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: responsiveSpacing.xs,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: accentSplit.tintBorder,
    backgroundColor: accentSplit.tint,
  },
  quickActionText: {
    color: accentSplit.brandText,
    fontSize: responsiveFontSize.sm,
    lineHeight: fontScale(16),
    fontWeight: '600',
  },
});
