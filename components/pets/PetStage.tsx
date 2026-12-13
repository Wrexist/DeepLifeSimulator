/**
 * PetStage - a companion standing on the round slate plinth (audit/S3.md §A9).
 *
 * Built on `HeroStage`: the plinth is the stage's art (so the idle drift and
 * the pool belong to the primitive, gated by `useAmbientActive` inside it),
 * and the pet's portrait stands on the plinth's top face in the overlay slot.
 * The caption (name, breed, age) goes in the `header` slot, which sits ABOVE
 * the art box in flow: no text over art.
 *
 * The pet art is the current 256 px catalogue paintings, which are opaque
 * navy squares, so the portrait is a round crop on `uiPalette.artCanvas`
 * (the paintings' own background) rather than a cut-out. Transparent
 * regenerations (S3 ASSETS phase 2) would let the pet itself be the art.
 *
 *   size="hero"  the Pets tab top: the identity pool, drift on (one stage).
 *   size="card"  the breed cards: a mini plinth, NO pool (S3 §1.6: glow
 *                belongs to the top stage only), no drift.
 *
 * Touch (IM1-10): with `interactive`, a tap on the pet is a 6 pt hop and a `select` cue. No stat changes, no cooldown: it is
 * presentation only. A `reaction` (Feed / Play / Vet succeeded) plays the
 * same way: `hop` for play, `settle` (a small dip in scale) for feed and vet.
 * Both are native-driver transforms; Reduce Motion: no movement, the tap's
 * haptic stays.
 *
 * Mood (IM2 W7): the paintings are one happy portrait per breed and there is
 * no alternate art, so a pet in trouble (critical, sick or fullness under 20)
 * must not stand there grinning at full brightness. `mood="low"` puts the
 * lights down on the pet: a navy scrim over the portrait and a slightly
 * smaller stance. No new art, no colour filter (RN has no cross-platform
 * desaturate), and the scrim is static, so it costs no loop.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PawPrint } from 'lucide-react-native';
import { uiPalette, withAlpha } from '@/lib/config/theme';
import { duration } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cue } from '@/utils/cue';
import { scale } from '@/utils/scaling';
import { PETS_ART } from '@/lib/content/lifeArtAssets';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';

/** The portrait's height as a share of the art box, and where its base sits. */
const PORTRAIT_SHARE = 0.56;
/** The plinth bake's top face is ~45-55% down its canvas: the portrait stands on it. */
const FEET_FROM_BOTTOM = 0.42;
/** IM1-10: the hop height and the settle dip. */
export const PET_HOP = scale(6);
export const PET_SETTLE_SCALE = 0.95;
/** IM2 W7: how far the lights go down on a pet in trouble, and its stance. */
export const PET_LOW_SCRIM = 0.55;
const PET_LOW_SCALE = 0.94;

export type PetMood = 'ok' | 'low';
export type PetReactionKind = 'hop' | 'settle';
/** One reaction request; a new `nonce` plays it again. */
export interface PetReaction {
  kind: PetReactionKind;
  nonce: number;
}

export function petArtSource(breedId: string) {
  return Object.prototype.hasOwnProperty.call(PETS_ART, breedId) ? PETS_ART[breedId] : undefined;
}

/** A round crop of the breed painting. Decorative: the caption names the pet. */
export function PetPortrait({ breedId, size, testID, mood = 'ok' }: { breedId: string; size: number; testID?: string; mood?: PetMood }) {
  const source = petArtSource(breedId);
  const [failed, setFailed] = useState(false);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.portrait, { width: size, height: size, borderRadius: size / 2 }]}
    >
      {source && !failed ? (
        <Image
          source={source}
          style={styles.fill}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <PawPrint size={Math.round(size * 0.4)} color={uiPalette.muted} />
      )}
      {mood === 'low' ? (
        <View
          pointerEvents="none"
          testID={testID ? `${testID}-low` : undefined}
          style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(uiPalette.navy, PET_LOW_SCRIM) }]}
        />
      ) : null}
    </View>
  );
}

