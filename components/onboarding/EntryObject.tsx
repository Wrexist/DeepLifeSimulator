/**
 * One onboarding object in a fixed box: lit, unlit or a silhouette (S1 O6).
 *
 * The perk rule "lit when earned": an earned perk shows its studio-night
 * object with the glow part on; a locked perk shows the SAME object as a
 * silhouette (the base tinted to the raised surface colour, mask off, no lock
 * disc), the shape `MomentSheet` and the achievements list already use for
 * something not yet earned. No new art: the silhouette is the base image.
 *
 * Decorative: the caller's row or button carries the words.
 */
import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/lib/config/theme';
import GlowMask from '@/components/stage/GlowMask';
import type { EntryArt } from './entryArt';

/**
 * The silhouette fill: the canvas' raised surface, so an unearned object reads
 * as a dark cut-out (the same token as `MomentSheet`'s `SILHOUETTE`, read here
 * directly so a list row does not import the moment sheet).
 */
export const ENTRY_SILHOUETTE = colors.dark.surfaceElevated;

export interface EntryObjectProps {
  art: EntryArt;
  /** Box edge in points (square). */
  size: number;
  /** Glow part on. Ignored for a silhouette. */
  lit?: boolean;
  /** Draw the unearned silhouette instead of the object. */
  silhouette?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function EntryObject({ art, size, lit = false, silhouette = false, style, testID }: EntryObjectProps) {
  const box = { width: size, height: size };
  return (
    <View
      testID={testID}
      style={[box, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {silhouette ? (
        <Image
          testID={testID ? `${testID}-silhouette` : undefined}
          source={art.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          style={[styles.fill, { tintColor: ENTRY_SILHOUETTE }]}
        />
      ) : art.glow ? (
        <GlowMask
          testID={testID ? `${testID}-mask` : undefined}
          base={art.base}
          parts={[{ part: art.glow.part, source: art.glow.source, active: lit }]}
          style={styles.fill}
        />
      ) : (
        <Image
          testID={testID ? `${testID}-art` : undefined}
          source={art.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          style={styles.fill}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
});
