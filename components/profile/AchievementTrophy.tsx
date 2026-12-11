/**
 * The trophy cabinet's pieces (immersive Stage 6, S2 P2).
 *
 *   TrophyArt     an achievement's own illustration. EARNED: full colour over
 *                 a quiet glow in the rarity hue (rarity is glow identity
 *                 only). LOCKED: the SAME image as a silhouette - RN Image
 *                 `tintColor` set to the e2 elevation fill at 70% - so the art
 *                 is withheld until it is earned, with zero new assets.
 *   TrophyTile    a ~104 pt `DepthCard e1` tile for the 3-column grid.
 *   TrophySheet   the tile's detail: a hero of the art, the description, the
 *                 progress as a `NumberHero medium` ("62 / 100"), the reward
 *                 and the claim button, which calls the SAME claim handler
 *                 the old list card called.
 */
import React, { memo } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Gem, Lock, Trophy } from 'lucide-react-native';
import { achievementArtwork } from '@/lib/config/achievementArtwork';
import { accent, colors, elevation, radius } from '@/lib/config/theme';
import { kicker, rhythm, tier3, tier4, textCaps } from '@/lib/config/hierarchy';
import {
  RARITY_GLOW,
  SILHOUETTE_OPACITY,
  achievementProgressCount,
  formatCount,
  type AchievementRarity,
} from '@/lib/profile/profileHall';
import { responsiveSpacing, scale } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Glow from '@/components/stage/Glow';
import HeroStage from '@/components/stage/HeroStage';

/** What a tile and its sheet read from one achievement row. */
export interface TrophyAchievement {
  id: string;
  title: string;
  description?: string;
  progress: number;
  claimed: boolean;
  goldReward: number;
  icon?: ImageSourcePropType;
  stackIndex: number;
  stackSize: number;
  nextTitle?: string;
  rarity: AchievementRarity;
  isSecret: boolean;
  categoryLabel: string;
  progressSpec?: { kind: 'boolean' } | { kind: 'counter'; goal: number };
}

export const RARITY_LABEL: Record<AchievementRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

/** The tile's art box; the tile itself is about 104 pt wide in a 3-column grid. */
export const TILE_ART = scale(64);

export function trophyArtFor(a: Pick<TrophyAchievement, 'id' | 'icon'>): ImageSourcePropType | undefined {
  return achievementArtwork[a.id] || a.icon;
}

/**
 * Earned = done: claimed, or complete and waiting to be claimed. Uses the SAME
 * float epsilon as `canClaimTrophy`, so a tile offering "Claim reward" is never
 * still a silhouette (Stage 6 review: 0.9999 vs 1 disagreed for progress in
 * [0.9999, 1)).
 */
export function isTrophyEarned(a: Pick<TrophyAchievement, 'claimed' | 'progress'>): boolean {
  return a.claimed || canClaimTrophy(a);
}

/** Claimable exactly as before: raw progress with the float epsilon, not yet claimed. */
export function canClaimTrophy(a: Pick<TrophyAchievement, 'claimed' | 'progress'>): boolean {
  return a.progress >= 0.9999 && !a.claimed;
}

/** A secret nobody has started stays fully hidden. */
export function isHiddenSecret(a: Pick<TrophyAchievement, 'isSecret' | 'progress'>): boolean {
  return a.isSecret && a.progress === 0;
}

export function TrophyArt({
  source,
  earned,
  rarity,
  size,
  testID,
}: {
  source: ImageSourcePropType | undefined;
  earned: boolean;
  rarity: AchievementRarity;
  size: number;
  testID?: string;
}) {
  return (
    <View style={[styles.art, { width: size, height: size }]}>
      {earned ? (
        <Glow
          size={size * 1.5}
          hue={RARITY_GLOW[rarity]}
          intensity="quiet"
          style={{ position: 'absolute', left: -size * 0.25, top: -size * 0.25 }}
        />
      ) : null}
      {source ? (
        <Image
          testID={testID}
          source={source}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          style={[
            { width: size, height: size },
            earned ? null : styles.silhouette,
          ]}
        />
      ) : (
        <Trophy size={size * 0.5} color={earned ? RARITY_GLOW[rarity] : colors.dark.textMuted} />
      )}
    </View>
  );
}

interface TrophyTileProps {
  a: TrophyAchievement;
  onOpen: (id: string) => void;
}

function TrophyTileImpl({ a, onOpen }: TrophyTileProps) {
  const earned = isTrophyEarned(a);
  const hidden = isHiddenSecret(a);
  const claimable = canClaimTrophy(a);
  const title = hidden ? '???' : a.title;
  const state = a.claimed ? 'claimed' : claimable ? 'ready to claim' : earned ? 'earned' : 'locked';
  return (
    <DepthCard
      level="e1"
      padding="compact"
      onPress={() => onOpen(a.id)}
      accessibilityLabel={`${title}, ${RARITY_LABEL[a.rarity]}, ${state}`}
      accessibilityHint="Opens the achievement"
      style={styles.tile}
      testID={`trophy-tile-${a.id}`}
    >
      <View style={styles.well}>
        <TrophyArt
          source={trophyArtFor(a)}
          earned={earned}
          rarity={a.rarity}
          size={TILE_ART}
          testID={`trophy-art-${a.id}`}
        />
      </View>
      <Text style={styles.tileTitle} numberOfLines={2} maxFontSizeMultiplier={textCaps.chrome}>
        {title}
      </Text>
      {claimable ? (
        <Text style={styles.tileClaim} numberOfLines={1} maxFontSizeMultiplier={textCaps.chrome}>
          Ready to claim
        </Text>
      ) : null}
    </DepthCard>
  );
}

