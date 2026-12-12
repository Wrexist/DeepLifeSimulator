import { accent, withAlpha } from '@/lib/config/theme';
/**
 * LegacyPassModal - the seasonal Legacy Pass UI (dual free/premium track).
 *
 * Reads the `legacyPass` slice via `useGameSelector` and drives the pure engine
 * (`lib/legacyPass`) + actions (`LegacyPassActions`). Premium is gated on an
 * active subscription (synced into the pass on open).
 *
 * Layout (immersive Stage 9, audit S2 §5 G3): the tier as a NumberHero with a
 * brand ProgressBar and one "XP to next tier" line, then the pass as a road of
 * reward objects (`components/legacyPass/LegacyPassRoad.tsx`), then one plain
 * premium row. No hero image, no looping glow, shimmer or crown bob: light on
 * the road means a reward is owned.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, ScrollView, Animated } from 'react-native';
import { X, Check } from 'lucide-react-native';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { useTheme } from '@/hooks/useTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { scale, responsiveBorderRadius, responsiveSpacing } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import NumberHero from '@/components/ui/NumberHero';
import ProgressBar from '@/components/ui/ProgressBar';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import LegacyPassRoad from '@/components/legacyPass/LegacyPassRoad';
import { kicker, tier1Title, tier2, tier3, tier4, numberStyles, textCapProps } from '@/lib/config/hierarchy';

import {
  ensureCurrentSeason,
  getTierForXp,
  xpIntoCurrentTier,
  xpToNextTier,
  XP_PER_TIER,
  MAX_TIER,
  getLegacyPassReward,
  getClaimableCount,
  getUnclaimedEarnedRewards,
  getUnclaimedPremiumRewardStats,
  claimLegacyPassTier,
  type LegacyPassTrack,
} from '@/lib/legacyPass/legacyPass';
import {
  claimLegacyPassReward,
  claimAllLegacyPassRewards,
  reconcileLegacyPassSeason,
} from '@/contexts/game/actions/LegacyPassActions';
import { toggleCosmetic } from '@/contexts/game/actions/CosmeticActions';
import { resolveOwnedCosmetics, getCosmetic } from '@/lib/cosmetics/cosmetics';
import { subscriptionService } from '@/services/SubscriptionService';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Optional: open the subscription/paywall flow. */
  onSubscribe?: () => void;
}

const reasonMessage = (reason: string): string => {
  switch (reason) {
    case 'locked': return 'Earn more XP to unlock this tier';
    case 'already-claimed': return 'Already claimed';
    case 'premium-required': return 'Subscribe to unlock the premium track';
    default: return 'Nothing to claim';
  }
};

// What the premium track adds, said plainly under the upsell row.
// Was "Legacy Trait - Pass it to future lives." The capstone trait did nothing
// and was not inherited; it is now Youth Pills, which genuinely stay with the
// player from one life to the next.
const PREMIUM_POINTS = [
  { title: 'Exclusive items', desc: 'Premium-only rewards.' },
  { title: 'Youth Pills', desc: 'Kept across every life.' },
] as const;

