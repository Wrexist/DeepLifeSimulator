/**
 * CreateCompanyScreen - pick an industry to found a company.
 *
 * Framed as an opportunity board: each industry is a market card with a
 * growth / volatility / moat profile strip, an affordability read against the
 * player's cash, and a clear selected state. Presentational only - delegates to
 * the existing `createCompany` action so all canonical logic (inflation,
 * prestige unlock, education requirement, $$ cost) stays intact.
 *
 * Each industry card shows the HQ interior that company will stand in (thumb
 * size, no glow). Founding is a purchase (S3 §1.3): when the founding cost is
 * at least `MONEY_OUT_LARGE_SHARE` of cash (`purchaseGetsMoment`), `onCreated`
 * carries a `FoundingMoment` (the real cash before/after) and HustleApp opens
 * the `AcquireSheet` over the new company's page: the HQ rises, its windows
 * light, "Open for business". A smaller founding fires the `moneyOut` cue.
 * Either way the screen hands over to the company at once, after the same
 * create action with the same gating.
 */
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import Chip from '@/components/ui/Chip';
import Button from '@/components/ui/Button';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';

import { scale, fontScale, responsiveSpacing, responsiveBorderRadius, getAppScreenBottomPadding } from '@/utils/scaling';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import { cue } from '@/utils/cue';
import { purchaseGetsMoment, PRESSED_OPACITY } from '@/lib/config/motion';
import { accent, colors } from '@/lib/config/theme';
import { createCompany } from '@/contexts/game/actions/CompanyActions';
import { COMPANY_FOUNDING_COST } from '@/contexts/game/companyUpgradeCatalog';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  countCompaniesOfType,
  subsidiaryCost,
  canFoundAnother,
  MAX_PER_COMPANY_TYPE,
} from '@/lib/business/subsidiaries';
import {
  isPrestigeFeatureUnlocked,
  prestigeUnlockRequirement,
} from '@/lib/progress/featureUnlocks';
import { hasEarlyCompanyAccess } from '@/lib/prestige/applyUnlocks';
import { HQ_ART, hqSource } from '../utils/hqStage';
import { hustleHaptics } from '../utils/hustleHaptics';
import type { HustleIndustry } from '@/contexts/game/types';

// Presentational profile labels - mirror each industry's existing description
// (no new mechanics; createCompany remains the single source of economy truth).
const PROFILE: Record<HustleIndustry, { growth: string; volatility: string; moat: string }> = {
  factory: { growth: 'Slow', volatility: 'Low', moat: 'Med' },
  ai: { growth: 'Fast', volatility: 'High', moat: 'Low' },
  restaurant: { growth: 'Medium', volatility: 'Medium', moat: 'Low' },
  realestate: { growth: 'Medium', volatility: 'Low', moat: 'High' },
  bank: { growth: 'Slow', volatility: 'Low', moat: 'High' },
};

const INDUSTRIES: {
  id: HustleIndustry;
  name: string;
  description: string;
  cost: number;
}[] = [
  { id: 'factory', name: 'Manufacturing', description: 'Industrial production, hard assets, slow & steady growth.', cost: COMPANY_FOUNDING_COST.factory },
  { id: 'ai', name: 'AI / Tech', description: 'High R&D leverage, fast scale, prone to media swings.', cost: COMPANY_FOUNDING_COST.ai },
  { id: 'restaurant', name: 'Restaurant', description: 'Brand-driven, local footprint, sensitive to reviews.', cost: COMPANY_FOUNDING_COST.restaurant },
  { id: 'realestate', name: 'Real Estate', description: 'Capital-heavy, durable income, regulator exposure.', cost: COMPANY_FOUNDING_COST.realestate },
  { id: 'bank', name: 'Bank', description: 'Massive moat, complex compliance, premium endgame play.', cost: COMPANY_FOUNDING_COST.bank },
];

/**
 * Whether a founding gets the purchase moment: the one shared rule, on the
 * founding cost the card quotes (what createCompany charges) against cash
 * before. Pure, exported for the tests.
 */
export function foundingGetsSheet(cost: number, cashBefore: number): boolean {
  return purchaseGetsMoment(cost, cashBefore);
}

/** What the purchase moment shows: the new HQ and the real cash before/after. */
export interface FoundingMoment {
  industry: HustleIndustry;
  /** The industry's display name ("Restaurant"). */
  name: string;
  before: number;
  after: number;
}

interface CreateCompanyScreenProps {
  onBack: () => void;
  /** `moment` is set only for a founding big enough for the AcquireSheet. */
  onCreated: (companyId: string, moment?: FoundingMoment) => void;
}

