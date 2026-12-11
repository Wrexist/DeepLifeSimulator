/**
 * Styles for the Market screen (app/(tabs)/market.tsx).
 *
 * Kept outside app/ so expo-router does not treat it as a route. Static
 * module-level StyleSheet.
 *
 * Immersive Stage 6 (S2 L2): the item cards, the green prices, the orange
 * inflation chip and the blue rent subtitles are gone with the surfaces that
 * used them. The shelf tiles, food rows and housing cards carry depth through
 * `DepthCard` (components/market/*), so this file holds only the screen's
 * layout and its few lines of text. Money is white; gates are textSecondary.
 */
import { StyleSheet } from 'react-native';
import { accent, colors, uiPalette } from '@/lib/config/theme';
import { numberStyles, tier2, tier3 } from '@/lib/config/hierarchy';
import { responsiveSpacing } from '@/utils/scaling';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: uiPalette.navy,
  },
  containerDark: {
    backgroundColor: uiPalette.navy,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: responsiveSpacing.md,
  },
  scrollContentDark: {},
  content: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.md,
  },
  contentDark: {},
  /** The one line that names why a section leads (energy critical -> food). */
  leadNote: {
    ...tier3,
    fontWeight: '600',
    color: accent.warning,
    marginBottom: responsiveSpacing.sm,
  },
  sectionDescription: {
    ...tier3,
    color: colors.dark.textSecondary,
    marginBottom: responsiveSpacing.sm,
  },
  /** Inflation, once it is news: a neutral tier-3 line, not a warning chip. */
  inflationLine: {
    ...tier3,
    color: colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
    marginBottom: responsiveSpacing.md,
  },
  // ---- The possessions shelf: two columns of DepthCard tiles.
  shelf: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -responsiveSpacing.xs,
  },
  shelfCell: {
    width: '50%',
    paddingHorizontal: responsiveSpacing.xs,
    paddingBottom: responsiveSpacing.sm,
  },
  // ---- Food: one compact list inside one e1 group.
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.compact,
    minHeight: MIN_TARGET,
  },
  /** Hairline between rows: a structural divider (Hard Rule #7 exception), drawn as its own View. */
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.dark.border,
    marginHorizontal: responsiveSpacing.md,
  },
  foodText: {
    flex: 1,
    gap: responsiveSpacing.xs,
  },
  foodName: {
    ...tier2,
    color: colors.dark.text,
  },
  foodPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  price: {
    ...numberStyles.medium,
    color: colors.dark.text,
  },
  priceLocked: {
    color: colors.dark.textSecondary,
  },
});
