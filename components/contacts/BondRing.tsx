/**
 * BondRing - the bond as a small ring on a Contacts row (audit/S3.md §A2).
 *
 * ~28 pt, one stroke in the colour `bondRingColor` picks (brand by default,
 * `dangerText` estranged, amber overdue), with the ladder word UNDER it. No
 * number inside: at 28 pt a number is unreadable, and the word is the meaning.
 * The score is in the accessibility value.
 *
 * The catch-up sweep: when `value` changes the arc sweeps from the old value to
 * the new one over `duration.reveal`. The arc is an SVG stroke, which the
 * native driver cannot animate, so it is animated through STATE on a capped
 * frame clock (`COUNT_UP_FRAME_MS`, the NumberHero count-up cadence) rather
 * than a JS-driven `Animated` value. Reduce Motion: the arc snaps.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { duration, easing } from '@/lib/config/motion';
import { COUNT_UP_FRAME_MS } from '@/components/ui/NumberHero';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { fontScale, scale } from '@/utils/scaling';

export const BOND_RING_SIZE = 28;

export interface BondRingProps {
  /** 0-100. */
  value: number;
  /** From `bondRingColor`. */
  color: string;
  /** The ladder word printed under the ring ("close"). */
  word: string;
  /** The word's colour. Default muted; `dangerText` for estranged. */
  wordColor?: string;
  /** Start of the sweep on mount (a catch-up remounted by the list). Default: `value`. */
  from?: number;
  accessibilityLabel?: string;
  testID?: string;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

export default function BondRing({ value, color, word, wordColor, from, accessibilityLabel, testID }: BondRingProps) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const target = clamp(value);
  const [shown, setShown] = useState(() => (reduced ? target : clamp(from ?? target)));
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    const start = shownRef.current;
    // Only a catch-up (`from` passed) sweeps; every other change snaps, so a
    // week of decay does not animate every ring on screen (Stage 7C review S2).
    if (reduced || start === target || from === undefined) {
      setShown(target);
      return;
    }
    const began = Date.now();
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - began) / duration.reveal);
      setShown(start + (target - start) * easing.emphasized(t));
      if (t >= 1) clearInterval(id);
    }, COUNT_UP_FRAME_MS);
    // A cancelled sweep lands on its target.
    return () => {
      clearInterval(id);
      setShown(target);
    };
  }, [target, reduced, from]);

  const D = scale(BOND_RING_SIZE);
  const stroke = scale(3);
  const c = D / 2;
  const r = c - stroke / 2;
  const circumference = 2 * Math.PI * r;
  return (
    <View
      style={styles.root}
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? `Bond ${word}`}
      accessibilityValue={{ now: Math.round(target), min: 0, max: 100 }}
    >
      <Svg width={D} height={D} testID={testID ? `${testID}-svg` : undefined}>
        <Circle cx={c} cy={c} r={r} stroke={theme.surfaceElevated} strokeWidth={stroke} fill="none" />
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - shown / 100)}
          transform={`rotate(-90 ${c} ${c})`}
          testID={testID ? `${testID}-arc` : undefined}
        />
      </Svg>
      <Text style={[styles.word, { color: wordColor ?? theme.textMuted }]} numberOfLines={1}>
        {word}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', minWidth: scale(56) },
  word: { marginTop: scale(2), fontSize: fontScale(11), fontWeight: '600' },
});
