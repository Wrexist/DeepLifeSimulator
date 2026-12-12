/**
 * Styles for DeathPopup (immersive Stage 8, S2 M1).
 *
 * The death screen is a place at night, not a popup over the HUD: a full
 * screen canvas (`e0`), the life's home going dark at the top, then plain
 * left-aligned text. It is dark by design in both themes, like the stage
 * components it is built from, so the factory takes the theme flag only to
 * keep its call sites stable.
 *
 * Tokens only: the dark ladder (`colors.dark`), the type ladder
 * (`lib/config/hierarchy.ts`), `responsiveSpacing` / `scale`. One accent (the
 * brand, through `Button`); no gradients, no glows, no caps labels.
 */
import { StyleSheet } from 'react-native';
import { colors } from '@/lib/config/theme';
import { tier1Title, tier2, tier3, tier4, rhythm } from '@/lib/config/hierarchy';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';

const ink = colors.dark;

/**
 * Build the DeathPopup StyleSheet. The screen is the night scene in either
 * theme, so the flag does not change a colour.
 */
export function createStyles(_darkMode?: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: ink.background,
    },
    scrollView: { flex: 1 },
    scrollContent: {
      paddingBottom: responsiveSpacing.xl,
    },
    body: {
      paddingHorizontal: responsiveSpacing.md,
      alignItems: 'stretch',
    },
    // ---- Identity
    name: {
      ...tier1Title,
      fontSize: fontScale(26),
      lineHeight: fontScale(32),
      color: ink.text,
      textAlign: 'left',
      marginTop: rhythm.section,
    },
    lifeLine: {
      ...tier3,
      color: ink.textSecondary,
      textAlign: 'left',
      marginTop: rhythm.micro,
    },
    netWorth: {
      marginTop: rhythm.section,
    },
    // ---- Sections
    section: {
      marginTop: rhythm.major,
    },
    sectionTitle: {
      ...tier2,
      color: ink.text,
      textAlign: 'left',
      marginBottom: rhythm.tight,
    },
    // ---- Facts: label left, value right, hairline between rows.
    facts: {
      alignSelf: 'stretch',
    },
    factRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: scale(10),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: ink.border,
      gap: rhythm.group,
    },
    factRowLast: {
      borderBottomWidth: 0,
    },
    factLabel: {
      ...tier3,
      color: ink.textSecondary,
      flexShrink: 1,
    },
    factValue: {
      ...tier3,
      fontWeight: '600',
      color: ink.text,
      textAlign: 'right',
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    // ---- What happened
    causeLine: {
      fontSize: fontScale(15),
      lineHeight: fontScale(21),
      fontWeight: '600',
      color: ink.text,
      textAlign: 'left',
    },
    causeDetail: {
      fontSize: fontScale(15),
      lineHeight: fontScale(21),
      color: ink.textSecondary,
      textAlign: 'left',
      marginTop: rhythm.tight,
    },
    // ---- Ribbon
    ribbonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: rhythm.group,
      marginTop: rhythm.section,
    },
    ribbonBadge: {
      width: scale(36),
      height: scale(36),
      borderRadius: scale(18),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ink.surfaceElevated,
      borderWidth: 1,
      borderColor: ink.border,
    },
    ribbonText: { flex: 1 },
    ribbonName: {
      ...tier2,
      color: ink.text,
    },
    ribbonDetail: {
      ...tier4,
      color: ink.textSecondary,
      marginTop: scale(2),
    },
    // ---- Actions
    primary: {
      marginTop: rhythm.section,
    },
    hint: {
      ...tier3,
      color: ink.textSecondary,
      textAlign: 'left',
      marginTop: rhythm.tight,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: scale(52),
      paddingVertical: scale(10),
      gap: rhythm.group,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: ink.border,
    },
    optionRowLast: {
      borderBottomWidth: 0,
    },
    optionIcon: {
      width: scale(32),
      height: scale(32),
      borderRadius: scale(16),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ink.surfaceInset,
    },
    optionText: { flex: 1, minWidth: 0 },
    optionTitle: {
      ...tier2,
      color: ink.text,
    },
    optionSubtitle: {
      ...tier4,
      color: ink.textSecondary,
      marginTop: scale(2),
    },
    optionPrice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(4),
    },
    optionPriceText: {
      ...tier3,
      fontWeight: '600',
      color: ink.text,
      fontVariant: ['tabular-nums'],
    },
    /** An unaffordable price dims; the row stays pressable (the store bridge). */
    optionPriceShort: {
      opacity: 0.5,
    },
    plainRow: {
      flexDirection: 'row',
      gap: rhythm.group,
      marginTop: rhythm.section,
    },
    // ---- Supporting copy
    note: {
      ...tier4,
      color: ink.textSecondary,
      textAlign: 'left',
      marginTop: rhythm.tight,
    },
  });
}

export type DeathPopupStyles = ReturnType<typeof createStyles>;