export interface PetStageProps {
  breedId: string;
  size?: 'hero' | 'card';
  /** The pool hue (`appStageHue('pet')`). Ignored for `card`, which has no pool. */
  hue?: string;
  /** Default: drift for `hero`, none for `card`. A pager passes `none` for off-screen pages. */
  idle?: 'drift' | 'none';
  /** The caption above the art (name / breed / age). */
  header?: React.ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** IM1-10: a tap on the pet hops it. Hero stages only; breed cards stay still. */
  interactive?: boolean;
  /** IM2 W7: `low` when the pet is in trouble (dims it; see the header). */
  mood?: PetMood;
  /** IM1-10: a care action succeeded; plays once per new nonce. */
  reaction?: PetReaction | null;
  /** Called once a reaction has been taken (played, or skipped under Reduce Motion). */
  onReactionPlayed?: (nonce: number) => void;
}

/**
 * The hop / settle on the native driver. Returns the transform to apply and a
 * `play` function; Reduce Motion makes `play` a no-op.
 */
function usePetMotion() {
  const reduceMotion = useReducedMotion();
  const lift = useRef(new Animated.Value(0)).current;
  const dip = useRef(new Animated.Value(1)).current;
  const play = useCallback(
    (kind: PetReactionKind) => {
      if (reduceMotion) return;
      const half = duration.base / 2;
      if (kind === 'hop') {
        lift.stopAnimation();
        lift.setValue(0);
        Animated.sequence([
          Animated.timing(lift, { toValue: -PET_HOP, duration: half, useNativeDriver: true }),
          Animated.timing(lift, { toValue: 0, duration: half, useNativeDriver: true }),
        ]).start();
      } else {
        dip.stopAnimation();
        dip.setValue(1);
        Animated.sequence([
          Animated.timing(dip, { toValue: PET_SETTLE_SCALE, duration: half, useNativeDriver: true }),
          Animated.timing(dip, { toValue: 1, duration: half, useNativeDriver: true }),
        ]).start();
      }
    },
    [reduceMotion, lift, dip],
  );
  return { lift, dip, play };
}

export default function PetStage({
  breedId,
  size = 'hero',
  hue,
  idle,
  header,
  accessibilityLabel,
  style,
  testID,
  interactive = false,
  mood = 'ok',
  reaction,
  onReactionPlayed,
}: PetStageProps) {
  const box = STAGE_HEIGHT[size];
  const portrait = Math.round(box * PORTRAIT_SHARE);
  const { lift, dip, play } = usePetMotion();

  // A reaction plays once per nonce, including when the stage mounts with one
  // waiting (the Vet tab has no pet on it, so a vet visit plays on return).
  const played = useRef<number | null>(null);
  useEffect(() => {
    if (!reaction || played.current === reaction.nonce) return;
    played.current = reaction.nonce;
    play(reaction.kind);
    onReactionPlayed?.(reaction.nonce);
  }, [reaction, play, onReactionPlayed]);

  const onTap = useCallback(() => {
    cue('select', { key: 'pet-tap' });
    play('hop');
  }, [play]);

  const stance = mood === 'low' ? PET_LOW_SCALE : 1;
  const figure = (
    <Animated.View style={{ transform: [{ translateY: lift }, { scale: dip }, { scale: stance }] }}>
      <PetPortrait breedId={breedId} size={portrait} mood={mood} testID={testID ? `${testID}-pet` : undefined} />
    </Animated.View>
  );
  return (
    <HeroStage
      source={studioNightArt.plinth.base}
      size={size}
      hue={hue}
      glow="none"
      idle={idle ?? (size === 'hero' ? 'drift' : 'none')}
      header={header}
      accessibilityLabel={accessibilityLabel}
      style={style}
      testID={testID}
    >
      <View pointerEvents={interactive ? 'box-none' : 'none'} style={[styles.slot, { bottom: box * FEET_FROM_BOTTOM }]}>
        {interactive ? (
          // Decorative tap: the stage is already labelled and the care buttons
          // are the real actions, so screen readers skip it.
          <Pressable /* press-exempt: world object, the pet answers the tap with its own reaction */
            onPress={onTap}
            accessible={false}
            importantForAccessibility="no"
            testID={testID ? `${testID}-tap` : undefined}
          >
            {figure}
          </Pressable>
        ) : (
          figure
        )}
      </View>
    </HeroStage>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  portrait: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: uiPalette.artCanvas,
  },
  fill: { width: '100%', height: '100%' },
});
