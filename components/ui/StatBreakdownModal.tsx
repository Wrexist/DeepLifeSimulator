import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , scale, fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { accent, withAlpha, typography } from '@/lib/config/theme';
/**
 * StatBreakdownModal - the shared chassis for the HUD stat breakdown modals
 * (Energy / Health / Happiness / Bank / Money / Gems).
 *
 * Those six modals shipped byte-identical stylesheets and the same JSX shape:
 * hero "total" card -> income section -> drain section -> "How X Works"
 * summary. This component owns that template ONCE; each modal keeps only its
 * data derivation and copy, and hands the result over as plain props.
 *
 * Purely presentational - no game-state access here. Built on BaseModal so the
 * chrome (overlay, header, close button, theming) stays consistent with every
 * other modal in the app.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TrendingDown, TrendingUp } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import BaseModal from '@/components/ui/BaseModal';
import NumberHero from '@/components/ui/NumberHero';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import Waterfall from '@/components/ui/Waterfall';
import TrendChart, { cleanTrendPoints, type TrendPoint } from '@/components/ui/TrendChart';
import type { WaterfallModel } from '@/lib/economy/vitalWaterfall';
import { useTheme } from '@/hooks/useTheme';

export interface StatBreakdownHero {
  label: string;
  /** Already-formatted headline value ("72 / 100", "$1.2M", "1,250"). */
  valueText: string;
  /** Overrides the default theme text colour. */
  valueColor?: string;
  /**
   * Draw the headline as a neutral `NumberHero` (full number, never
   * truncated) instead of plain text. `valueText` stays the accessible label.
   */
  number?: { value: number; format?: (n: number) => string };
  /** Font scale for the headline value. Default 28 (Gems uses 36). */
  valueFontSize?: number;
  /**
   * Lines under the headline. `emphasis` renders the larger/bolder style the
   * money modals use for the exact-currency line; plain lines render the small
   * "Projected Next Week" style.
   */
  subLines?: { text: string; emphasis?: boolean }[];
  /** The coloured "+3.0 Energy" / "-2.0 Health" net-change line. */
  netChange?: { text: string; positive: boolean };
}

export interface StatBreakdownEntry {
  label: string;
  /** Already-formatted value ("+30", "-7", "$1,234"). */
  valueText: string;
  /**
   * Colours the value green (true) / red (false). Leave undefined for the
   * default theme text colour (Bank's neutral balances).
   */
  positive?: boolean;
  icon: LucideIcon;
  /** Icon-container tint; also the icon colour unless `iconColor` overrides it. */
  color: string;
  /** Tint just the glyph (Bank's stock rows: green chip, red glyph on a loss). */
  iconColor?: string;
  /** One or more small description lines under the label. */
  description?: string | string[];
  /** Small green/red line under the value (Bank's gain/loss). */
  subValue?: { text: string; positive: boolean };
  /** Monospace footnote under the whole row (Bank's exact-currency line). */
  monoFootnote?: string;
}

export interface StatBreakdownSection {
  title: string;
  /**
   * 'income' -> TrendingUp header icon (green #10B981)
   * 'drain'  -> TrendingDown header icon (red #EF4444)
   * 'neutral' (default when `icon` is given) -> the supplied icon/colour.
   */
  kind?: 'income' | 'drain' | 'neutral';
  /** Header icon for 'neutral' sections (e.g. Bank's PiggyBank). */
  icon?: LucideIcon;
  iconColor?: string;
  entries: StatBreakdownEntry[];
}

interface StatBreakdownModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  hero: StatBreakdownHero;
  sections?: StatBreakdownSection[];
  /** The "How X Works" / "About X" card at the bottom. */
  summary?: { title: string; text: React.ReactNode };
  /**
   * IM4-01: one plain sentence under the hero naming the biggest driver of
   * the move ("Down 5 next week. Biggest drain: No place to live (-4).").
   */
  reason?: string;
  /** IM4-01: the waterfall drawn between the hero and the rows. */
  waterfall?: { title: string; model: WaterfallModel; format?: (n: number) => string };
  /**
   * Juror P2-8: the stat's recorded weekly values (v61 `history`), drawn small
   * and scrubbable under the waterfall. Nothing is drawn under two points.
   */
  history?: {
    title: string;
    points: readonly TrendPoint[];
    label: string;
    lifeStartWeek?: number;
    format?: (n: number) => string;
  };
  /**
   * Stable id for the summary's disclosure. With it, the "How X works" card is
   * collapsed by default (IM4-01: the explainer is behind a disclosure).
   */
  summaryId?: string;
  /** Anything a specific modal needs beyond the template; rendered between sections and summary. */
  children?: React.ReactNode;
}

