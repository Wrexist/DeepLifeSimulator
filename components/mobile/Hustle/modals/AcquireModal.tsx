/**
 * AcquireModal - list pending acquisition offers + accept/decline, in a Sheet.
 * Each target shows the HQ interior of its industry as a thumbnail; Buy is
 * the global accent (the primary when it is the only offer), Pass is plain.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import EmptyState from '@/components/ui/EmptyState';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';

import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import {
  acceptAcquisition,
  declineAcquisition,
  acquisitionWeeklyGain,
  acquisitionSharePoints,
} from '@/contexts/game/actions/HustleActions';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { HUSTLE_COLORS } from '../styles/hustleTheme';
import { hqArtFor, hqSource } from '../utils/hqStage';
import { hustleHaptics } from '../utils/hustleHaptics';
import { formatMoney } from '@/utils/moneyFormatting';
import type { CompanyExit } from '../CompanyExitMoment';

interface AcquireModalProps {
  visible: boolean;
  companyId: string;
  onDismiss: () => void;
  /**
   * IM3 "#6": called once the acquisition has COMMITTED, with the offer's own
   * figures. The host closes this sheet and opens the "Acquired" moment.
   * Omitted: the result line shows as before.
   */
  onAcquired?: (exit: Extract<CompanyExit, { kind: 'acquired' }>) => void;
}