function sameTile(prev: TrophyTileProps, next: TrophyTileProps): boolean {
  const p = prev.a;
  const n = next.a;
  return (
    prev.onOpen === next.onOpen &&
    p.id === n.id &&
    p.progress === n.progress &&
    p.claimed === n.claimed &&
    p.title === n.title &&
    p.icon === n.icon &&
    p.rarity === n.rarity &&
    p.isSecret === n.isSecret
  );
}

export const TrophyTile = memo(TrophyTileImpl, sameTile);

export interface TrophyUnlock {
  age: number;
  year: number;
  money: number;
}

export function TrophySheet({
  a,
  unlock,
  onClose,
  onClaim,
}: {
  a: TrophyAchievement | null;
  unlock?: TrophyUnlock;
  onClose: () => void;
  onClaim: ((id: string, gold: number) => void) | undefined;
}) {
  const visible = !!a;
  if (!a) {
    return (
      <Sheet visible={false} onClose={onClose}>
        <View />
      </Sheet>
    );
  }
  const earned = isTrophyEarned(a);
  const hidden = isHiddenSecret(a);
  const claimable = canClaimTrophy(a);
  const art = trophyArtFor(a);
  const count = achievementProgressCount(a);
  const title = hidden ? '???' : a.title;
  const meta = [
    RARITY_LABEL[a.rarity],
    a.categoryLabel,
    a.stackSize > 1 ? `Tier ${a.stackIndex + 1} of ${a.stackSize}` : null,
  ].filter(Boolean).join(' · ');

  const hero = earned && art ? (
    <HeroStage
      testID="trophy-sheet-hero"
      source={art}
      size="hero"
      glow="quiet"
      hue={RARITY_GLOW[a.rarity]}
      idle="none"
      accessibilityLabel={`${title} trophy`}
    />
  ) : (
    <View style={styles.lockedHero} testID="trophy-sheet-hero">
      <TrophyArt source={art} earned={false} rarity={a.rarity} size={scale(160)} testID="trophy-sheet-silhouette" />
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={meta} hero={hero} testID="trophy-sheet">
      <View style={styles.sheetBody}>
        <Text style={styles.description}>
          {hidden ? 'Complete hidden requirements to unlock this secret achievement.' : a.description}
        </Text>
        {a.nextTitle && !hidden ? <Text style={styles.meta}>Next: {a.nextTitle}</Text> : null}

        {count ? (
          <NumberHero
            size="medium"
            label="Progress"
            value={count.current}
            format={(n) => `${formatCount(n)} / ${formatCount(count.goal)}`}
            accessibilityLabel={`Progress ${formatCount(count.current)} of ${formatCount(count.goal)}`}
            testID="trophy-sheet-progress"
          />
        ) : (
          <NumberHero
            size="medium"
            label="Progress"
            value={Math.min(100, Math.round(a.progress * 100))}
            format={(n) => `${Math.round(n)}%`}
            testID="trophy-sheet-progress"
          />
        )}

        {a.goldReward > 0 ? (
          <View style={styles.reward}>
            <Gem size={scale(14)} color={colors.dark.textSecondary} />
            <Text style={styles.rewardText}>{a.goldReward} gems</Text>
          </View>
        ) : null}

        {a.claimed ? (
          <Text style={styles.meta}>
            {unlock
              ? `Unlocked at age ${unlock.age} (${unlock.year})${unlock.money > 0 ? ` with $${unlock.money.toLocaleString('en-US')}` : ''}`
              : 'Claimed'}
          </Text>
        ) : claimable ? (
          <Button
            label="Claim reward"
            emphasis="primary"
            fullWidth
            testID="trophy-sheet-claim"
            onPress={() => {
              try {
                if (onClaim) onClaim(a.id, a.goldReward);
              } catch {
                // Achievement claim failed silently (as the list card did).
              }
            }}
          />
        ) : (
          <View style={styles.lockedRow}>
            <Lock size={scale(12)} color={colors.dark.textSecondary} />
            <Text style={styles.meta}>Not earned yet</Text>
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  art: { alignItems: 'center', justifyContent: 'center' },
  silhouette: { tintColor: elevation.e2.fill, opacity: SILHOUETTE_OPACITY },
  tile: { alignItems: 'center', gap: rhythm.micro },
  well: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.sm,
    borderRadius: radius.control,
    backgroundColor: elevation.inset.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: elevation.inset.border ?? colors.dark.border,
  },
  tileTitle: { ...tier4, color: colors.dark.text, textAlign: 'center' },
  tileClaim: { ...tier4, color: accent.brandText, textAlign: 'center' },
  lockedHero: { alignItems: 'center', justifyContent: 'center', paddingVertical: responsiveSpacing.lg },
  sheetBody: { gap: rhythm.tight, paddingTop: rhythm.tight },
  description: { ...tier3, color: colors.dark.text },
  meta: { ...tier4, color: colors.dark.textSecondary },
  reward: { flexDirection: 'row', alignItems: 'center', gap: rhythm.micro },
  rewardText: { ...kicker, textTransform: 'none', letterSpacing: 0, color: colors.dark.textSecondary },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: rhythm.micro },
});
