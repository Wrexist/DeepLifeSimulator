/**
 * AchievementMilestone - the moment after the player claims an achievement
 * (immersive Stage 8, S2 M8). Presentation only: it reads the claim's outcome
 * from game state and never touches it.
 *
 *   legendary   a `MilestoneSheet` (celebrate, `interrupt={false}`: the player
 *               tapped Claim, so it is never an interruption). The hero is the
 *               achievement's own art, starting as its silhouette and lighting
 *               at 400 ms, in the legendary glow. "+N" only when the claim
 *               actually minted gems.
 *   otherwise   the achievement toast card (its own art lighting up), drawn in
 *               the claim surface's own layer: the cabinet sits inside a
 *               presented RN Modal, which covers the root-mounted toast.
 *
 * The pure helpers decide WHEN (a claim that actually landed, once) and WHAT
 * (gems minted, sheet or toast) from the state before and after the claim,
 * mirroring the claim action's own rules so the moment cannot disagree with
 * the gem counter.
 */
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentStat } from '@/components/stage/MomentSheet';
import { AchievementToastCard, TOAST_VISIBLE_MS } from '@/components/anim/AchievementToast';
import { RARITY_GLOW, type AchievementRarity } from '@/lib/profile/profileHall';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { scale } from '@/utils/scaling';

/** What the claim UI saw for the open achievement at one commit. */
export interface ClaimSnapshot {
  id: string;
  /** In `claimedProgressAchievements` (this life). */
  claimed: boolean;
  /** In `prestige.claimedAchievementIds` (minted gems in any life). */
  mintedEver: boolean;
}

/**
 * A claim landed between two commits: the same achievement went from
 * unclaimed to claimed. The action early-returns on an already-claimed id and
 * its updater re-checks against `prev`, so the flip happens exactly once - a
 * double tap cannot produce a second moment.
 */
export function isFreshClaim(prev: ClaimSnapshot | null, next: ClaimSnapshot): boolean {
  return !!prev && prev.id === next.id && !prev.claimed && next.claimed;
}

/**
 * The gems the claim minted, by the action's rule: none if the id had already
 * minted in any life (`prestige.claimedAchievementIds`, read BEFORE the claim).
 */
export function gemsForClaim(mintedEverBefore: boolean, goldReward: number): number {
  if (mintedEverBefore) return 0;
  return Number.isFinite(goldReward) && goldReward > 0 ? goldReward : 0;
}

export type ClaimMomentRoute = 'sheet' | 'toast' | null;

/**
 * Legendary with art -> the sheet. Everything else -> the toast, behind the
 * toast's own gate (`reward > 0`, `utils/achievementToast`): a re-claim that
 * minted nothing shows no toast.
 */
export function routeClaimMoment(m: { rarity: AchievementRarity; gems: number; hasArt: boolean }): ClaimMomentRoute {
  if (m.rarity === 'legendary' && m.hasArt) return 'sheet';
  return m.gems > 0 ? 'toast' : null;
}

/** One claim moment, built by the claim UI. */
export interface AchievementClaimMoment {
  id: string;
  title: string;
  description?: string;
  rarity: AchievementRarity;
  gems: number;
  art?: ImageSourcePropType;
  stats?: readonly MomentStat[];
}

export const ACHIEVEMENT_MILESTONE_ID = 'milestone:achievement';

export default function AchievementMilestone({
  moment,
  onDone,
}: {
  moment: AchievementClaimMoment | null;
  onDone: () => void;
}) {
  const route = moment
    ? routeClaimMoment({ rarity: moment.rarity, gems: moment.gems, hasArt: !!moment.art })
    : null;

  // The toast leaves on its own; nothing to show clears at once.
  useEffect(() => {
    if (!moment) return undefined;
    if (route === null) {
      onDone();
      return undefined;
    }
    if (route !== 'toast') return undefined;
    const t = setTimeout(onDone, TOAST_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [moment, route, onDone]);

  // Keep the last sheet drawn while its Modal animates out: unmounting it the
  // moment `moment` clears would tear the Modal down with no exit.
  const current = moment && route === 'sheet' && moment.art ? moment : null;
  const lastSheet = useRef<AchievementClaimMoment | null>(current);
  if (current) lastSheet.current = current;
  const sheet = lastSheet.current;

  return (
    <>
      {sheet && sheet.art ? (
        <MilestoneSheet
          id={ACHIEVEMENT_MILESTONE_ID}
          visible={!!current}
          interrupt={false}
          tone="celebrate"
          onClose={onDone}
          asset={sheet.art}
          assetLabel={`${sheet.title} trophy`}
          silhouette
          hue={RARITY_GLOW.legendary}
          kicker="LEGENDARY ACHIEVEMENT"
          title={sheet.title}
          accentLine={sheet.description}
          number={
            sheet.gems > 0
              ? { value: sheet.gems, from: 0, format: (n) => `+${Math.round(n)}`, label: 'GEMS' }
              : undefined
          }
          stats={sheet.stats}
          cue="levelUp"
          motes={false}
          testID="achievement-milestone"
        />
      ) : null}
      {moment && route === 'toast' ? (
        <View pointerEvents="none" style={styles.toastLayer} accessibilityLiveRegion="polite">
          <AchievementToastCard
            key={moment.id}
            testID="achievement-claim-toast"
            data={{
              title: moment.title,
              category: 'achievement',
              reward: moment.gems,
              id: moment.id,
              art: moment.art,
              rarity: moment.rarity,
            }}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  toastLayer: {
    position: 'absolute',
    top: scale(12),
    left: scale(16),
    right: scale(16),
    zIndex: Z_INDEX.TOAST,
  },
});
