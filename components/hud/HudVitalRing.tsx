/**
 * HudVitalRing - the 32 pt vital ring in the HUD's second row.
 *
 * HUD-only. It draws a track and a fill arc and nothing else: no halo, no
 * orbiting sweep, no percent pill (the number sits BESIDE the ring in the HUD,
 * S1 U1). It owns no animation of its own; the HUD passes the
 * `Animated.Value` it already eases over `duration.reveal` (or jumps under
 * Reduce Motion), so there is exactly one clock per vital and the timing lives
 * in one place (`TopStatsBar`).
 *
 * Why not `components/ui/ProgressRing`: that primitive runs its OWN 700 ms
 * timing with a literal curve on every value change, so the HUD's token
 * timing could never reach the arc it draws. It also scales `size` a second
 * time (the HUD passed `scale(40)` into a prop it `scale()`s again).
 */
import React, { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface HudVitalRingProps {
  /** The eased vital, 0-100. Driven by the HUD. */
  progress: Animated.Value;
  /** Outer diameter, already scaled. */
  size: number;
  /** Stroke width, already scaled. */
  strokeWidth: number;
  /** Identity hue of the vital (statIdentity). */
  color: string;
  trackColor: string;
  /** Centred glyph. */
  children?: React.ReactNode;
  testID?: string;
}

export default function HudVitalRing({
  progress,
  size,
  strokeWidth,
  color,
  trackColor,
  children,
  testID,
}: HudVitalRingProps) {
  const c = size / 2;
  const r = c - strokeWidth / 2;
  const circumference = 2 * Math.PI * r;
  // 0 -> the whole dash hidden, 100 -> none hidden. Clamped so an overshooting
  // or bad value can never draw a negative arc.
  const dashOffset = useMemo(
    () => progress.interpolate({
      inputRange: [0, 100],
      outputRange: [circumference, 0],
      extrapolate: 'clamp',
    }),
    [progress, circumference],
  );

  return (
    <View testID={testID} style={[styles.root, { width: size, height: size }]} pointerEvents="none">
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={c}
          cy={c}
          r={r}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${c} ${c})`}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