export default function LegacyPassModal({ visible, onClose, onSubscribe }: Props) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const legacyPassRaw = useGameSelector((s) => s.legacyPass);
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const [toast, setToast] = useState<string | null>(null);

  const seasonSummary = useGameSelector((s) => s.legacyPassSeasonSummary);

  const pass = useMemo(() => ensureCurrentSeason(legacyPassRaw), [legacyPassRaw]);
  const currentTier = getTierForXp(pass.xp);
  const intoTier = xpIntoCurrentTier(pass.xp);
  const toNext = xpToNextTier(pass.xp);
  const claimableCount = useMemo(() => getClaimableCount(pass), [pass]);

  const claimedFree = useMemo(() => new Set(pass.claimedFreeTiers), [pass.claimedFreeTiers]);
  const claimedPremium = useMemo(() => new Set(pass.claimedPremiumTiers), [pass.claimedPremiumTiers]);

  // Premium value framing - what the player is missing out on. Drives the
  // upsell copy so "go premium" is a concrete offer, not a vague banner.
  const premiumStats = useMemo(() => {
    let total = 0;         // total premium rewards in the season
    let headline = '';     // the flashiest premium reward to name-drop
    for (let tier = 1; tier <= MAX_TIER; tier++) {
      const r = getLegacyPassReward('premium', tier);
      if (!r) continue;
      total += 1;
      // Prefer a non-gems, high-tier reward as the headline (cosmetics/items feel premium).
      if (r.kind !== 'gems' && (!headline || tier > MAX_TIER / 2)) headline = r.label;
    }
    if (!headline) headline = 'exclusive rewards';
    // "Already waiting" = reached AND not yet claimed. Counting claimed tiers
    // promised a lapsed member rewards they already had (MON-11).
    const waiting = getUnclaimedPremiumRewardStats(pass);
    return { total, earnedLocked: waiting.count, lockedGems: waiting.gems, headline };
  }, [pass]);

  const equipped = useGameSelector((s) => s.equippedCosmetics);
  const ownedCosmetics = useMemo(() => resolveOwnedCosmetics(pass.ownedCosmetics), [pass.ownedCosmetics]);
  const equippedFrame = equipped?.frame ? getCosmetic(equipped.frame) : undefined;
  const equippedTheme = equipped?.theme ? getCosmetic(equipped.theme) : undefined;

  const fillRatio = currentTier >= MAX_TIER ? 1 : intoTier / XP_PER_TIER;
  const showUpsell = !pass.premiumOwned;

  // Toast entrance (one-shot, reduced-motion aware).
  const toastAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!toast) return;
    if (reducedMotion) {
      toastAnim.setValue(1);
      return;
    }
    toastAnim.setValue(0);
    Animated.spring(toastAnim, { toValue: 1, useNativeDriver: true, friction: 7, tension: 80 }).start();
  }, [toast, reducedMotion, toastAnim]);

  const hasSeasonSummary = !!(seasonSummary && seasonSummary.collectedCount > 0);

  // Reconcile the season on open: rolls over (auto-collecting unclaimed rewards,
  // no silent loss) and re-derives the premium flag from the live subscription.
  useEffect(() => {
    if (!visible) return;
    // Premium access via an active subscription OR the one-time lifetime unlock.
    const subscribed = subscriptionService.hasPremiumAccess();
    // R4-MON-4: this path does not load the purchase ledger, so a `false` here
    // may mean "could not ask". Never let opening the modal be what strips a
    // paid premium track - `SubscriptionReconciler` owns the downgrade, with an
    // authoritative check behind it.
    setGameState((prev) => reconcileLegacyPassSeason(prev, subscribed, Date.now(), false));
  }, [visible, setGameState]);

  const dismissSeasonSummary = () => {
    setGameState((prev) => ({ ...prev, legacyPassSeasonSummary: undefined }));
    void saveGame?.(false);
  };

  // Auto-dismiss the toast.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const handleClaim = (track: LegacyPassTrack, tier: number) => {
    // Preview the outcome from the (already-reconciled) pass so messaging is
    // consistent, then apply against full state.
    const preview = claimLegacyPassTier(pass, track, tier);
    if (!preview.ok) {
      setToast(reasonMessage(preview.reason));
      return;
    }
    setToast(`Claimed: ${preview.reward.label}`);
    setGameState((prev) => claimLegacyPassReward(prev, track, tier).state);
    void saveGame?.(false); // persist the claim immediately
  };

  const handleClaimAll = () => {
    if (claimableCount === 0) {
      setToast('Nothing to claim');
      return;
    }
    // Preview the message from the local pass (claiming never unlocks new tiers),
    // then apply against full state.
    const rewards = getUnclaimedEarnedRewards(pass);
    const gems = rewards
      .filter((r) => r.kind === 'gems')
      .reduce((sum, r) => sum + (r.amount ?? 0), 0);
    setToast(`Claimed ${rewards.length} reward${rewards.length === 1 ? '' : 's'}${gems > 0 ? ` (+${gems} gems)` : ''}`);
    setGameState((prev) => claimAllLegacyPassRewards(prev).state);
    void saveGame?.(false); // persist the bulk claim immediately
  };

  const handleToggleCosmetic = (id: string) => {
    setGameState((prev) => toggleCosmetic(prev, id));
    void saveGame?.(false); // persist the equip change immediately
  };

  const valueCopy = premiumStats.earnedLocked > 0
    ? `${premiumStats.earnedLocked} premium reward${premiumStats.earnedLocked === 1 ? '' : 's'} already waiting${premiumStats.lockedGems > 0 ? ` · +${premiumStats.lockedGems} gems` : ''} - incl. ${premiumStats.headline}`
    : `Unlock all ${premiumStats.total} premium rewards - incl. ${premiumStats.headline}`;

  // One primary button per sheet: Claim all when there is something to claim,
  // otherwise the upsell's action.
  const showClaimAll = claimableCount > 0;

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header" {...textCapProps.chrome}>
              Legacy Pass
            </Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeCircle, { backgroundColor: theme.surfaceElevated }]}
              accessibilityRole="button"
              accessibilityLabel="Close Legacy Pass"
              hitSlop={scale(6)}
            >
              <X size={scale(18)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {/* Tier hero: the number, the bar, one line. */}
            <View style={styles.progress} testID="legacy-pass-progress">
              <View style={styles.tierRow}>
                <NumberHero
                  size="large"
                  value={currentTier}
                  format={(n) => `Tier ${Math.round(n)}`}
                  accessibilityLabel={`Tier ${currentTier} of ${MAX_TIER}`}
                  testID="legacy-pass-tier"
                />
                <Text style={[styles.tierMax, { color: theme.textSecondary }]} {...textCapProps.number}>
                  / {MAX_TIER}
                </Text>
              </View>
              <ProgressBar value={fillRatio} color={accent.brand} label="Tier progress" style={styles.bar} />
              <Text style={[styles.progressLine, { color: theme.textSecondary }]} testID="legacy-pass-next">
                {currentTier >= MAX_TIER ? 'Max tier reached' : `${toNext} XP to next tier`}
              </Text>
            </View>

            {/* New-season summary */}
            {hasSeasonSummary && seasonSummary && (
              <DepthCard state="success" padding="compact" style={styles.block}>
                <View style={styles.seasonRow}>
                  <View style={styles.seasonText}>
                    <Text style={[styles.rowTitle, { color: theme.text }]}>New season started</Text>
                    <Text style={[styles.rowDesc, { color: theme.textSecondary }]}>
                      Auto-collected {seasonSummary.collectedCount} reward
                      {seasonSummary.collectedCount === 1 ? '' : 's'}
                      {seasonSummary.collectedGems > 0 ? ` (+${seasonSummary.collectedGems} gems)` : ''} from last season.
                    </Text>
                  </View>
                  <Pressable
                    onPress={dismissSeasonSummary}
                    style={styles.iconButton}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss season summary"
                  >
                    <Check size={scale(18)} color={accent.success} />
                  </Pressable>
                </View>
              </DepthCard>
            )}

            {/* Claim all */}
            {showClaimAll && (
              <Button
                label={`Claim all (${claimableCount})`}
                onPress={handleClaimAll}
                accessibilityLabel={`Claim all ${claimableCount} rewards`}
                fullWidth
                style={styles.block}
              />
            )}

            {/* The road */}
            <View style={styles.block}>
              <LegacyPassRoad
                maxTier={MAX_TIER}
                currentTier={currentTier}
                claimedFree={claimedFree}
                claimedPremium={claimedPremium}
                premiumOwned={pass.premiumOwned}
                onClaim={handleClaim}
              />
            </View>

            {/* Premium upsell: one plain row, the existing subscribe action. */}
            {showUpsell && (
              <DepthCard padding="compact" style={styles.block} testID="legacy-pass-upsell">
                <Text style={[styles.rowTitle, { color: theme.text }]}>Unlock the premium track</Text>
                <Text style={[styles.rowDesc, { color: theme.textSecondary }]} numberOfLines={3}>{valueCopy}</Text>
                <Button
                  label="Upgrade to Premium"
                  emphasis={showClaimAll ? 'secondary' : 'primary'}
                  onPress={() => onSubscribe?.()}
                  accessibilityLabel="Upgrade to Premium"
                  style={styles.upsellButton}
                />
                <Text style={[styles.rowMeta, { color: theme.textMuted }]}>Subscribe monthly - or unlock forever.</Text>
                <View style={styles.points}>
                  {PREMIUM_POINTS.map(({ title, desc }) => (
                    <Text key={title} style={[styles.rowMeta, { color: theme.textSecondary }]}>
                      <Text style={{ color: theme.text }}>{title}</Text>
                      {` · ${desc}`}
                    </Text>
                  ))}
                </View>
              </DepthCard>
            )}

            {/* Cosmetics */}
            {ownedCosmetics.length > 0 && (
              <DepthCard padding="compact" style={styles.block}>
                <View style={styles.cosmeticsHeader}>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>Cosmetics</Text>
                  <View
                    style={[
                      styles.cosmeticPreview,
                      {
                        backgroundColor: equippedTheme ? withAlpha(equippedTheme.color, 0.2) : theme.surfaceElevated,
                        borderColor: equippedFrame ? equippedFrame.color : theme.border,
                      },
                    ]}
                  />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatchRow}>
                  {ownedCosmetics.map((c) => {
                    const isEquipped = equipped?.[c.type] === c.id;
                    return (
                      <Pressable key={c.id} style={styles.swatchItem} onPress={() => handleToggleCosmetic(c.id)} accessibilityRole="button" accessibilityLabel={`${c.name}${isEquipped ? ', equipped' : ''}`}>
                        <View style={[c.type === 'frame' ? styles.swatchFrame : styles.swatchTheme, c.type === 'frame' ? { borderColor: c.color } : { backgroundColor: c.color }, isEquipped && { borderColor: accent.success, borderWidth: 2 }]}>
                          {isEquipped && <Check size={scale(12)} color={accent.success} />}
                        </View>
                        <Text numberOfLines={1} style={[styles.swatchLabel, { color: theme.textSecondary }]}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </DepthCard>
            )}
          </ScrollView>

          {/* Toast */}
          {toast && (
            <Animated.View
              style={[
                styles.toast,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                {
                  opacity: toastAnim,
                  transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [scale(12), 0] }) }],
                },
              ]}
            >
              <Text style={[styles.toastText, { color: theme.text }]}>{toast}</Text>
            </Animated.View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: responsiveBorderRadius['2xl'],
    borderTopRightRadius: responsiveBorderRadius['2xl'],
    borderWidth: 1,
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.compact,
    paddingBottom: responsiveSpacing.lg,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: responsiveSpacing.sm },
  title: { ...tier1Title, flex: 1 },
  closeCircle: { width: scale(34), height: scale(34), borderRadius: scale(17), alignItems: 'center', justifyContent: 'center' },
  scroll: { flexShrink: 1 },
  scrollBody: { paddingBottom: responsiveSpacing.compact },
  progress: { marginBottom: responsiveSpacing.md },
  tierRow: { flexDirection: 'row', alignItems: 'flex-end', gap: responsiveSpacing.sm },
  tierMax: { ...numberStyles.medium, marginBottom: scale(3) },
  bar: { marginTop: responsiveSpacing.sm },
  progressLine: { ...tier3, marginTop: responsiveSpacing.sm },
  block: { marginBottom: responsiveSpacing.compact },
  seasonRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  seasonText: { flex: 1 },
  iconButton: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...tier2 },
  rowDesc: { ...tier4, marginTop: scale(2) },
  rowMeta: { ...tier4, marginTop: responsiveSpacing.xs },
  upsellButton: { marginTop: responsiveSpacing.compact },
  points: { marginTop: responsiveSpacing.xs },
  cosmeticsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: responsiveSpacing.sm },
  cosmeticPreview: { width: scale(28), height: scale(28), borderRadius: scale(14), borderWidth: 2 },
  swatchRow: { gap: responsiveSpacing.compact, paddingRight: responsiveSpacing.xs },
  swatchItem: { alignItems: 'center', width: scale(56), minHeight: MIN_TARGET },
  swatchFrame: {
    width: scale(32), height: scale(32), borderRadius: scale(16), borderWidth: 3,
    alignItems: 'center', justifyContent: 'center', marginBottom: responsiveSpacing.xs,
  },
  swatchTheme: {
    width: scale(32), height: scale(32), borderRadius: scale(8), borderWidth: 1, borderColor: 'transparent',
    alignItems: 'center', justifyContent: 'center', marginBottom: responsiveSpacing.xs,
  },
  swatchLabel: { ...kicker, textAlign: 'center' },
  toast: {
    position: 'absolute', bottom: scale(28), alignSelf: 'center',
    borderWidth: 1, borderRadius: responsiveBorderRadius['2xl'],
    paddingHorizontal: responsiveSpacing.md, paddingVertical: responsiveSpacing.sm,
  },
  toastText: { ...tier3, fontWeight: '600' },
});
