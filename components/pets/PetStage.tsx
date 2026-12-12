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
 */
import React, { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PawPrint } from 'lucide-react-native';
import { uiPalette } from '@/lib/config/theme';
import { PETS_ART } from '@/lib/content/lifeArtAssets';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';

/** The portrait's height as a share of the art box, and where its base sits. */
const PORTRAIT_SHARE = 0.56;
/** The plinth bake's top face is ~45-55% down its canvas: the portrait stands on it. */
const FEET_FROM_BOTTOM = 0.42;

export function petArtSource(breedId: string) {
  return Object.prototype.hasOwnProperty.call(PETS_ART, breedId) ? PETS_ART[breedId] : undefined;
}

/** A round crop of the breed painting. Decorative: the caption names the pet. */
export function PetPortrait({ breedId, size, testID }: { breedId: string; size: number; testID?: string }) {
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
}: PetStageProps) {
  const box = STAGE_HEIGHT[size];
  const portrait = Math.round(box * PORTRAIT_SHARE);
  return (
    <HeroStage
      source={studioNightArt.plinth.base}
      size={size}
      hue={hue}
      glow={size === 'card' ? 'none' : undefined}
      idle={idle ?? (size === 'hero' ? 'drift' : 'none')}
      header={header}
      accessibilityLabel={accessibilityLabel}
      style={style}
      testID={testID}
    >
      <View pointerEvents="none" style={[styles.slot, { bottom: box * FEET_FROM_BOTTOM }]}>
        <PetPortrait breedId={breedId} size={portrait} testID={testID ? `${testID}-pet` : undefined} />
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
