/**
 * ObjectCrest - a shipped studio-night object at crest size (Immersive 2 W6).
 *
 * Replaces the emoji a card used to draw in its crest bubble. The object is
 * decorative (the card's title says the same thing in words), so it is hidden
 * from assistive tech. Light means state: `lit` draws the object at full
 * strength (the ambition is chosen, the challenge is live); unlit dims it, the
 * way an empty stage waits for its object. No glow, no motion.
 */
import React from 'react';
import { Image, StyleSheet, type StyleProp, type ImageStyle } from 'react-native';
import { scale } from '@/utils/scaling';
import { studioNightArt } from './studioNightArt';
import type { StudioNightObjectKey } from './objectCrests';

/** Opacity of an object that is not (yet) the player's. */
export const UNLIT_CREST_OPACITY = 0.55;

export interface ObjectCrestProps {
  art: StudioNightObjectKey;
  /** Side in points before `scale()`. Default 40, the IconBubble's size. */
  size?: number;
  lit?: boolean;
  style?: StyleProp<ImageStyle>;
  testID?: string;
}

export default function ObjectCrest({ art, size = 40, lit = true, style, testID }: ObjectCrestProps) {
  const side = scale(size);
  return (
    <Image
      source={studioNightArt[art].base}
      style={[styles.image, { width: side, height: side, opacity: lit ? 1 : UNLIT_CREST_OPACITY }, style]}
      resizeMode="contain"
      resizeMethod="resize"
      fadeDuration={0}
      accessible={false}
      importantForAccessibility="no"
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  image: { flexShrink: 0 },
});
