/**
 * StoreObjectThumb - a product's studio-night object in a square box, stacked
 * 1-6 times for a bigger pack (immersive Stage 9, S2 G1).
 *
 * One copy fills the box. More copies sit in a pyramid (bottom row of up to
 * three, then two, then one), each smaller, so "more gems" reads as a bigger
 * pile of the same gem rather than a different picture with a number painted
 * on it. The count itself is UI type beside the thumb (the caller's job).
 *
 * Static: no glow, no loop. Decorative to screen readers (the row's text says
 * what the product is). Android: `resizeMethod="resize"` so a 512 px bake is
 * decoded at the box size, and `fadeDuration={0}` (HeroStage's rules).
 */
import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { scale } from '@/utils/scaling';
import { STORE_ART_MAX_COUNT, type StoreArt } from './storeArt';

export const STORE_THUMB_SIZE = scale(56);

/** Rows of the pile, bottom first: 1 -> [1], 4 -> [3, 1], 6 -> [3, 2, 1]. */
export function pileRows(count: number): number[] {
  const n = Math.max(1, Math.min(STORE_ART_MAX_COUNT, Math.round(count)));
  if (n === 1) return [1];
  if (n === 2) return [2];
  if (n === 3) return [2, 1];
  if (n === 4) return [3, 1];
  if (n === 5) return [3, 2];
  return [3, 2, 1];
}

interface Props {
  art: StoreArt;
  /** Box edge in pt. Default `STORE_THUMB_SIZE`. */
  size?: number;
  /** Dim the object (an owned or used product). */
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function StoreObjectThumb({ art, size = STORE_THUMB_SIZE, dimmed = false, style, testID }: Props) {
  const source = studioNightArt[art.key].base;
  const rows = pileRows(art.count);
  const widest = Math.max(...rows);
  // Each copy is a share of the box; copies overlap by a third so the pile reads as one heap.
  const unit = rows.length === 1 && widest === 1 ? size : size / (widest * 0.72 + 0.28);
  const step = unit * 0.72;
  const rise = unit * 0.42;

  return (
    <View
      testID={testID}
      style={[styles.box, { width: size, height: size, opacity: dimmed ? 0.5 : 1 }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {rows.map((countInRow, rowIndex) => {
        const rowWidth = unit + step * (countInRow - 1);
        const left0 = (size - rowWidth) / 2;
        const bottom = rowIndex * rise;
        return Array.from({ length: countInRow }, (_, i) => (
          <Image
            key={`${rowIndex}-${i}`}
            source={source}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            style={[styles.copy, { width: unit, height: unit, left: left0 + step * i, bottom }]}
          />
        ));
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'relative' },
  copy: { position: 'absolute' },
});
