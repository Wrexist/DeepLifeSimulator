import { accent, typography } from '@/lib/config/theme';

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { DollarSign, Home, Car, Building2, TrendingUp, Wallet, Landmark, Bitcoin, Gem } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { buildNetWorthItemisation, NetWorthGroup } from '@/utils/netWorthItemisation';
import { formatMoney } from '@/utils/moneyFormatting';
import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import Sheet from '@/components/ui/Sheet';
import NumberHero from '@/components/ui/NumberHero';
import { useTheme } from '@/hooks/useTheme';

interface NetWorthBreakdownModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * How each group from `buildNetWorthItemisation` is presented. Presentation
 * only - the grouping, the ordering and the arithmetic all live in that pure
 * module, which is where the "rows must add up to the headline" invariant is
 * tested (`__tests__/economy/netWorthItemisation.test.ts`).
 *
 * No per-category hue (HOME-8): the nine colours said nothing the label does
 * not, so the icons are neutral and the numbers carry the sheet. The only
 * colour left is red on what is owed.
 */
const GROUP_PRESENTATION: Record<NetWorthGroup, { label: string; icon: LucideIcon }> = {
  cash: { label: 'Cash', icon: DollarSign },
  savings: { label: 'Bank savings', icon: Wallet },
  accounts: { label: 'Your accounts', icon: Landmark },
  crypto: { label: 'Crypto', icon: Bitcoin },
  stocks: { label: 'Stocks', icon: TrendingUp },
  luxury: { label: 'Luxury', icon: Gem },
  property: { label: 'Real estate', icon: Home },
  vehicle: { label: 'Vehicles', icon: Car },
  business: { label: 'Businesses', icon: Building2 },
};

export default function NetWorthBreakdownModal({ visible, onClose }: NetWorthBreakdownModalProps) {
  const { gameState } = useGame();
  const { theme } = useTheme();

  const { breakdown, rows, possessions } = useMemo(() => buildNetWorthItemisation(gameState), [gameState]);

  const assetDetails = useMemo(
    () =>
      rows.map((row) => ({
        ...GROUP_PRESENTATION[row.group],
        value: row.value,
        items: row.items,
      })),
    [rows],
  );

  const rule = { borderColor: theme.border };

  return (
    <Sheet visible={visible} onClose={onClose} title="Net worth">
      {/* The total is the hero: a white number, no coloured card (HOME-8). */}
      <NumberHero
        value={breakdown.netWorth}
        format={formatMoney}
        label="Total net worth"
        testID="net-worth-hero"
      />
      {/* Assets minus owed, shown only when something IS owed: with no debt
          the "Assets" total repeated the hero and sat right above an "Assets"
          heading, the same word and number three times in a row. */}
      {breakdown.totalLiabilities > 0 && (
        <View style={[styles.totals, rule]}>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: theme.textSecondary }]}>Assets</Text>
            <Text style={[styles.totalValue, { color: theme.text }]}>{formatMoney(breakdown.totalAssets)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: theme.textSecondary }]}>Owed</Text>
            <Text style={[styles.totalValue, { color: accent.dangerText }]} testID="net-worth-liabilities">
              -{formatMoney(breakdown.totalLiabilities)}
            </Text>
          </View>
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: theme.text }]}>Assets</Text>
      {assetDetails.map((asset, index) => {
        const Icon = asset.icon;
        const percentage = breakdown.totalAssets > 0
          ? ((asset.value / breakdown.totalAssets) * 100).toFixed(1)
          : '0.0';
        return (
          <View key={index} style={[styles.assetRow, index > 0 && styles.ruled, rule]}>
            <View style={styles.assetHeader}>
              <Icon size={scale(18)} color={theme.textSecondary} />
              <View style={styles.assetInfo}>
                <Text style={[styles.assetLabel, { color: theme.text }]}>{asset.label}</Text>
                <Text style={[styles.assetPercentage, { color: theme.textSecondary }]}>{percentage}% of assets</Text>
              </View>
              <Text style={[styles.assetValue, { color: theme.text }]}>{formatMoney(asset.value)}</Text>
            </View>
            {asset.items && asset.items.length > 0 && (
              <View style={styles.assetItems}>
                {asset.items.map((item, itemIndex) => (
                  <View key={itemIndex} style={styles.assetItem}>
                    <Text style={[styles.assetItemName, { color: theme.textSecondary }]}>{item.name}</Text>
                    <Text style={[styles.assetItemValue, { color: theme.text }]}>{formatMoney(item.value)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}

      {/* Belongings: owned, listed, never counted (VIS2-2). Net worth here is
          the same figure Home and Bank show, and that figure leaves them out. */}
      {possessions.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Belongings</Text>
          <Text style={[styles.assetPercentage, styles.belongingsNote, { color: theme.textSecondary }]}>
            Not counted in net worth
          </Text>
          {possessions.map((p, i) => (
            <View key={`${p.name}-${i}`} style={styles.assetItem}>
              <Text style={[styles.assetItemName, { color: theme.textSecondary }]}>{p.name}</Text>
              {p.sellValue !== undefined && (
                <Text style={[styles.assetItemValue, { color: theme.text }]}>
                  Sells for {formatMoney(p.sellValue)}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}

      <View style={[styles.section, styles.ruled, rule]}>
        <Text style={[styles.summaryTitle, { color: theme.text }]}>How net worth is worked out</Text>
        <Text style={[styles.summaryText, { color: theme.textSecondary }]}>
          • Cash: your current wallet balance{'\n'}
          • Bank savings: money in your savings{'\n'}
          • Your accounts: balances in accounts you opened{'\n'}
          • Crypto: coins held, at today's price{'\n'}
          • Stocks: shares held, at today's price{'\n'}
          • Luxury: resale value, condition included{'\n'}
          • Real estate: current market value of owned properties{'\n'}
          • Vehicles: depreciated value based on condition and mileage{'\n'}
          • Businesses: one year of income (52x weekly), your share only{'\n'}
          • Loans, card debt and unpaid bills are subtracted{'\n'}
          • Belongings like phones and bikes are not counted{'\n'}
          {'\n'}
          Net worth = assets - what you owe
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Colours come from useTheme() at render time. Rules are full-width
  // hairlines between rows (a structural divider, Hard Rule #7's exception).
  totals: {
    marginTop: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: scale(4),
    marginBottom: responsiveSpacing.lg,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: {
    fontSize: fontScale(15),
  },
  totalValue: {
    fontSize: fontScale(15),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  section: {
    marginTop: responsiveSpacing.lg,
  },
  sectionTitle: {
    fontSize: fontScale(17),
    fontWeight: typography.weight.bold,
    marginBottom: responsiveSpacing.sm,
  },
  assetRow: {
    paddingVertical: responsiveSpacing.sm,
  },
  ruled: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: responsiveSpacing.sm,
  },
  assetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
  },
  assetInfo: {
    flex: 1,
  },
  assetLabel: {
    fontSize: fontScale(16),
    fontWeight: '600',
  },
  assetPercentage: {
    fontSize: fontScale(13),
    marginTop: scale(2),
  },
  assetValue: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  belongingsNote: {
    marginTop: 0,
    marginBottom: responsiveSpacing.sm,
  },
  assetItems: {
    marginTop: responsiveSpacing.sm,
    marginLeft: scale(30),
    gap: scale(6),
  },
  assetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
  },
  assetItemName: {
    flex: 1,
    fontSize: fontScale(14),
  },
  assetItemValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  summaryTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    marginBottom: scale(8),
  },
  summaryText: {
    fontSize: fontScale(13),
    lineHeight: fontScale(20),
  },
});
