/**
 * LegacyPassRoad - the Legacy Pass as a road of reward objects (immersive
 * Stage 9, audit S2 §5 G3).
 *
 * One horizontal scroller, one column per tier: the tier number, the free
 * reward on top, the premium reward below it inside a quiet gold hairline rim
 * (`accent.gold`, the premium-tier token; no fill, no gradient). Each reward
 * is a small studio-night object (`rewardArt.ts`) with its amount as UI text
 * under it:
 *
 *   claimed    lit: full opacity, the object's glow part on (GlowMask)
 *   claimable  a selected DepthCard and a tonal "Claim" button that calls the
 *              caller's EXISTING claim handler with (track, tier)
 *   locked     the object unlit at 45% opacity, no padlock (a slate-tinted
 *              silhouette read as an indistinct blob at 52 pt on the dark road)
 *
 * A premium reward the player has reached without the premium track reads as
 * locked: the upsell row under the road says how to unlock it.
 *
 * Presentation only. Which tiers are claimed, reached or premium comes in as
 * props; this file decides nothing about rewards.
 *
 * On open the road scrolls so the current tier's column is centred, animated
 * unless Reduce Motion is on. It scrolls once per mount (the modal unmounts on
 * close), so a claim does not yank the road back.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import GlowMask from '@/components/stage/GlowMask';
import { useTheme } from '@/hooks/useTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { accent, withAlpha } from '@/lib/config/theme';
import { radius } from '@/lib/config/depth';
import { tier4, textCapProps } from '@/lib/config/hierarchy';
import { scale, responsiveSpacing } from '@/utils/scaling';
import { getLegacyPassReward, type LegacyPassTrack } from '@/lib/legacyPass/legacyPass';
import { legacyRewardArt } from './rewardArt';

export type LegacyRewardState = 'claimed' | 'claimable' | 'locked';

/** Column width and the gap between columns, in pt. */
export const ROAD_COLUMN_WIDTH = scale(88);
export const ROAD_COLUMN_GAP = scale(8);
const THUMB = scale(52);
/** A locked object is shown unlit and faded (G3: mask off, about half opacity). */
export const LOCKED_OPACITY = 0.45;

/** Where the road scrolls so `tier`'s column sits in the middle of the viewport. */
export function roadScrollX(tier: number, viewportWidth: number): number {
  const index = Math.max(0, tier - 1);
  const stride = ROAD_COLUMN_WIDTH + ROAD_COLUMN_GAP;
  return Math.max(0, index * stride - (viewportWidth - ROAD_COLUMN_WIDTH) / 2);
}

/** The display state of one reward. Mirrors the claim engine's own gates. */
export function legacyRewardState(args: {
  tier: number;
  currentTier: number;
  claimed: boolean;
  premiumLocked: boolean;
}): LegacyRewardState {
  if (args.claimed) return 'claimed';
  if (args.currentTier >= args.tier && !args.premiumLocked) return 'claimable';
  return 'locked';
}

interface Props {
  maxTier: number;
  currentTier: number;
  claimedFree: ReadonlySet<number>;
  claimedPremium: ReadonlySet<number>;
  premiumOwned: boolean;
  onClaim: (track: LegacyPassTrack, tier: number) => void;
}

