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
 * `previewed` is press-to-preview (S1 N5): while the player presses in on an
 * event choice that will touch this vital, the ring sits on a `glow.active`
 * halo in its own identity hue (the `Glow` primitive, one SVG node, no loop).
 * The glow is the colour signal; the choice's own effect line says it in
 * words (SYSTEM 5.5 rule 2).
 *
 * `flashSeq` is the one-shot flash (Immersive 2, IM1-02): a refusal for want
 * of this vital, or a week that left it newly critical, lights a
 * `glow.critical` halo that rises and falls once over `RING_FLASH_MS` (native
 * driver, opacity only). Each new sequence number plays it once more; no loop.
 * Reduce Motion: the halo shows at full strength for the flash and goes.
 *
 * Why not `components/ui/ProgressRing`: that primitive runs its OWN 700 ms
 * timing with a literal curve on every value change, so the HUD's token
 * timing could never reach the arc it draws. It also scales `size` a second
 * time (the HUD passed `scale(40)` into a prop it `scale()`s again).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Glow from '@/components/stage/Glow';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { RING_FLASH_MS } from '@/utils/ringPreview';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The halo's diameter as a multiple of the ring's: it peaks just outside the stroke. */
const PREVIEW_GLOW_SCALE = 1.6;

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
  /** Press-to-preview: show the `glow.active` halo while true. No loop. */
  previewed?: boolean;
  /** One-shot critical flash: a new number plays it once; null = no flash. */
  flashSeq?: number | null;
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
  previewed = false,
  flashSeq = null,
}: HudVitalRingProps) {
  const reduced = useReducedMotion();
  const flashOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    flashOpacity.stopAnimation();
    if (flashSeq === null) {
      flashOpacity.setValue(0);
      return undefined;
    }
    if (reduced) {
      flashOpacity.setValue(1);
      return undefined;
    }
    flashOpacity.setValue(0);
    const once = Animated.sequence([
      Animated.timing(flashOpacity, { toValue: 1, duration: RING_FLASH_MS / 2, useNativeDriver: true }),
      Animated.timing(flashOpacity, { toValue: 0, duration: RING_FLASH_MS / 2, useNativeDriver: true }),
    ]);
    once.start();
    return () => once.stop();
  }, [flashSeq, reduced, flashOpacity]);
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
      {previewed ? (
        <Glow
          testID={testID ? `${testID}-preview` : undefined}
          size={size * PREVIEW_GLOW_SCALE}
          hue={color}
          shape="ring"
          intensity="active"
          style={{ position: 'absolute', top: (size - size * PREVIEW_GLOW_SCALE) / 2, left: (size - size * PREVIEW_GLOW_SCALE) / 2 }}
        />
      ) : null}
      {flashSeq !== null ? (
        <Animated.View
          testID={testID ? `${testID}-flash` : undefined}
          pointerEvents="none"
          style={{ position: 'absolute', top: (size - size * PREVIEW_GLOW_SCALE) / 2, left: (size - size * PREVIEW_GLOW_SCALE) / 2, opacity: flashOpacity }}
        >
          <Glow size={size * PREVIEW_GLOW_SCALE} hue={color} shape="ring" intensity="critical" />
        </Animated.View>
      ) : null}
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
