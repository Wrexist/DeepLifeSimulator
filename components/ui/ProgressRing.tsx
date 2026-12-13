import { responsiveSpacing as layoutSpace , fontScale, scale } from '@/utils/scaling';
import { uiPalette, accent as themeAccent, withAlpha, colors, duration, typography } from '@/lib/config/theme';
/**
 * ProgressRing - a premium circular-progress ring for long-running/ongoing
 * state (e.g. a career's promotion progress). React Native port of the classic
 * SVG-stroke progress ring, using react-native-svg + Animated (RN has no CSS
 * custom properties / conic-gradient / keyframes, so those become Animated
 * loops and react-native-svg primitives).
 *
 * Four stacked layers, back → front:
 *   1. a thin accent arc that orbits the ring continuously
 *   2. the ring: a faint full-circle track + the animated fill arc
 *   3. center content (children)
 *   4. a rounded "NN%" pill overlapping the ring's bottom edge
 *
 * The pulsing radial halo that used to sit behind the ring was removed in the
 * plain pass (2026-12): a glow behind a progress ring is decoration.
 *
 * All color is theme-driven via props (accent/track/surface/ink) with sensible
 * defaults, and the `state` prop flips accent → positive in one place. Honors
 * prefers-reduced-motion (no loops, snap the fill instead of sliding).
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientActive } from '@/hooks/useAmbientActive';



const AnimatedCircle = Animated.createAnimatedComponent(Circle);


export interface ProgressRingProps {
  /** 0–100 */
  value: number;
  /** Outer diameter in px (pre-scale). Default 92. */
  size?: number;
  /** Ring stroke width. Default ~7. */
  strokeWidth?: number;
  /** "active" uses --accent; "done" swaps everything to --positive. */
  state?: 'active' | 'done';
  /** Accent color for the active state (default: theme info blue). */
  accentColor?: string;
  /** Positive color for the done state (default: theme success green). */
  positiveColor?: string;
  /** Faint full-circle track color. */
  trackColor?: string;
  /** Solid surface the pill sits on (so it punches through the ring). */
  surfaceColor?: string;
  /** Pill border (hairline). */
  borderColor?: string;
  /** Pill text color. */
  inkColor?: string;
  /** Show the NN% pill (default true). */
  showPill?: boolean;
  /**
   * Ambient looping motion (orbiting sweep). Default true for a
   * standalone showpiece; pass false in dense lists so a dozen rings stay calm
   * (the fill still animates on value changes).
   */
  ambient?: boolean;
  /** Accessibility label for the progressbar. */
  label?: string;
  /** Centered content (icon / illustration). */
  children?: React.ReactNode;
  style?: ViewStyle;
}

export default function ProgressRing({
  value,
  size = 92,
  strokeWidth = 7,
  state = 'active',
  accentColor = themeAccent.info,
  positiveColor = themeAccent.success,
  trackColor = withAlpha(colors.palette.light400, 0.22),
  surfaceColor = uiPalette.navy,
  borderColor = withAlpha(colors.palette.white, 0.12),
  inkColor = uiPalette.paper,
  showPill = true,
  ambient = true,
  label,
  children,
  style,
}: ProgressRingProps) {
  const reduced = useReducedMotion();
  const motion = ambient && !reduced; // looping orbit only when both allow
  // The loops themselves also pause (at rest) off-screen and in background.
  const ambientActive = useAmbientActive();
  const looping = motion && ambientActive;
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const color = state === 'done' ? positiveColor : accentColor;

  const D = scale(size);
  const stroke = scale(strokeWidth);
  const c = D / 2;
  const r = c - stroke / 2 - scale(2);
  const circumference = 2 * Math.PI * r;

  // --- Fill arc: stroke-dashoffset math ---------------------------------
  // The fill circle draws its whole stroke over `circumference`; offsetting the
  // dash by circumference × (1 − value/100) hides the remainder, so the visible
  // stroke *is* the progress. Rotating −90° starts it at 12 o'clock, clockwise.
  const targetOffset = circumference * (1 - clamped / 100);
  const dashOffset = useRef(new Animated.Value(targetOffset)).current;

  useEffect(() => {
    if (reduced) {
      dashOffset.setValue(targetOffset); // snap, no slide
      return;
    }
    Animated.timing(dashOffset, {
      toValue: targetOffset,
      duration: duration.celebrate,
      easing: Easing.bezier(0.22, 1, 0.36, 1), // ease-out-back
      useNativeDriver: false, // SVG props can't use the native driver
    }).start();
  }, [targetOffset, reduced, dashOffset]);

  // --- Ambient motion (loops independently of progress) -----------------
  const spin = useRef(new Animated.Value(0)).current; // orbiting sweep

  useEffect(() => {
    if (!looping) return;
    const orbit = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }),
    );
    orbit.start();
    return () => { orbit.stop(); spin.setValue(0); };
  }, [looping, spin]);

  const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  // The orbiting sweep is a short bright arc (~12% of the circle) that spins.
  const sweepArc = circumference * 0.12;

  return (
    <View
      style={[{ width: D, height: D }, styles.root, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Progress'}
      accessibilityValue={{ now: Math.round(clamped), min: 0, max: 100 }}
    >
      {/* 1. Orbiting accent sweep */}
      {motion && (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spinDeg }] }]} pointerEvents="none">
          <Svg width={D} height={D}>
            <Circle
              cx={c}
              cy={c}
              r={r}
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
              opacity={0.55}
              strokeDasharray={`${sweepArc} ${circumference}`}
              transform={`rotate(-90 ${c} ${c})`}
            />
          </Svg>
        </Animated.View>
      )}

      {/* 2. Track + fill ring */}
      <Svg width={D} height={D} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Circle cx={c} cy={c} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={c}
          cy={c}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${c} ${c})`}
        />
      </Svg>

      {/* 3. Center content */}
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>

      {/* 4. NN% pill */}
      {showPill && (
        <View style={[styles.pill, { backgroundColor: surfaceColor, borderColor }]} pointerEvents="none">
          <Text style={[styles.pillValue, { color: inkColor }]}>{Math.round(clamped)}</Text>
          <Text style={[styles.pillPct, { color: inkColor }]}>%</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute',
    bottom: -scale(6),
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingHorizontal: layoutSpace.sm,
    paddingVertical: layoutSpace.xs,
    borderRadius: scale(999),
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillValue: {
    fontSize: fontScale(13),
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  pillPct: {
    fontSize: fontScale(9),
    fontWeight: typography.weight.bold,
    marginLeft: layoutSpace.xs,
  },
});