export default function CreateCompanyScreen({ onBack, onCreated }: CreateCompanyScreenProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<HustleIndustry | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Tab bar (in app/(tabs)/_layout.tsx) is absolute-positioned and floats over
  // this screen; getAppScreenBottomPadding reserves its height + inset + breathing room
  // on BOTH platforms (the old Android-only offset left the CTA covered on iOS).
  const tabBarOffset = getAppScreenBottomPadding(insets.bottom);

  const playerMoney = gameState.stats?.money ?? 0;

  // Mirror createCompany's canonical gating so the UI never advertises a card
  // that the action will reject on confirm:
  //  1) founding charges getInflatedPrice(baseCost, priceIndex) - NOT the raw
  //     catalog cost - so affordability + the "$X startup" figure must inflate.
  //  2) founding requires the completed Entrepreneurship course OR the Early
  //     Company Access prestige bonus; without either, every industry is locked.
  const priceIndex =
    typeof gameState.economy?.priceIndex === 'number' && isFinite(gameState.economy.priceIndex) && gameState.economy.priceIndex > 0
      ? gameState.economy.priceIndex
      : 1;
  const hasEntrepreneurship = !!(gameState.educations || []).find((e) => e.id === 'entrepreneurship')?.completed;
  const hasEarlyAccess = hasEarlyCompanyAccess(gameState.prestige?.unlockedBonuses || []);
  const meetsCompanyGate = hasEntrepreneurship || hasEarlyAccess;
  const lockReason = 'Requires Entrepreneurship course';
  // Conglomerate: the price of the NEXT company of a type escalates with how
  // many you already run, so the card must quote the escalated figure. Quoting
  // the flat catalogue price would advertise a number createCompany does not
  // charge - the advertised-vs-actual class the audits keep finding.
  const nextCostFor = useCallback(
    (industryId: string, baseCost: number) =>
      getInflatedPrice(
        subsidiaryCost(baseCost, countCompaniesOfType(gameState.companies, industryId)),
        priceIndex,
      ),
    [gameState.companies, priceIndex],
  );
  const affordableCount = INDUSTRIES.filter(
    (i) => canFoundAnother(gameState.companies, i.id) && playerMoney >= nextCostFor(i.id, i.cost),
  ).length;

  const submitting = useRef(false);
  const [pendingCompanyId, setPendingCompanyId] = useState<string | null>(null);
  // What the founding was quoted at, captured at the tap: the cash before and
  // the industry's escalated, inflated cost (what createCompany charges).
  const quoteRef = useRef<{ industry: HustleIndustry; cost: number; before: number } | null>(null);
  useEffect(() => {
    if (!pendingCompanyId) return;
    const committed = gameState.companies?.some(c => c.id === pendingCompanyId);
    submitting.current = false;
    setPendingCompanyId(null);
    const quote = quoteRef.current;
    quoteRef.current = null;
    if (committed) {
      void saveGame?.();
      if (quote && foundingGetsSheet(quote.cost, quote.before)) {
        // A big founding is a moment: HustleApp opens the AcquireSheet, whose
        // `purchase` cue is the haptic (no second one here).
        onCreated(pendingCompanyId, {
          industry: quote.industry,
          name: INDUSTRIES.find((i) => i.id === quote.industry)?.name ?? 'Company',
          before: quote.before,
          after: gameState.stats?.money ?? 0,
        });
        return;
      }
      if (quote) {
        cue('moneyOut', { amount: quote.cost, cash: quote.before, initiated: 'player', key: `found:company:${pendingCompanyId}` });
      } else {
        hustleHaptics.success();
      }
      onCreated(pendingCompanyId);
    } else {
      hustleHaptics.error();
      setError('Company was not founded. Check available cash and requirements, then try again.');
    }
  }, [pendingCompanyId, gameState.companies, gameState.stats?.money, saveGame, onCreated]);

  const handleConfirm = useCallback(() => {
    if (!selected || submitting.current) return;
    submitting.current = true;
    const base = INDUSTRIES.find((i) => i.id === selected)?.cost ?? 0;
    quoteRef.current = { industry: selected, cost: nextCostFor(selected, base), before: playerMoney };
    const result = createCompany(gameState, setGameState, selected, { updateMoney });
    if (result.success && result.companyId) setPendingCompanyId(result.companyId);
    else {
      quoteRef.current = null;
      submitting.current = false;
      hustleHaptics.error();
      setError(result.message ?? 'Could not found company');
    }
  }, [selected, gameState, setGameState, nextCostFor, playerMoney]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader
        title="Found a company"
        onBack={onBack}
        backLabel="Back to portfolio"

        right={<CashChip value={formatMoney(playerMoney)} />}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* The balance itself is in the header chip; this is the read on it. */}
        <Text style={[styles.intro, { color: theme.textSecondary }]}>
          {affordableCount} of {INDUSTRIES.length} within budget. Founding cost is paid up front;
          the company pays weekly revenue once operational.
        </Text>

        {INDUSTRIES.map((ind) => {
          const isSelected = selected === ind.id;
          // Gate + display on the INFLATED price (what createCompany actually charges).
          const inflatedCost = nextCostFor(ind.id, ind.cost);
          const ownedOfType = countCompaniesOfType(gameState.companies, ind.id);
          const atCap = !canFoundAnother(gameState.companies, ind.id);
          // A subsidiary needs a prestige. Surfaced here so the card never
          // offers a tap that dead-ends in the action's rejection.
          const needsPrestige =
            ownedOfType > 0 && !isPrestigeFeatureUnlocked(gameState, 'feature:conglomerate');
          const canAfford = playerMoney >= inflatedCost;
          const locked = !meetsCompanyGate;
          const selectable = canAfford && !locked && !atCap && !needsPrestige;
          const shortfall = Math.max(0, inflatedCost - playerMoney);
          const profile = PROFILE[ind.id];
          return (
            <Pressable
              key={ind.id}
              onPress={() => {
                if (!selectable) {
                  hustleHaptics.error();
                  setError(
                    atCap
                      ? `You already run ${MAX_PER_COMPANY_TYPE} ${ind.name} companies. That is the limit.`
                      : needsPrestige
                        ? prestigeUnlockRequirement(gameState, 'feature:conglomerate')
                      : locked
                        ? lockReason
                        : `You need $${shortfall.toLocaleString('en-US')} more to found ${ind.name}.`,
                  );
                  return;
                }
                hustleHaptics.tap();
                setSelected(ind.id);
                setError(null);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled: !selectable }}
              accessibilityLabel={`${ind.name}: ${formatMoney(inflatedCost)}${ownedOfType > 0 ? `, you already run ${ownedOfType}` : ''}${atCap ? ', at the limit' : ''}${locked ? `, locked - ${lockReason}` : ''}`}
              style={({ pressed }) => [
                getGlassCard(isDark, 6),
                styles.industryCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: isSelected ? accent.brand : theme.border,
                  borderWidth: isSelected ? 2 : 1,
                  opacity: selectable ? 1 : 0.6,
                },
                pressed && { opacity: PRESSED_OPACITY },
              ]}
            >
              <View style={styles.industryHeader}>
                <Image
                  source={hqSource(HQ_ART[ind.id])}
                  style={[styles.industryThumb, { backgroundColor: theme.surfaceElevated }]}
                  resizeMode="cover"
                  resizeMethod="resize"
                  fadeDuration={0}
                  accessible={false}
                  testID={`create-company-thumb-${ind.id}`}
                />
                <View style={styles.industryText}>
                  <Text style={[styles.industryName, { color: theme.text }]}>{ind.name}</Text>
                  <Text style={[styles.industryDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                    {ind.description}
                  </Text>
                </View>
                <View style={styles.industryRight}>
                  <Text style={[styles.industryCostLabel, { color: theme.textMuted }]}>Startup</Text>
                  <Text style={[styles.industryCost, { color: canAfford ? theme.text : theme.textMuted }]}>
                    {formatMoney(inflatedCost)}
                  </Text>
                  {isSelected ? (
                    <View style={[styles.selectedTick, { backgroundColor: accent.fill }]}>
                      <Check size={fontScale(12)} color={colors.dark.text} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Profile strip - presentational market descriptors */}
              <View style={styles.profileRow}>
                <Chip label={`Growth ${profile.growth}`} />
                <Chip label={`Volatility ${profile.volatility}`} />
                <Chip label={`Moat ${profile.moat}`} />
                {locked ? (
                  <Chip label={lockReason} tone="warning" />
                ) : canAfford ? (
                  <Chip label="Affordable" tone="success" />
                ) : (
                  <Chip label={`Need ${formatMoney(shortfall)} more`} />
                )}
              </View>
            </Pressable>
          );
        })}

        {error ? <Text style={[styles.errorText, { color: accent.dangerText }]}>{error}</Text> : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            borderTopColor: theme.border,
            backgroundColor: theme.surface,
            paddingBottom: tabBarOffset,
          },
        ]}
      >
        <Button
          label={selected ? `Found ${INDUSTRIES.find((i) => i.id === selected)?.name}` : 'Pick an industry'}
          onPress={handleConfirm}
          disabled={!selected || !!pendingCompanyId}
          loading={!!pendingCompanyId}
          emphasis="primary"
          size="lg"
          fullWidth
          accessibilityLabel="Found this company"
          testID="create-company-confirm"
        />
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: responsiveSpacing.md,
    paddingBottom: scale(120),
  },
  intro: {
    fontSize: fontScale(13),
    marginBottom: responsiveSpacing.md,
  },
  industryCard: {
    borderRadius: responsiveBorderRadius.xl,
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.sm,
    gap: responsiveSpacing.sm,
  },
  industryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  industryThumb: {
    width: scale(56),
    height: scale(42),
    borderRadius: scale(8),
    overflow: 'hidden',
  },
  industryText: {
    flex: 1,
  },
  industryName: {
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  industryDesc: {
    fontSize: fontScale(11),
    marginTop: 2,
  },
  industryRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  industryCostLabel: {
    fontSize: fontScale(10),
    fontWeight: '500',
  },
  industryCost: {
    fontSize: fontScale(14),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  selectedTick: {
    width: scale(20),
    height: scale(20),
    borderRadius: scale(10),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  profileRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  errorText: {
    fontSize: fontScale(12),
    marginTop: responsiveSpacing.sm,
  },
  footer: {
    padding: responsiveSpacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
