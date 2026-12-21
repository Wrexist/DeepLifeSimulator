/**
 * DashboardScreen - multi-company overview.
 *
 * The landing surface is the HQ (S3 A8): the business interior of the
 * player's main company (the highest weekly take-home), its windows and
 * screens LIT when the company out-earned its payroll last week and dark when
 * it lost money - the same rule the company page uses (`hqStage`). With
 * several companies the stage is a horizontal pager of HQs, main company
 * first, with labelled dots. The caption is ONE number: what the empire pays
 * into the weekly paycheck, with its net after payroll as the signed delta,
 * and one muted sentence naming any drag between what it earns and what it
 * banks. Then one neutral metric strip in white.
 *
 * The laptop SceneCard "At the studio" that used to sit above the take-home
 * card is gone: the HQ is the real stage. No company: the empty stage, with
 * founding as its one primary.
 *
 * The screen keeps its own ScrollView rather than AppScaffold: the stage is a
 * PAGER of AppStages, which the scaffold's single `stage` slot cannot hold,
 * and the app's AppHeader is owned by HustleApp.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  AlertTriangle, Award, Briefcase, Building2, DollarSign, Megaphone, Plus,
  Rocket, UserMinus, UserPlus,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import Button from '@/components/ui/Button';
import NumberHero from '@/components/ui/NumberHero';
import SectionTitle from '@/components/ui/SectionTitle';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import { useGame } from '@/contexts/GameContext';
import type { Company } from '@/contexts/game/types';
import { useTheme } from '@/hooks/useTheme';
import {
  calcCompanyWeeklyIncome,
  companyIncomePaidWeekly,
  companyWeeklyIncomeFor,
  managementLevels,
  passiveIncomeEfficiency,
} from '@/lib/economy/passiveIncome';
import { netWorth } from '@/lib/progress/achievements';
import { formatMoney } from '@/utils/moneyFormatting';
import { appStageHue } from '@/lib/config/appIdentity';
import { accent, withAlpha } from '@/lib/config/theme';
import { scale, fontScale, responsiveSpacing, responsiveBorderRadius, getAppScreenBottomPadding } from '@/utils/scaling';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import CompanyTile from '../components/CompanyTile';
import { HUSTLE_COLORS } from '../styles/hustleTheme';
import { companyHq, hqSource, hqStageParts, type CompanyHq } from '../utils/hqStage';
import { hustleHaptics } from '../utils/hustleHaptics';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { studioNightArt } from '@/components/stage/studioNightArt';

interface DashboardScreenProps {
  onOpenCompany: (companyId: string) => void;
  onCreateCompany: () => void;
}

type DashTab = 'portfolio' | 'milestones';

const HUE = appStageHue('company');

interface HqEntry extends CompanyHq {
  company: Company;
}

/**
 * Companies in pager order: the main company (highest weekly take-home)
 * first, then descending. Stable for ties (portfolio order). Pure.
 */
export function orderHqEntries(entries: readonly HqEntry[]): HqEntry[] {
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (b.e.weekly - a.e.weekly) || (a.i - b.i))
    .map(({ e }) => e);
}

function hqLabel(e: HqEntry): string {
  return `${e.company.name} headquarters, ${e.lit ? 'lights on' : 'lights off'}`;
}

/** One company's HQ on its stage. `number` only on a single-company stage. */
function HqStage({
  entry,
  number,
  width,
}: {
  entry: HqEntry;
  number?: React.ComponentProps<typeof AppStage>['number'];
  width?: number;
}) {
  return (
    <AppStage
      testID={`hustle-hq-${entry.company.id}`}
      hue={HUE}
      source={entry.artKey ? hqSource(entry.artKey) : undefined}
      masks={entry.artKey ? hqStageParts(entry.artKey, entry.lit) : undefined}
      accessibilityLabel={entry.artKey ? hqLabel(entry) : undefined}
      number={number}
      style={width ? { width } : undefined}
    />
  );
}

