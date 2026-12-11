/**
 * TransportCard - rent your way into delivery work.
 *
 * Delivery is the best early gig in the game ($180 a run) and it was gated on
 * owning a $450 bike, against a $200 starting wallet. So for the first stretch
 * of a life it was a job the player could see, wanted, and could not reach.
 *
 * This card is the way in. A scooter pass costs a few dollars to sign and a
 * small weekly fee after that - cheap to start, expensive to hold, which is the
 * exact opposite curve to buying and exactly right for someone broke. It shows
 * what the player is currently riding, what delivery pays at that tier, and
 * (bluntly) when the rental has become pure waste because they now own
 * something better.
 *
 * Stage 6 (S2 §1 W3): the header row carries the street-work weekly cap as
 * pips ("0/8 this week") beside what the player rides, because that cap is
 * the binding constraint of the whole tab. Rent options no better than what
 * the player already owns are hidden (a car owner is no longer offered a $5
 * scooter pass) - presentation only, ranked by the same tier ladder
 * `getTransportTier` uses.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Bike } from 'lucide-react-native';

import {
  SCOOTER_RENTAL_PLANS,
  getActiveRental,
  getTransportProfile,
  getTransportTier,
  getRentalAdvice,
  type ScooterRentalPlan,
  type TransportTier,
} from '@/lib/vehicles/scooterRental';
import type { GameState } from '@/contexts/game/types';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { accent, colors, withAlpha } from '@/lib/config/theme';
import { tier2, tier3, tier4, textCaps } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';

/** Worst -> best, the order `getTransportTier` promotes along. */
export const TRANSPORT_TIER_ORDER: readonly TransportTier[] = ['none', 'scooter', 'bike', 'moped', 'car'];

/** Rent plans that would actually improve on what the player rides now. */
export function rentPlansWorthShowing(state: GameState): ScooterRentalPlan[] {
  const owned = TRANSPORT_TIER_ORDER.indexOf(getTransportTier(state));
  return SCOOTER_RENTAL_PLANS.filter((plan) => TRANSPORT_TIER_ORDER.indexOf(plan.tier) > owned);
}

export interface TransportCardProps {
  gameState: GameState;
  onRent: (planId: string) => void;
  onEndRental: () => void;
  /** Street jobs done this week across every job (the reducer's global cap). */
  weekCount?: number;
  /** `MAX_TOTAL_STREET_JOBS_PER_WEEK`. Pips render only when given. */
  weekCap?: number;
}

/** The weekly cap as pips: one per allowed street job, filled when used. */
export function WeekPips({ count, cap }: { count: number; cap: number }) {
  const used = Math.max(0, Math.min(cap, count));
  return (
    <View
      style={styles.pipsWrap}
      accessible
      accessibilityLabel={`Street work ${used} of ${cap} this week`}
      testID="street-week-pips"
    >
      <View style={styles.pips}>
        {Array.from({ length: cap }, (_, i) => (
          <View key={i} style={[styles.pip, i < used ? styles.pipOn : null]} testID={i < used ? 'street-pip-on' : 'street-pip-off'} />
        ))}
      </View>
      <Text style={styles.pipsText} maxFontSizeMultiplier={textCaps.number}>
        {used}/{cap} this week
      </Text>
    </View>
  );
}

export default function TransportCard({ gameState, onRent, onEndRental, weekCount, weekCap }: TransportCardProps) {
  const active = getActiveRental(gameState);
  const profile = getTransportProfile(gameState);
  const advice = getRentalAdvice(gameState);
  const money = gameState?.stats?.money ?? 0;
  const plans = active ? [] : rentPlansWorthShowing(gameState);

  const deliveryLine =
    profile.tier === 'none'
      ? 'No wheels - delivery work is closed to you.'
      : `Delivery pays ${Math.round(profile.deliveryMultiplier * 100)}% · ${profile.energyPerRun} energy a run`;

  return (
    <DepthCard level="e1" padding="compact" style={styles.card} testID="transport-card">
      <View style={styles.headerRow}>
        <Bike size={scale(16)} color={colors.dark.textSecondary} strokeWidth={2.4} />
        <View style={styles.headerText}>
          <Text style={styles.header} maxFontSizeMultiplier={textCaps.body}>{profile.label}</Text>
          <Text style={styles.deliveryLine} maxFontSizeMultiplier={textCaps.body}>{deliveryLine}</Text>
        </View>
        {typeof weekCap === 'number' && weekCap > 0 ? <WeekPips count={weekCount ?? 0} cap={weekCap} /> : null}
      </View>

      {advice ? <Text style={styles.advice}>{advice}</Text> : null}

      {active ? (
        <View style={styles.planRow}>
          <View style={styles.planInfo}>
            <Text style={styles.planName}>{active.plan.name}</Text>
            <Text style={styles.planMeta}>${active.plan.weeklyPrice}/wk · billed weekly</Text>
          </View>
          <Button
            label="End rental"
            emphasis="secondary"
            onPress={onEndRental}
            accessibilityLabel={`End ${active.plan.name}`}
          />
        </View>
      ) : (
        plans.map((plan: ScooterRentalPlan) => {
          const affordable = money >= plan.signupFee;
          return (
            <View key={plan.id} style={styles.planRow}>
              <View style={styles.planInfo}>
                <Text style={styles.planName}>{plan.name}</Text>
                <Text style={styles.planMeta} numberOfLines={2}>
                  ${plan.weeklyPrice}/wk · {plan.signupFee > 0 ? `$${plan.signupFee} to start` : 'free to start'}
                </Text>
              </View>
              <Button
                label={affordable ? 'Rent' : `Need $${plan.signupFee}`}
                emphasis="secondary"
                disabled={!affordable}
                onPress={() => onRent(plan.id)}
                accessibilityLabel={`Rent ${plan.name}`}
              />
            </View>
          );
        })
      )}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: responsiveSpacing.compact },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  headerText: { flex: 1 },
  header: { ...tier2, color: colors.dark.text },
  deliveryLine: { ...tier4, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
  advice: { ...tier4, color: accent.warning, marginTop: responsiveSpacing.sm },
  pipsWrap: { alignItems: 'flex-end', gap: responsiveSpacing.xs },
  pips: { flexDirection: 'row', gap: scale(3) },
  pip: {
    width: scale(7),
    height: scale(7),
    borderRadius: scale(4),
    borderWidth: 1,
    borderColor: colors.dark.borderStrong,
  },
  pipOn: { backgroundColor: colors.dark.text, borderColor: colors.dark.text },
  pipsText: { ...tier4, color: colors.dark.textSecondary, fontVariant: ['tabular-nums'] },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.sm,
    paddingTop: responsiveSpacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(colors.dark.text, 0.08),
  },
  planInfo: { flex: 1 },
  planName: { ...tier3, fontWeight: '600', color: colors.dark.text },
  planMeta: { ...tier4, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
});