export default function AcquireModal({ visible, companyId, onDismiss, onAcquired }: AcquireModalProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { theme } = useTheme();
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const offers = overlay?.pendingAcquisitions ?? [];
  const playerMoney = gameState.stats?.money ?? 0;

  const busy = useRef(false);
  const [pending, setPending] = useState<{
    id: string;
    name: string;
    completedBefore: number;
    industry: string | undefined;
    askingPrice: number;
    weeklyGain: number;
    sharePoints: number;
  } | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!pending) return;
    const committed = !gameState.hustleApp?.companies?.[companyId]?.pendingAcquisitions.some(o => o.id === pending.id)
      && (gameState.hustleApp?.lifetimeStats.totalAcquisitionsCompleted ?? 0) > pending.completedBefore;
    if (committed) {
      void saveGame?.();
      if (onAcquired) {
        // The moment's `purchase` cue is the feedback: no haptic here too.
        const buyer = (gameState.companies ?? []).find((c) => c.id === companyId);
        onAcquired({
          kind: 'acquired',
          name: buyer?.name ?? 'your company',
          targetName: pending.name,
          targetIndustry: pending.industry,
          askingPrice: pending.askingPrice,
          weeklyGain: pending.weeklyGain,
          sharePoints: pending.sharePoints,
        });
      } else {
        hustleHaptics.success();
        setResultMsg(`Acquired ${pending.name}. Weekly company revenue has increased.`);
      }
    }
    else { hustleHaptics.error(); setResultMsg('Acquisition was not completed. Check available cash and try again.'); }
    busy.current = false;
    setPending(null);
  }, [pending, gameState, companyId, saveGame, onAcquired]);

  const handleAccept = useCallback((offerId: string) => {
    if (busy.current) return;
    const offer = gameState.hustleApp?.companies?.[companyId]?.pendingAcquisitions.find(o => o.id === offerId);
    if (!offer) return;
    busy.current = true;
    const r = acceptAcquisition(setGameState, gameState, companyId, offerId);
    if (r.success) setPending({
      id: offerId,
      name: offer.targetName,
      completedBefore: gameState.hustleApp?.lifetimeStats.totalAcquisitionsCompleted ?? 0,
      industry: offer.targetIndustry,
      askingPrice: offer.askingPrice,
      // The same helpers the card shows and the accept path pays with.
      weeklyGain: acquisitionWeeklyGain(offer.estimatedAnnualRevenue),
      sharePoints: acquisitionSharePoints(offer.synergyBonusPercent),
    });
    else { busy.current = false; hustleHaptics.error(); setResultMsg(r.message); }
  }, [setGameState, gameState, companyId]);

  const handleDecline = useCallback((offerId: string) => {
    declineAcquisition(setGameState, companyId, offerId);
    hustleHaptics.tap();
    saveGame?.();
  }, [setGameState, companyId, saveGame]);

  if (!visible) return null;

  return (
    <Sheet visible={visible} onClose={onDismiss} variant="bottom" maxHeightFraction={0.85} testID="hustle-acquire-sheet" title="Acquisition targets">
      <View>
          {resultMsg ? <Text accessibilityRole="alert" style={[styles.offerSub, { color: theme.text }]}>{resultMsg}</Text> : null}
          {offers.length === 0 ? (
            <EmptyState
              compact
              observation="No one is up for sale right now."
              nudge="New targets appear every 8 weeks once your company qualifies."
            />
          ) : (
            <>
              {offers.map((offer: any) => {
                const art = hqArtFor(offer.targetIndustry);
                const canAfford = Number.isFinite(offer.askingPrice) && offer.askingPrice > 0 && playerMoney >= offer.askingPrice && !pending;
                // Every displayed figure goes through the SAME helper the accept
                // path uses. Re-deriving the guard inline here is what let the
                // card advertise a number the action would not pay.
                const weeklyGain = acquisitionWeeklyGain(offer.estimatedAnnualRevenue);
                const safeAnnualRevenue = weeklyGain * WEEKS_PER_YEAR;
                return (
                  <View
                    key={offer.id}
                    style={[styles.offerCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
                  >
                    <View style={styles.offerHeader}>
                      {art ? (
                        <Image
                          source={hqSource(art)}
                          style={[styles.offerThumb, { backgroundColor: theme.surfaceElevated }]}
                          resizeMode="cover"
                          resizeMethod="resize"
                          fadeDuration={0}
                          accessible={false}
                        />
                      ) : null}
                      <View style={styles.offerText}>
                        <Text style={[styles.offerName, { color: theme.text }]}>{offer.targetName}</Text>
                        <Text style={[styles.offerSub, { color: theme.textSecondary }]}>
                          {offer.targetIndustry} · {formatMoney(safeAnnualRevenue)} annual
                        </Text>
                      </View>
                    </View>

                    <View style={styles.offerMetrics}>
                      <View style={styles.offerMetric}>
                        <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Asking</Text>
                        <Text style={[styles.metricValue, { color: theme.text }]}>
                          ${offer.askingPrice.toLocaleString('en-US')}
                        </Text>
                      </View>
                      {/**
                        * The number the player is actually paid, not the raw
                        * `synergyBonusPercent`.
                        *
                        * This used to render `+{offer.synergyBonusPercent}%` under
                        * the bare label "Synergy" - no unit, no target. The field
                        * is 8–30, but only a QUARTER of it reaches market share
                        * (`+synergyBonusPercent / 4`), so a headline "+24%"
                        * described a +6-point share move. A 4× overstatement on a
                        * seven-figure purchase is the single most likely reason
                        * this read as "acquisition changed nothing".
                        *
                        * Weekly income is now the headline because it is the term
                        * the player can verify on the company card, and it is
                        * derived from the SAME arithmetic `acceptAcquisition`
                        * applies, so display and payout cannot drift.
                        */}
                      <View style={styles.offerMetric}>
                        <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Adds weekly</Text>
                        <Text style={[styles.metricValue, { color: HUSTLE_COLORS.success }]}>
                          +${weeklyGain.toLocaleString('en-US')}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.offerSub, { color: theme.textSecondary }]}>
                      Synergy +{acquisitionSharePoints(offer.synergyBonusPercent).toFixed(1)} market share
                    </Text>

                    <View style={styles.offerCtaRow}>
                      <Button
                        label="Pass"
                        emphasis="plain"
                        onPress={() => handleDecline(offer.id)}
                        accessibilityLabel={`Decline ${offer.targetName}`}
                        style={styles.ctaPass}
                      />
                      <Button
                        label={canAfford ? 'Buy' : 'Need cash'}
                        emphasis={offers.length === 1 ? 'primary' : 'secondary'}
                        onPress={() => handleAccept(offer.id)}
                        disabled={!canAfford}
                        accessibilityLabel={`Accept ${offer.targetName}`}
                        style={styles.ctaBuy}
                      />
                    </View>
                  </View>
                );
              })}
            </>
          )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  offerCard: {
    borderRadius: scale(14),
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.md,
  },
  offerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  offerThumb: {
    width: scale(56),
    height: scale(42),
    borderRadius: scale(8),
    overflow: 'hidden',
  },
  offerText: { flex: 1 },
  offerName: { fontSize: fontScale(14), fontWeight: '600' },
  offerSub: { fontSize: fontScale(11), marginTop: 2 },
  offerMetrics: {
    flexDirection: 'row',
    gap: responsiveSpacing.md,
    marginTop: responsiveSpacing.md,
  },
  offerMetric: { flex: 1 },
  metricLabel: {
    fontSize: fontScale(11),
  },
  metricValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    marginTop: 2,
  },
  offerCtaRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.md,
  },
  ctaPass: { flex: 1 },
  ctaBuy: { flex: 1.4 },
});
