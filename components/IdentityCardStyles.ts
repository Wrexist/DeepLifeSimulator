import { colors, uiPalette, accent, financeColors, withAlpha, typography, elevationStyle, radius } from '@/lib/config/theme';
/**
 * Styles for IdentityCard. Extracted verbatim to slim the component file.
 * Static module-level StyleSheet.
 */
import { Platform, StyleSheet } from 'react-native';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, fontScale } from '@/utils/scaling';
import { rhythm, tier2, tier4 } from '@/lib/config/hierarchy';

export const styles = StyleSheet.create({
  cardContainer: {
    position: 'relative',
    width: '100%',
  },
  card: {
    borderRadius: responsiveBorderRadius.lg,
    padding: responsiveSpacing.xl,
    marginBottom: responsiveSpacing.lg,
    alignItems: 'center',
    width: '100%',
    backgroundColor: uiPalette.surface,
    borderWidth: 0,
  },
  /** The compact identity strip (Program 4): avatar · name + facts · net worth. */
  // Faint enough not to strike through the net-worth line it sits behind (VIS-19).
  heroBackdrop: { position: 'absolute', right: 0, bottom: 0, width: '70%', height: scale(80), opacity: 0.06 },
  recordHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', gap: responsiveSpacing.sm },
  recordLabel: { ...tier4, color: uiPalette.muted, letterSpacing: 1, fontVariant: ['tabular-nums'] },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    overflow: 'hidden',
    minHeight: scale(120),
    borderWidth: 1,
    borderColor: colors.dark.border,
    alignItems: 'center',
    gap: scale(12),
    padding: responsiveSpacing.md,
    marginBottom: rhythm.tight,
  },
  stripAvatar: {
    position: 'relative',
  },
  compactStrip: {
    minHeight: 0,
    padding: responsiveSpacing.compact,
    gap: responsiveSpacing.sm,
    marginBottom: 0,
  },
  compactAvatar: { width: scale(52), height: scale(52) },
  compactAvatarGlow: { width: scale(60), height: scale(60), borderRadius: scale(30) },
  compactText: { minWidth: 0, gap: responsiveSpacing.xs },
  compactDetails: { marginBottom: 0 },
  scenarioNote: { marginVertical: responsiveSpacing.sm },
  stripText: {
    flex: 1,
    minWidth: scale(120),
    gap: scale(8),
  },
  stripMeta: {
    ...tier4,
    color: uiPalette.muted,
  },
  stripWorth: {
    flexShrink: 0,
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: scale(8),
    minHeight: scale(44),
    justifyContent: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
    paddingTop: responsiveSpacing.sm,
  },
  stripWorthValue: {
    fontSize: fontScale(17),
    lineHeight: fontScale(22),
    fontWeight: '600',
    color: uiPalette.paper,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  stripWorthLabel: {
    ...tier4,
    color: uiPalette.muted,
  },
  stripFlow: {
    ...tier4,
    fontVariant: ['tabular-nums'],
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: responsiveSpacing.md,
  },
  avatar: {
    width: scale(68),
    height: scale(68),
    borderRadius: responsiveBorderRadius.md,
    borderWidth: 2,
    borderColor: colors.dark.borderStrong,
    // Now wraps an SVG rather than being an <Image>: centre and clip the child
    // so the ring stays a ring.
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // A ring 4pt larger than the avatar on every side, so it is centred on the
  // frame (scale(68), compact 52). It was a raw 60 box at -3/-3, which sat
  // up and left of it (VIS-19).
  avatarGlow: {
    position: 'absolute',
    width: scale(76),
    height: scale(76),
    borderRadius: scale(38),
    backgroundColor: withAlpha(accent.info, 0.15),
    top: -scale(4),
    left: -scale(4),
    zIndex: -1,
  },
  name: {
    ...tier2,
    fontSize: fontScale(16),
    lineHeight: fontScale(21),
    color: uiPalette.navy,
    // Light mode: subtle text shadow for name
    ...Platform.select({
      web: { textShadow: '0px 1px 2px rgba(0,0,0,0.1)' } as any,
      default: {
        textShadowColor: withAlpha(colors.palette.black, 0.1),
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 2,
      },
    }),
    letterSpacing: -0.5,
  },
  nameDark: {
    color: uiPalette.paper,
    textShadowColor: 'transparent',
  },
  text: {
    fontSize: responsiveFontSize.lg,
    color: uiPalette.surface,
    marginBottom: 2,
    fontWeight: '600',
  },
  textDark: {
    color: uiPalette.secondary,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: responsiveSpacing.lg,
    width: '100%',
    gap: responsiveSpacing.sm,
  },
  statItem: {
    // Equal halves with one consistent gap — guarantees pixel-perfect symmetry.
    flexBasis: 0,
    flexGrow: 1,
    minWidth: '47%',
    height: responsiveSpacing['4xl'], // fixed height across all four cards
    backgroundColor: withAlpha(uiPalette.white, 0.06),
    borderRadius: responsiveBorderRadius.md,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  statLabel: {
    fontSize: responsiveFontSize.xs,
    color: withAlpha(uiPalette.line, 0.55),
    marginBottom: 4,
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  statLabelDark: {
    color: withAlpha(uiPalette.line, 0.55),
  },
  statValue: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  statValueDark: {
    color: uiPalette.paper,
  },
  list: {
    borderRadius: responsiveBorderRadius.xl,
    marginBottom: responsiveSpacing.lg,
    width: '100%',
    overflow: 'hidden',
    ...elevationStyle('e1'),
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    minHeight: scale(44),
    borderBottomWidth: 1,
    borderColor: colors.dark.border,
  },
  listItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  listLabel: {
    fontSize: fontScale(14),
    color: uiPalette.slate,
    marginLeft: responsiveSpacing.sm,
  },
  listLabelDark: {
    color: uiPalette.paper,
  },
  // Layout only: the Sheet owns fill, border, radius, clip and shadow (S2D).
  modal: {
    width: '95%',
    maxWidth: scale(600),
    height: '90%',
    maxHeight: scale(800),
  },
  modalHeaderNew: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: scale(20),
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(colors.palette.black, 0.1),
    minHeight: scale(60),
  },
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    flex: 1,
    marginRight: scale(12),
  },
  modalTitleNew: {
    fontSize: fontScale(22),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
    flexShrink: 1,
  },
  modalTitleNewDark: {
    color: uiPalette.paper,
  },
  modalCloseButton: {
    padding: scale(8),
    minWidth: scale(40),
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.dark.border,
  },
  modalTitle: {
    fontSize: responsiveFontSize['2xl'],
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
    textAlign: 'center',
  },
  modalTitleDark: {
    color: uiPalette.paper,
  },
  modalContent: {
    flex: 1,
  },
  modalContentContainer: {
    padding: scale(20),
    paddingBottom: scale(30),
    flexGrow: 1,
  },
  modalSection: {
    marginBottom: scale(28),
  },
  modalSectionTitle: {
    fontSize: fontScale(22),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
    marginBottom: scale(18),
    lineHeight: fontScale(28),
  },
  modalSectionTitleDark: {
    color: uiPalette.white,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: uiPalette.paper,
    borderRadius: scale(12),
    padding: scale(18),
    marginBottom: scale(14),
    gap: scale(10),
    borderWidth: 1,
    borderColor: uiPalette.line,
    minHeight: scale(50),
  },
  modalItemDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  modalText: {
    fontSize: fontScale(17),
    color: uiPalette.surface,
    flex: 1,
    fontWeight: '600',
    lineHeight: fontScale(24),
  },
  modalTextDark: {
    color: uiPalette.white,
  },
  modalSubText: {
    fontSize: fontScale(15),
    color: uiPalette.muted,
    flex: 1,
    lineHeight: fontScale(22),
  },
  modalSubTextDark: {
    color: uiPalette.muted,
  },
  negativeText: {
    color: '#DC2626',
  },
  closeButton: {
    alignSelf: 'center',
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  closeText: {
    fontSize: responsiveFontSize.lg,
    color: uiPalette.white,
    fontWeight: '600',
  },

  // Trait bonus styles
  traitContainer: {
    backgroundColor: uiPalette.paper,
    borderRadius: scale(12),
    padding: scale(18),
    marginBottom: scale(14),
    borderWidth: 1,
    borderColor: uiPalette.line,
    minHeight: scale(60),
  },
  traitContainerDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  traitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: responsiveSpacing.xs,
  },
  traitName: {
    fontSize: fontScale(17),
    fontWeight: '600',
    color: uiPalette.surface,
    marginLeft: responsiveSpacing.xs,
    lineHeight: fontScale(24),
  },
  traitNameDark: {
    color: uiPalette.paper,
  },
  traitBonuses: {
    marginLeft: responsiveSpacing.lg,
  },
  bonusItem: {
    marginBottom: responsiveSpacing.xs,
  },
  bonusText: {
    fontSize: fontScale(15),
    color: uiPalette.muted,
    lineHeight: fontScale(22),
  },
  modalSubSection: {
    marginLeft: scale(16),
    marginBottom: scale(8),
    marginTop: scale(-4),
  },
  modalSubItem: {
    paddingVertical: scale(6),
    paddingLeft: scale(8),
  },
  modalSubItemDark: {
    // Inherit dark mode from parent
  },
  modalSubItemDetails: {
    marginTop: scale(2),
    marginLeft: scale(12),
  },
  bonusTextDark: {
    color: uiPalette.muted,
  },
  positiveBonus: {
    color: accent.success,
    fontWeight: '500',
  },
  negativeBonus: {
    color: accent.dangerText,
    fontWeight: '500',
  },
  youthPillButton: {
    // Pinned to the Age card's corner so the centered label+value stay
    // symmetrical with the other three cards.
    position: 'absolute',
    top: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(139, 92, 246, 0.16)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: responsiveBorderRadius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(165, 180, 252, 0.4)',
    gap: 3,
  },
  youthPillIcon: {
    width: 14,
    height: 14,
  },
  youthPillButtonText: {
    fontSize: responsiveFontSize.xs,
    fontWeight: typography.weight.bold,
    color: '#C4B5FD',
    fontVariant: ['tabular-nums'],
  },
  prestigeBadge: {
    position: 'absolute',
    top: -responsiveSpacing.xs,
    right: -responsiveSpacing.xs,
    zIndex: 10,
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },
  // DeepLife+ crest — mirrors the prestige badge on the opposite (top-left)
  // corner of the avatar so the two never overlap.
  //
  // Pulled further out than the prestige badge's matching inset on purpose. The
  // crest is bigger than the coin it replaced, and it is a SQUARE mark sitting
  // against a round avatar: at the old -xs inset its lower-right corner pushed
  // into the character's hair and face. Hanging it off the avatar's edge lets it
  // read as a badge pinned to the portrait rather than something covering it.
  prestigeBadgeGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    gap: 4,
  },
  prestigeBadgeText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: scale(4),
    marginTop: scale(2),
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(2),
    // Color matches the Flame icon (Tailwind orange-400) — consistent with
    // the prestige badge above which also uses inline orange/amber. There is
    // no semantic "streak" token in lib/config/theme.ts; keep literal until
    // theme tokens grow a `streak` entry, then migrate.
    backgroundColor: withAlpha(financeColors.vehicle, 0.15),
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    borderColor: withAlpha(uiPalette.white, 0.4),
  },
  streakBadgeText: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
    color: financeColors.vehicle,
    letterSpacing: scale(0.2),
  },
  positiveText: {
    color: '#059669',
  },
});