export default function StatBreakdownModal({
  visible,
  onClose,
  title,
  hero,
  sections,
  summary,
  reason,
  waterfall,
  history,
  summaryId,
  children,
}: StatBreakdownModalProps) {
  const { theme, isDark } = useTheme();

  // The app's one neutral family (VIS2-32). These were slate grey (#334155)
  // in dark mode, a second neutral family beside every navy card in the app.
  const cardBg = theme.surfaceElevated;
  const itemBg = theme.surfaceInset;
  const itemBorder = theme.border;

  const renderSectionIcon = (section: StatBreakdownSection) => {
    if (section.kind === 'income') {
      return <TrendingUp size={scale(18)} color={accent.success} />;
    }
    if (section.kind === 'drain') {
      return <TrendingDown size={scale(18)} color={accent.danger} />;
    }
    if (section.icon) {
      const Icon = section.icon;
      return <Icon size={scale(18)} color={section.iconColor ?? theme.text} />;
    }
    return null;
  };

  return (
    <BaseModal visible={visible} onClose={onClose} title={title}>
      {/* Hero "total" card */}
      <View style={[styles.totalCard, { backgroundColor: cardBg }]}>
        <Text style={[styles.totalLabel, { color: theme.textSecondary }]}>{hero.label}</Text>
        {hero.number ? (
          <NumberHero
            value={hero.number.value}
            format={hero.number.format}
            size="large"
            accessibilityLabel={`${hero.label}: ${hero.valueText}`}
            style={styles.numberHero}
            testID="stat-breakdown-number"
          />
        ) : (
          <Text
            style={[
              styles.totalValue,
              hero.valueFontSize != null && { fontSize: fontScale(hero.valueFontSize) },
              { color: hero.valueColor ?? theme.text },
            ]}
          >
            {hero.valueText}
          </Text>
        )}
        {((hero.subLines && hero.subLines.length > 0) || hero.netChange) && (
          <View style={styles.totalBreakdown}>
            {(hero.subLines ?? []).map((line, index) => (
              <Text
                key={index}
                style={[
                  line.emphasis ? styles.exactValue : styles.totalBreakdownText,
                  { color: theme.textSecondary },
                ]}
              >
                {line.text}
              </Text>
            ))}
            {hero.netChange && (
              <Text
                style={[
                  styles.netChangeText,
                  hero.netChange.positive ? styles.netChangePositive : styles.netChangeNegative,
                ]}
              >
                {hero.netChange.text}
              </Text>
            )}
          </View>
        )}
        {reason ? (
          <Text style={[styles.reasonText, { color: theme.text }]} testID="stat-breakdown-reason">
            {reason}
          </Text>
        ) : null}
      </View>

      {waterfall && waterfall.model.bars.length > 1 ? (
        <View style={[styles.waterfallCard, { backgroundColor: cardBg }]}>
          <Text style={[styles.sectionTitle, styles.waterfallTitle, { color: theme.text }]}>{waterfall.title}</Text>
          <Waterfall model={waterfall.model} format={waterfall.format} testID="stat-breakdown-waterfall" />
        </View>
      ) : null}

      {history && cleanTrendPoints(history.points).length >= 2 ? (
        <View style={[styles.waterfallCard, { backgroundColor: cardBg }]} testID="stat-breakdown-history">
          <Text style={[styles.sectionTitle, styles.waterfallTitle, { color: theme.text }]}>{history.title}</Text>
          <TrendChart
            testID="stat-breakdown-history-chart"
            points={history.points}
            label={history.label}
            height={scale(56)}
            darkMode={isDark}
            formatValue={history.format}
            lifeStartWeek={history.lifeStartWeek}
            scrub
            emptyText={null}
          />
        </View>
      ) : null}

      {/* Sections */}
      {(sections ?? []).map((section, sectionIndex) => (
        <View key={sectionIndex} style={styles.section}>
          <View style={styles.sectionHeader}>
            {renderSectionIcon(section)}
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{section.title}</Text>
          </View>

          {section.entries.map((entry, index) => {
            const Icon = entry.icon;
            const descriptions =
              entry.description == null
                ? []
                : Array.isArray(entry.description)
                  ? entry.description
                  : [entry.description];
            const valueStyle =
              entry.positive == null
                ? { color: theme.text }
                : entry.positive
                  ? styles.positiveValue
                  : styles.negativeValue;

            return (
              <View
                key={index}
                style={[styles.itemCard, { backgroundColor: itemBg, borderColor: itemBorder }]}
              >
                <View style={styles.itemHeader}>
                  <View style={[styles.itemIconContainer, { backgroundColor: withAlpha(entry.color, 0.13) }]}>
                    <Icon size={scale(16)} color={entry.iconColor ?? entry.color} />
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemLabel, { color: theme.text }]}>{entry.label}</Text>
                    {descriptions.map((description, descriptionIndex) => (
                      <Text
                        key={descriptionIndex}
                        style={[styles.itemDescription, { color: theme.textSecondary }]}
                      >
                        {description}
                      </Text>
                    ))}
                  </View>
                  {entry.subValue ? (
                    <View style={styles.itemValueContainer}>
                      <Text style={[styles.itemValue, styles.itemValueStacked, valueStyle]}>
                        {entry.valueText}
                      </Text>
                      <Text
                        style={[
                          styles.subValueText,
                          entry.subValue.positive ? styles.positiveValue : styles.negativeValue,
                        ]}
                      >
                        {entry.subValue.text}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.itemValue, valueStyle]}>{entry.valueText}</Text>
                  )}
                </View>
                {entry.monoFootnote != null && (
                  <Text style={[styles.monoFootnote, { color: theme.textSecondary }]}>
                    {entry.monoFootnote}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      ))}

      {children}

      {/* Summary */}
      {summary && summaryId ? (
        <CollapsibleSection id={summaryId} title={summary.title} defaultCollapsed compact>
          <View style={[styles.summaryCard, { backgroundColor: cardBg }]}>
            <Text style={[styles.summaryText, { color: theme.textSecondary }]}>{summary.text}</Text>
          </View>
        </CollapsibleSection>
      ) : summary ? (
        <View style={[styles.summaryCard, { backgroundColor: cardBg }]}>
          <Text style={[styles.summaryTitle, { color: theme.text }]}>{summary.title}</Text>
          <Text style={[styles.summaryText, { color: theme.textSecondary }]}>{summary.text}</Text>
        </View>
      ) : null}
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  totalCard: {
    padding: layoutSpace.md,
    borderRadius: responsiveBorderRadius.md,
    marginBottom: layoutSpace.compact,
    ...getPlatformShadows(6, 0.25, 4, 14),
  },
  totalLabel: {
    fontSize: fontScale(13),
    fontWeight: '600',
    marginBottom: layoutSpace.xs,
  },
  totalValue: {
    fontSize: fontScale(28),
    fontWeight: typography.weight.bold,
    marginBottom: layoutSpace.sm,
  },
  numberHero: {
    marginBottom: layoutSpace.sm,
  },
  reasonText: {
    fontSize: fontScale(14),
    lineHeight: fontScale(20),
    marginTop: layoutSpace.sm,
  },
  waterfallCard: {
    padding: layoutSpace.compact,
    borderRadius: responsiveBorderRadius.md,
    marginBottom: layoutSpace.compact,
  },
  waterfallTitle: {
    marginBottom: layoutSpace.sm,
  },
  totalBreakdown: {
    gap: layoutSpace.xs,
  },
  totalBreakdownText: {
    fontSize: fontScale(12),
  },
  // The emphasized exact-currency line the money modals show under the headline
  exactValue: {
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  netChangeText: {
    fontSize: fontScale(14),
    fontWeight: '600',
    marginTop: layoutSpace.xs,
  },
  netChangePositive: {
    color: accent.success,
  },
  netChangeNegative: {
    color: accent.dangerText,
  },
  section: {
    marginBottom: layoutSpace.compact,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
    marginBottom: layoutSpace.sm,
  },
  sectionTitle: {
    fontSize: fontScale(15),
    fontWeight: typography.weight.bold,
  },
  itemCard: {
    padding: layoutSpace.compact,
    borderRadius: responsiveBorderRadius.md,
    marginBottom: layoutSpace.sm,
    borderWidth: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.sm,
  },
  itemIconContainer: {
    width: scale(36),
    height: scale(36),
    borderRadius: layoutRadius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
  },
  itemLabel: {
    fontSize: fontScale(14),
    fontWeight: '600',
    marginBottom: layoutSpace.xs,
  },
  itemDescription: {
    fontSize: fontScale(12),
    lineHeight: fontScale(16),
  },
  itemValueContainer: {
    alignItems: 'flex-end',
  },
  itemValue: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
  },
  // When a sub-value (gain/loss) stacks under the value, the value picks up
  // the small gap Bank used between the two lines.
  itemValueStacked: {
    marginBottom: layoutSpace.xs,
  },
  subValueText: {
    fontSize: fontScale(12),
    fontWeight: '600',
  },
  positiveValue: {
    color: accent.success,
  },
  negativeValue: {
    color: accent.dangerText,
  },
  monoFootnote: {
    fontSize: fontScale(12),
    marginTop: layoutSpace.xs,
    // VIS2-22: the app font with aligned digits, not Courier.
    fontVariant: ['tabular-nums'],
  },
  summaryCard: {
    padding: layoutSpace.compact,
    borderRadius: responsiveBorderRadius.md,
  },
  summaryTitle: {
    fontSize: fontScale(15),
    fontWeight: typography.weight.bold,
    marginBottom: layoutSpace.sm,
  },
  summaryText: {
    fontSize: fontScale(12),
    lineHeight: fontScale(16),
  },
});