/** Several HQs: a horizontal pager with labelled dots under it. */
function HqPager({ entries }: { entries: HqEntry[] }) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const [rawIndex, setIndex] = useState(0);
  // A sold company shrinks the list: never point past its end.
  const index = Math.min(rawIndex, Math.max(0, entries.length - 1));
  const pager = React.useRef<ScrollView>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== width) setWidth(w);
  };
  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    setIndex(Math.max(0, Math.min(entries.length - 1, next)));
  };
  const goTo = (i: number) => {
    hustleHaptics.tap();
    setIndex(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };

  return (
    <View testID="hustle-hq-pager" onLayout={onLayout}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        // Not "adjustable": it has no increment/decrement actions. The labelled
        // tabs below are how a screen reader moves between HQs (review S3).
        accessibilityLabel="Your headquarters"
      >
        {entries.map((e) => (
          <HqStage key={e.company.id} entry={e} width={width || undefined} />
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityRole="tablist">
        {entries.map((e, i) => {
          const active = i === index;
          return (
            <Pressable
              key={e.company.id}
              onPress={() => goTo(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${e.company.name} headquarters`}
              hitSlop={6}
              style={({ pressed }) => [styles.dotItem, pressed && { opacity: PRESSED_OPACITY }]}
              testID={`hustle-hq-dot-${e.company.id}`}
            >
              <View style={[styles.dot, { backgroundColor: active ? theme.text : theme.textMuted, opacity: active ? 1 : 0.5 }]} />
              <Text
                numberOfLines={1}
                style={[styles.dotLabel, { color: active ? theme.text : theme.textMuted }]}
              >
                {e.company.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The line under the take-home number. It used to be the net after payroll
 * on every dashboard, so a company with no staff read "$8,000 / +$8,000 after
 * payroll", the same number twice (acceptance §4). It shows only when there
 * IS a payroll, and names it, so the second number says something the first
 * does not.
 */
export function takeHomeDelta(paid: number, payroll: number): { value: number; caption: string } | undefined {
  if (!(payroll > 0)) return undefined;
  return { value: paid - payroll, caption: `net of ${formatMoney(payroll)} payroll` };
}

export default function DashboardScreen({ onOpenCompany, onCreateCompany }: DashboardScreenProps) {
  const { gameState } = useGame();
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<DashTab>('portfolio');

  const companies = useMemo(() => gameState.companies ?? [], [gameState.companies]);
  const overlays = useMemo(() => gameState.hustleApp?.companies ?? {}, [gameState.hustleApp?.companies]);
  const lifetime = gameState.hustleApp?.lifetimeStats;

  // Each company's HQ: the tick's own per-company income against its payroll.
  const hqEntries = useMemo(
    () => orderHqEntries(companies.map((c) => ({ company: c, ...companyHq(gameState, c) }))),
    [companies, gameState],
  );

  const totals = useMemo(() => {
    let employees = 0;
    let brandSum = 0;
    let shareSum = 0;
    let campaigns = 0;
    let scandals = 0;
    for (const c of companies) {
      // c.employees is the canonical headcount and already INCLUDES named
      // hires (hireCandidate/fireNamedHire keep it in sync) - never add
      // overlay.hiringPipeline.namedHires.length on top of this.
      employees += c.employees ?? 0;
      const o = overlays[c.id];
      if (o) {
        brandSum += o.brand?.score ?? 50;
        shareSum += o.marketSharePercent ?? 5;
        campaigns += o.activeCampaigns?.filter((x) => x.active).length ?? 0;
        if (o.activeScandal) scandals += 1;
      } else {
        brandSum += 50;
        shareSum += 5;
      }
    }
    return {
      employees,
      campaigns,
      scandals,
      brand: companies.length > 0 ? Math.round(brandSum / companies.length) : 0,
      share: companies.length > 0 ? +(shareSum / companies.length).toFixed(1) : 0,
    };
  }, [companies, overlays]);

  /**
   * What the empire actually pays into the weekly paycheck.
   *
   * The headline used to be `sum(company.weeklyIncome)`, which is the stored
   * base before EVERY step of the payout chain: the family-brand and legacy
   * multipliers, the political business perk, government contracts, the Hustle
   * overlay multiplier, the portfolio-size management penalty, the $200K/wk
   * ceiling and the net-worth soft cap. A tycoon whose companies stored
   * $360K/wk read "$360,000 / wk" here and banked a fraction of it, with
   * nothing on screen accounting for the difference. Both drags are named
   * below the number now.
   */
  const empire = useMemo(() => {
    const company = calcCompanyWeeklyIncome(gameState);
    const softCap = passiveIncomeEfficiency(netWorth(gameState), managementLevels(gameState.companies));
    const paid = companyIncomePaidWeekly(gameState);
    return {
      gross: company.afterBonuses,
      paid,
      lost: Math.max(0, company.afterBonuses - paid),
      overCap: company.afterEfficiency > company.cap,
      cap: company.cap,
      managementDrag: company.efficiency < 1,
      softCap,
    };
  }, [gameState]);

  // Payroll is charged by the tick separately from the payout, so the net is
  // the take-home less every company's people. It is the signed delta: green
  // when the empire clears its wages, red when it does not.
  const payrollTotal = useMemo(() => hqEntries.reduce((sum, e) => sum + e.payroll, 0), [hqEntries]);
  const takeHome = {
    value: empire.paid,
    label: 'Take-home per week',
    delta: takeHomeDelta(empire.paid, payrollTotal),
    testID: 'hustle-take-home',
  };
  const brandPeak = Math.max(lifetime?.peakBrandScore ?? 0, totals.brand);

  const handleTilePress = useCallback((id: string) => {
    hustleHaptics.tap();
    onOpenCompany(id);
  }, [onOpenCompany]);

  const handleCreatePress = useCallback(() => {
    hustleHaptics.commit();
    onCreateCompany();
  }, [onCreateCompany]);

  if (companies.length === 0) {
    return (
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        <EmptyStage
          testID="hustle-empty-stage"
          hue={HUE}
          object={studioNightArt.briefcase.base}
          line="Your first company will open here."
          action={{ label: 'Found a company', onPress: handleCreatePress }}
        />
      </ScrollView>
    );
  }

  const dragLine = empire.lost > 0
    ? `$${empire.gross.toLocaleString('en-US')} earned · $${empire.lost.toLocaleString('en-US')} to ${[
        empire.managementDrag ? 'management overhead' : null,
        empire.overCap ? `the ${formatMoney(empire.cap)}/wk ceiling` : null,
        empire.softCap < 1 ? `net-worth overhead (${Math.round(empire.softCap * 100)}%)` : null,
      ].filter(Boolean).join(' + ')}`
    : `${companies.length} ${companies.length === 1 ? 'company' : 'companies'}${
        totals.campaigns > 0 ? ` · ${totals.campaigns} campaign${totals.campaigns === 1 ? '' : 's'}` : ''
      }${totals.scandals > 0 ? ` · ${totals.scandals} scandal${totals.scandals === 1 ? '' : 's'}` : ''}`;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]} showsVerticalScrollIndicator={false}>
        {/* The HQ - lit iff profitable. The number sits above the art, never on it. */}
        {hqEntries.length === 1 ? (
          <HqStage entry={hqEntries[0]} number={takeHome} />
        ) : (
          <>
            <NumberHero size="large" {...takeHome} style={styles.pagerNumber} />
            <HqPager entries={hqEntries} />
          </>
        )}
        <Text style={[styles.dragLine, { color: theme.textMuted }]} testID="hustle-drag-line">{dragLine}</Text>

        {/* The three numbers you steer on, all white: no identity or semantic
            colour on a neutral metric. */}
        <StatStrip
          items={[
            { label: 'Employees', value: totals.employees },
            // VIS2-25: a "peak" lower than the live value (lifetime stats
            // start at 0 while a new brand starts at 50) is never shown.
            { label: 'Market share', value: `${totals.share}%` },
            { label: 'Brand', value: totals.brand, sub: brandPeak > totals.brand ? `peak ${brandPeak}` : undefined },
          ]}
          style={styles.strip}
        />

        <SegmentedControl<DashTab>
          segments={[
            { key: 'portfolio', label: 'Portfolio' },
            { key: 'milestones', label: 'Milestones' },
          ]}
          value={tab}
          onChange={(t) => { hustleHaptics.tap(); setTab(t); }}
          style={styles.segment}
        />

        {tab === 'portfolio' ? (
          <>
            <SectionTitle
              title="Your companies"
              right={
                // "Found a company" with its icon was wider than the title
                // row's right half and ran to the screen edge (acceptance §4).
                // The short label fits; the spoken label keeps the full action.
                <Button
                  label="New company"
                  accessibilityLabel="Found a company"
                  emphasis="secondary"
                  icon={<Plus size={fontScale(14)} color={accent.brandText} />}
                  onPress={handleCreatePress}
                  testID="hustle-found-company"
                />
              }
            />
            {companies.map((c) => (
              <CompanyTile key={c.id} company={c} overlay={overlays[c.id]} onPress={() => handleTilePress(c.id)} weekly={companyWeeklyIncomeFor(gameState, c, 1)} />
            ))}
          </>
        ) : (
          <MilestonesView theme={theme} isDark={isDark} lifetime={lifetime} currentBrand={totals.brand} currentShare={totals.share} />
        )}
      </ScrollView>
    </View>
  );
}

/** Lifetime records - surfaces hustleApp.lifetimeStats (unused by the old UI). */
function MilestonesView({
  theme,
  isDark,
  lifetime,
  currentBrand,
  currentShare,
}: {
  theme: any;
  isDark: boolean;
  lifetime: any;
  currentBrand: number;
  currentShare: number;
}) {
  // A semantic colour only where the count means good or bad; the rest are
  // neutral (the identity tint is never a category colour, S3 §1.1).
  const stats: { icon: any; label: string; value: number; color: string }[] = [
    { icon: Building2, label: 'Founded', value: lifetime?.totalCompaniesFounded ?? 0, color: theme.textSecondary },
    { icon: DollarSign, label: 'Sold', value: lifetime?.totalCompaniesSold ?? 0, color: HUSTLE_COLORS.success },
    { icon: Rocket, label: 'IPOs', value: lifetime?.totalIPOsLaunched ?? 0, color: theme.textSecondary },
    { icon: Briefcase, label: 'Acquisitions', value: lifetime?.totalAcquisitionsCompleted ?? 0, color: theme.textSecondary },
    { icon: AlertTriangle, label: 'Scandals survived', value: lifetime?.totalScandalsSurvived ?? 0, color: HUSTLE_COLORS.warning },
    { icon: Megaphone, label: 'Campaigns run', value: lifetime?.totalCampaignsRun ?? 0, color: theme.textSecondary },
    { icon: UserPlus, label: 'Key hires', value: lifetime?.totalNamedHires ?? 0, color: theme.textSecondary },
    { icon: UserMinus, label: 'Fires', value: lifetime?.totalFires ?? 0, color: HUSTLE_COLORS.danger },
  ];
  // A record can never sit below today's value, and a record that is still 0
  // (no IPO yet, so no share price) is not a record: it is left out (VIS2-25).
  const peakBrand = Math.max(lifetime?.peakBrandScore ?? 0, currentBrand);
  const peakShare = Math.max(lifetime?.peakMarketShare ?? 0, currentShare);
  const peakPrice = lifetime?.peakSharePrice ?? 0;
  const records: { label: string; value: string }[] = [
    ...(peakBrand > 0 ? [{ label: 'Peak brand', value: String(peakBrand) }] : []),
    ...(peakShare > 0 ? [{ label: 'Peak market share', value: `${peakShare.toFixed(1)}%` }] : []),
    ...(peakPrice > 0 ? [{ label: 'Peak share price', value: `$${peakPrice.toFixed(2)}` }] : []),
  ];
  return (
    <>
      <SectionTitle title="Lifetime totals" />
      <View style={styles.milestoneGrid}>
        {stats.map((s) => {
          const Icon = s.icon;
          // A zero total gets a neutral bubble: a red "0 Fires" or a green
          // "0 Sold" says good or bad about nothing (VIS2-25).
          const tone = s.value > 0 ? s.color : theme.textMuted;
          return (
            <View
              key={s.label}
              style={[getGlassCard(isDark, 6), styles.milestoneCard, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}
            >
              <View style={styles.milestoneIconRow}>
                <View style={[styles.milestoneBubble, { backgroundColor: withAlpha(tone, 0.15), borderColor: withAlpha(tone, 0.3) }]}>
                  <Icon size={fontScale(14)} color={tone} strokeWidth={2.4} />
                </View>
                <Text style={[styles.milestoneLabel, { color: theme.textSecondary }]} numberOfLines={2}>{s.label}</Text>
              </View>
              <Text style={[styles.milestoneValue, { color: theme.text }]}>{s.value.toLocaleString('en-US')}</Text>
            </View>
          );
        })}
      </View>

      {records.length > 0 ? (<>
      <SectionTitle title="Records" />
      <View style={[getGlassCard(isDark, 6), styles.recordsCard, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
        {records.map((r, i) => (
          <View key={r.label} style={[styles.recordRow, i > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={[styles.recordMedal, { backgroundColor: withAlpha(HUSTLE_COLORS.warning, 0.15), borderColor: withAlpha(HUSTLE_COLORS.warning, 0.3) }]}>
              <Award size={fontScale(14)} color={HUSTLE_COLORS.warning} strokeWidth={2.4} />
            </View>
            <Text style={[styles.recordLabel, { color: theme.text }]}>{r.label}</Text>
            <Text style={[styles.recordValue, { color: theme.text }]}>{r.value}</Text>
          </View>
        ))}
      </View>
      </>) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.md,
    paddingBottom: scale(120),
  },
  pagerNumber: {
    alignSelf: 'center',
    marginBottom: responsiveSpacing.xs,
  },
  dots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: responsiveSpacing.md,
    marginTop: responsiveSpacing.xs,
  },
  dotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: scale(140),
  },
  dot: {
    width: scale(7),
    height: scale(7),
    borderRadius: scale(4),
  },
  dotLabel: {
    fontSize: fontScale(12),
    fontWeight: '500',
    flexShrink: 1,
  },
  dragLine: {
    fontSize: fontScale(12),
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  strip: {
    marginBottom: responsiveSpacing.sm,
  },
  segment: {
    marginBottom: responsiveSpacing.sm,
  },
  milestoneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  milestoneCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: scale(72),
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    gap: 6,
  },
  milestoneIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  milestoneBubble: {
    width: scale(26),
    height: scale(26),
    borderRadius: scale(7),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneLabel: {
    flex: 1,
    fontSize: fontScale(11),
    fontWeight: '500',
  },
  milestoneValue: {
    fontSize: fontScale(22),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  recordsCard: {
    borderRadius: responsiveBorderRadius.xl,
    paddingHorizontal: responsiveSpacing.md,
    marginBottom: responsiveSpacing.sm,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
  },
  recordMedal: {
    width: scale(30),
    height: scale(30),
    borderRadius: scale(8),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordLabel: {
    flex: 1,
    fontSize: fontScale(13),
    fontWeight: '500',
  },
  recordValue: {
    fontSize: fontScale(15),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