export default function LegacyPassRoad({
  maxTier,
  currentTier,
  claimedFree,
  claimedPremium,
  premiumOwned,
  onClaim,
}: Props) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const scrolled = useRef(false);
  const [viewport, setViewport] = useState(0);

  useEffect(() => {
    if (scrolled.current || viewport <= 0) return;
    scrolled.current = true;
    scrollRef.current?.scrollTo?.({ x: roadScrollX(currentTier, viewport), animated: !reducedMotion });
  }, [viewport, currentTier, reducedMotion]);

  const onLayout = (e: LayoutChangeEvent) => setViewport(e.nativeEvent.layout.width);

  const renderReward = (track: LegacyPassTrack, tier: number) => {
    const reward = getLegacyPassReward(track, tier);
    if (!reward) return <View style={styles.cell} />;
    const state = legacyRewardState({
      tier,
      currentTier,
      claimed: (track === 'free' ? claimedFree : claimedPremium).has(tier),
      premiumLocked: track === 'premium' && !premiumOwned,
    });
    const art = legacyRewardArt(reward);
    const label = `${track} tier ${tier}: ${reward.label}, ${state}`;
    const testID = `legacy-road-${track}-${tier}`;

    const thumb =
      state === 'locked' ? (
        <Image
          testID={`${testID}-locked`}
          source={art.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          style={[styles.thumb, { opacity: LOCKED_OPACITY }]}
        />
      ) : (
        <GlowMask
          testID={`${testID}-art`}
          base={art.base}
          parts={art.part ? [{ part: art.part.name, source: art.part.source, active: state === 'claimed' }] : []}
          transition="instant"
          style={styles.thumb}
        />
      );

    const caption = (
      <Text
        style={[styles.caption, { color: state === 'locked' ? theme.textMuted : theme.text }]}
        numberOfLines={2}
        {...textCapProps.chrome}
      >
        {reward.label}
      </Text>
    );

    if (state === 'claimable') {
      return (
        <DepthCard selected padding="compact" style={styles.cell} testID={testID}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.cellBody}>
            {thumb}
            {caption}
          </View>
          <Button
            label="Claim"
            emphasis="secondary"
            onPress={() => onClaim(track, tier)}
            accessibilityLabel={label}
            testID={`${testID}-claim`}
            fullWidth
            cue={null}
          />
        </DepthCard>
      );
    }

    return (
      <View style={[styles.cell, styles.plainCell]} testID={testID} accessible accessibilityLabel={label}>
        {thumb}
        {caption}
      </View>
    );
  };

  const tiers = Array.from({ length: maxTier }, (_, i) => i + 1);

  return (
    <View style={styles.wrap}>
      <View style={styles.gutter}>
        <View style={styles.tierRowSpacer} />
        <Text style={[styles.trackLabel, { color: theme.textSecondary }]} {...textCapProps.chrome}>Free</Text>
        <Text style={[styles.trackLabel, styles.premiumTrackLabel, { color: theme.textSecondary }]} {...textCapProps.chrome}>
          Premium
        </Text>
      </View>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={onLayout}
        contentContainerStyle={styles.road}
        testID="legacy-road"
      >
        {tiers.map((tier) => {
          const current = tier === Math.max(1, currentTier);
          return (
            <View key={tier} style={styles.column} testID={`legacy-road-column-${tier}`}>
              <Text
                style={[styles.tierNumber, { color: current ? accent.brandText : theme.textMuted }]}
                {...textCapProps.chrome}
              >
                {tier}
              </Text>
              {renderReward('free', tier)}
              <View style={[styles.premiumRim, { borderColor: withAlpha(accent.gold, 0.4) }]} testID={`legacy-road-premium-rim-${tier}`}>
                {renderReward('premium', tier)}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const CELL_HEIGHT = scale(150);
const TIER_ROW = scale(20);

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row' },
  gutter: { width: scale(56), marginRight: responsiveSpacing.xs },
  tierRowSpacer: { height: TIER_ROW + responsiveSpacing.xs },
  trackLabel: { ...tier4, height: CELL_HEIGHT, paddingTop: responsiveSpacing.sm },
  premiumTrackLabel: { marginTop: responsiveSpacing.sm },
  road: { gap: ROAD_COLUMN_GAP, paddingRight: responsiveSpacing.md },
  column: { width: ROAD_COLUMN_WIDTH, gap: responsiveSpacing.sm },
  tierNumber: { ...tier4, height: TIER_ROW, textAlign: 'left', fontVariant: ['tabular-nums'] },
  cell: { height: CELL_HEIGHT, justifyContent: 'space-between' },
  plainCell: { paddingVertical: responsiveSpacing.sm },
  cellBody: { alignItems: 'flex-start', gap: responsiveSpacing.xs },
  thumb: { width: THUMB, height: THUMB },
  caption: { ...tier4 },
  premiumRim: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    paddingHorizontal: responsiveSpacing.xs,
  },
});
