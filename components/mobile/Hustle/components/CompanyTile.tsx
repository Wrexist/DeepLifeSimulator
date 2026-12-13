import { textStyles } from '@/lib/config/hierarchy';
/**
 * CompanyTile - dashboard card for a single company.
 *
 * The company's HQ interior as a thumbnail (thumb size, no glow: glow belongs
 * to the dashboard stage only, S3 §1.6), its name, the weekly revenue as a
 * white number with a lift chip over base income, and one neutral metric row
 * (brand, share, payroll). The old tile coloured three neutral metrics three
 * ways (an amber revenue bar, a blue brand bar, a purple campaign chip) and
 * stood the company behind a factory glyph; there is no revenue history to
 * draw a sparkline from, so revenue is just the number. Tap → detail.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Building2, ChevronRight, DollarSign, Megaphone } from 'lucide-react-native';
import Chip from '@/components/ui/Chip';
import { useTheme } from '@/hooks/useTheme';
import { accent, withAlpha } from '@/lib/config/theme';
import { scale, fontScale, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import { HUSTLE_COLORS } from '../styles/hustleTheme';
import { hqArtFor, hqSource } from '../utils/hqStage';
import type { Company, HustleCompanyOverlay } from '@/contexts/game/types';
import { companyIncomeFactors } from '@/lib/business/hustleLogic';
import { countOf } from '@/utils/grammar';

interface CompanyTileProps {
  company: Company;
  overlay: HustleCompanyOverlay | undefined;
  onPress: () => void;
  /**
   * This company's contribution to the paycheck, from the tick's own
   * `companyWeeklyIncomeFor`. Passed in because the full chain needs the whole
   * GameState (family brand, political perks, government contracts) and this
   * tile is presentational. Falls back to the overlay-only figure when absent.
   */
  weekly?: number;
}

