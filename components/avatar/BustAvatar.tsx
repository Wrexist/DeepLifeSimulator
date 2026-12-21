/**
 * The avatar as a sculpted bust (owner decision 2026-12-20, `lib/avatar/bust.ts`).
 *
 * One image per bust, drawn two ways:
 *
 *   figure  the whole bust, free-standing like a collectible: no plinth
 *           under it anywhere (owner screenshot 2026-12-20, the bust read as
 *           sunk into a stone disc). The image fills the avatar box; every
 *           bust is normalised so its base sits on the same line near the
 *           box's bottom, so a stage puts the box's bottom on its ground line.
 *           A soft contact shadow is drawn under the base, a little past the
 *           box, so it is never clipped by it. No glow, just the shadow.
 *   disc    the head cropped into a circle (or a rounded square) for lists,
 *           cards and chips: the same image scaled so its measured head circle
 *           (`BustAsset.head`) fills the disc.
 *
 * Static on purpose: there is no blink or breath on a finished picture, so
 * `alive` does nothing here and Reduce Motion has nothing to reduce.
 */
import React, { useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '@/lib/config/theme';
import { bustKeyFor } from '@/lib/avatar/bust';
import type { AvatarConfig, AvatarSex } from '@/lib/avatar/types';
import { BUST_ART, type BustAsset } from './bustArt';

/** The shipped bust closest to a face at an age, or undefined while the set lacks it. */
export function bustFor(config: AvatarConfig, age: number, sex: AvatarSex): BustAsset | undefined {
  return BUST_ART[bustKeyFor(config, age, sex)];
}

/** The contact shadow under a standing bust, in fractions of the box (mirrored by scripts/art/bust-contact.py). */
export const BUST_SHADOW = { cy: 0.975, rx: 0.42, ry: 0.05, opacity: 0.7 } as const;

export interface BustAvatarProps {
  bust: BustAsset;
  /** Box width and height in px. */
  size: number;
  /** `figure` stands free on its contact shadow; `disc` crops the head. */
  mode: 'figure' | 'disc';
  /** Disc only: the matte surface behind the head. */
  backdrop?: boolean;
  /** Disc only: a circle; otherwise a rounded square. */
  circular?: boolean;
  testID?: string;
}

function Shadow({ size }: { size: number }) {
  const id = `bs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const rx = BUST_SHADOW.rx * size;
  const ry = BUST_SHADOW.ry * size;
  const height = ry * 2 + 2;
  return (
    <View pointerEvents="none" style={[styles.shadow, { top: BUST_SHADOW.cy * size - height / 2, width: size, height }]}>
      <Svg width={size} height={height}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#07040A" stopOpacity={BUST_SHADOW.opacity} />
            <Stop offset="0.6" stopColor="#07040A" stopOpacity={BUST_SHADOW.opacity * 0.5} />
            <Stop offset="1" stopColor="#07040A" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={size / 2} cy={height / 2} rx={rx} ry={ry} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

function BustAvatarImpl({ bust, size, mode, backdrop = true, circular = true, testID }: BustAvatarProps) {
  if (mode === 'figure') {
    return (
      <View style={{ width: size, height: size }} testID={testID ?? 'bust-avatar-figure'}>
        <Shadow size={size} />
        <Image source={bust.source} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
    );
  }
  // Scale the bust so the head circle's diameter is the disc's, then move
  // the head's centre onto the disc's centre.
  const drawn = size / (2 * bust.head.r);
  return (
    <View
      testID={testID ?? 'bust-avatar-disc'}
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: circular ? size / 2 : size / 5,
          backgroundColor: backdrop ? colors.dark.surfaceElevated : 'transparent',
        },
      ]}
    >
      <Image
        source={bust.source}
        style={{
          position: 'absolute',
          width: drawn,
          height: drawn,
          left: size / 2 - bust.head.cx * drawn,
          top: size / 2 - bust.head.cy * drawn,
        }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', left: 0 },
  disc: { overflow: 'hidden' },
});

const BustAvatar = React.memo(BustAvatarImpl);
BustAvatar.displayName = 'BustAvatar';

export default BustAvatar;