export default function CompanyTile({ company, overlay, onPress, weekly: weeklyProp }: CompanyTileProps) {
  const { theme, isDark } = useTheme();
  const hqArt = hqArtFor(company.type);
  const brand = overlay?.brand?.score ?? 50;
  const scandal = overlay?.activeScandal;
  const isPublic = overlay?.ipo?.status === 'public';

  // EFFECTIVE weekly income - what the player is actually paid - not the raw
  // stored `weeklyIncome`.
  //
  // Three separate player reports (brand/share do nothing, key hires do
  // nothing, acquisitions change nothing) were all this one line. Those four
  // features feed `companyIncomeFactors`, which `calcWeeklyPassiveIncome`
  // applies at PAYOUT; none of them writes `company.weeklyIncome`. So the card
  // showed a number that could not move no matter what the player did - two
  // restaurants at 10.8% and 32.9% share rendered identically.
  // `companyIncomeFactors` is only ONE step of that chain, though - the family
  // brand and legacy multipliers, the political business perk and government
  // contracts also land at payout. `weeklyProp` carries the tick's own answer
  // (`companyWeeklyIncomeFor`); the local expression is the fallback for callers
  // that have no GameState to hand.
  const stored = company.weeklyIncome ?? 0;
  const base = company.baseWeeklyIncome ?? 0;
  const factors = companyIncomeFactors(overlay);
  const weekly = typeof weeklyProp === 'number' && Number.isFinite(weeklyProp) && weeklyProp >= 0
    ? weeklyProp
    : Math.round(stored * factors.multiplier);
  const lift = Math.max(0, weekly - base);
  const share = overlay?.marketSharePercent ?? 5;
  const campaigns = overlay?.activeCampaigns?.filter((c) => c.active).length ?? 0;
  // Weekly payroll for the named-hire roster. Replaces the old "Cash" metric,
  // which read `company.money` - a field `createCompany` never sets and nothing
  // ever writes, so every company displayed CASH $0 for its entire life.
  const payroll = (overlay?.hiringPipeline?.namedHires ?? []).reduce(
    (sum, h) => sum + (typeof h.salary === 'number' && isFinite(h.salary) && h.salary > 0 ? h.salary : 0),
    0,
  );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${company.name}`}
      accessibilityHint={`$${weekly.toLocaleString('en-US')} per week, brand ${brand}, ${countOf(company.employees, 'employee')}`}
      style={({ pressed }) => [
        getGlassCard(isDark, 6),
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.headerRow}>
        {hqArt ? (
          <Image
            source={hqSource(hqArt)}
            style={[styles.thumb, { backgroundColor: theme.surfaceElevated }]}
            resizeMode="cover"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            testID={`company-tile-thumb-${company.id}`}
          />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: theme.surfaceElevated }]}>
            <Building2 size={fontScale(20)} color={theme.textMuted} strokeWidth={2.2} />
          </View>
        )}
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: theme.text }]}>
            {company.name}
          </Text>
          <Text style={[styles.industry, { color: theme.textSecondary }]}>
            {company.type.charAt(0).toUpperCase() + company.type.slice(1)} · {countOf(company.employees, 'employee')}
          </Text>
        </View>
        {isPublic ? <Chip label="Public" /> : null}
        <ChevronRight size={fontScale(18)} color={theme.textMuted} />
      </View>

      {/* Weekly revenue - a white number; no history exists for a sparkline */}
      <View style={styles.revBlock}>
        <View style={styles.revTopRow}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Weekly revenue</Text>
          {lift > 0 ? <Chip label={`+$${lift.toLocaleString('en-US')} vs base`} tone="success" /> : null}
        </View>
        <View style={styles.revValueRow}>
          <Text style={[styles.revValue, { color: theme.text }]}>${weekly.toLocaleString('en-US')}</Text>
          <Text style={[styles.revSuffix, { color: theme.textMuted }]}>/wk</Text>
        </View>
      </View>

      {/* Stat strip */}
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Brand</Text>
          <Text style={[styles.metricValue, { color: theme.text }]}>{brand}</Text>
        </View>
        <View style={styles.metric}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Share</Text>
          <Text style={[styles.metricValue, { color: theme.text }]}>{share.toFixed(1)}%</Text>
        </View>
        <View style={styles.metric}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Payroll</Text>
          <Text style={[styles.metricValue, { color: theme.text }]}>
            {payroll > 0 ? `-$${payroll >= 1000 ? `${Math.round(payroll / 1000)}K` : Math.round(payroll)}` : '-'}
          </Text>
        </View>
      </View>

      {/* Chips - marketing tier + running campaigns (surfaced from overlay) */}
      <View style={styles.chipRow}>
        <Chip
          label={`Mktg Lv ${company.marketingLevel ?? 0}`}
          icon={<DollarSign size={fontScale(10)} color={theme.textSecondary} />}
        />
        {campaigns > 0 ? (
          <Chip
            label={`${campaigns} campaign${campaigns === 1 ? '' : 's'}`}
            icon={<Megaphone size={fontScale(10)} color={theme.textSecondary} />}
          />
        ) : null}
        {(company.upgrades?.length ?? 0) > 0 ? (
          <Chip label={`${company.upgrades.length} upgrade${company.upgrades.length === 1 ? '' : 's'}`} />
        ) : null}
      </View>

      {scandal ? (
        <View style={[styles.scandalChip, { backgroundColor: withAlpha(HUSTLE_COLORS.danger, 0.13), borderColor: HUSTLE_COLORS.danger }]}>
          <AlertTriangle size={fontScale(11)} color={HUSTLE_COLORS.danger} strokeWidth={2.4} />
          <Text style={[styles.scandalText, { color: accent.dangerText }]}>
            {scandal.headline}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: responsiveBorderRadius.xl,
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.sm,
  },
  thumb: {
    width: scale(56),
    height: scale(42),
    borderRadius: scale(8),
    overflow: 'hidden',
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  name: {
    ...textStyles.h3,
  },
  industry: {
    ...textStyles.caption,
    marginTop: 2,
  },
  revBlock: {
    marginBottom: responsiveSpacing.sm,
  },
  revTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  revValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 1,
    marginBottom: 5,
  },
  revValue: {
    ...textStyles.h2,
    fontVariant: ['tabular-nums'],
  },
  revSuffix: {
    ...textStyles.caption,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.md,
  },
  metric: {
    flex: 1,
  },
  metricLabel: {
    ...textStyles.caption,
    marginBottom: 2,
  },
  metricValue: {
    ...textStyles.bodyStrong,
    fontVariant: ['tabular-nums'],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: responsiveSpacing.sm,
  },
  scandalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: responsiveSpacing.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: responsiveBorderRadius.md,
    borderWidth: 1,
  },
  scandalText: {
    ...textStyles.caption,
    flexShrink: 1,
  },
});
