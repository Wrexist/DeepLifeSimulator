/**
 * ConfettiBurst - the app's one confetti implementation.
 *
 * Lifted verbatim out of `work/PromotionCelebrationModal`, which had the only
 * copy, at the point a second celebration needed it. The behaviour there is
 * unchanged: same deterministic scatter, same durations, same transforms. Only
 * the colours, flake count and fall distance are parameters now.
 *
 * Two properties worth keeping if this is ever edited:
 *
 * - NATIVE-DRIVER ONLY. Every animated value drives `opacity` or `transform`,
 *   never layout, so the flakes run off the JS thread and keep moving while the
 *   celebration's own state updates land.
 * - NO `Math.random()`. The scatter is derived from the flake's index, so the
 *   layout is stable across re-renders and identical in tests and screenshots.
 *   A random scatter re-rolls on every parent render and makes the flakes jump.
 *
 * Callers are responsible for `useReducedMotion` - pass `play={false}` and
 * nothing mounts at all.
 *
 * `duration` (optional) compresses the whole burst into that many ms, stagger
 * included: the moment "motes" pass `MOTES.durationMs` (900, audit/S2.md
 * M-kit). Omitted, every flake keeps the promotion's original timing
 * (2.6-3.9 s fall, 0-330 ms stagger), so existing callers are unchanged.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing } from 'react-native';
import { scale, responsiveBorderRadius } from '@/utils/scaling';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

export const DEFAULT_CONFETTI_COLORS = ['#E8C15C', '#FDE9B0', '#7DD3A0', '#8AB4F8', '#F0F4FF'];

/** The original per-flake fall and stagger (the promotion's), in ms. */
const FALL_BASE_MS = 2600;
const FALL_STEP_MS = 420;
const STAGGER_STEP_MS = 55;
/** With a burst `duration`, the stagger takes at most this share of it. */
const BURST_STAGGER_SHARE = 0.25;

/**
 * One flake's `{ delay, fall }` in ms. Without `burstMs` it is the original
 * timing. With it, the stagger is spread over `BURST_STAGGER_SHARE` of the
 * burst and the fall fills the rest, so `delay + fall === burstMs` for every
 * flake: the burst is over at `burstMs`, no later.
 */
export function flakeTiming(index: number, burstMs?: number): { delay: number; fall: number } {
  if (burstMs === undefined || !Number.isFinite(burstMs) || burstMs <= 0) {
    return { delay: (index % 7) * STAGGER_STEP_MS, fall: FALL_BASE_MS + (index % 4) * FALL_STEP_MS };
  }
  const delay = Math.round(((index % 7) / 7) * burstMs * BURST_STAGGER_SHARE);
  return { delay, fall: burstMs - delay };
}

/** One confetti flake. Native-driver friendly: only transform + opacity. */
function Flake({
  index,
  play,
  colors,
  fallFraction,
  burstMs,
}: {
  index: number;
  play: boolean;
  colors: string[];
  fallFraction: number;
  burstMs?: number;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  // Deterministic per-index scatter - see the header.
  const spread = ((index * 37) % 100) / 100;
  const startX = spread * SCREEN_W;
  const drift = ((index % 5) - 2) * scale(26);
  const { delay, fall } = flakeTiming(index, burstMs);
  const size = scale(6 + (index % 3) * 3);
  const color = colors[index % colors.length];

  useEffect(() => {
    if (!play) return;
    progress.setValue(0);
    // motion-exempt: callers gate `play` on useReducedMotion (see the header).
    Animated.timing(progress, {
      toValue: 1,
      duration: fall,
      delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [play, progress, delay, fall]);

  if (!play) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -scale(40),
        left: startX,
        width: size,
        height: size * 1.6,
        borderRadius: responsiveBorderRadius.xs,
        backgroundColor: color,
        opacity: progress.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, SCREEN_H * fallFraction],
            }),
          },
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
          {
            rotate: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', `${540 + index * 30}deg`],
            }),
          },
        ],
      }}
    />
  );
}

export interface ConfettiBurstProps {
  /** Nothing mounts while false. Callers gate this on `useReducedMotion`. */
  play: boolean;
  count?: number;
  colors?: string[];
  /** How far down the screen a flake travels, as a fraction of screen height. */
  fallFraction?: number;
  /**
   * The whole burst in ms, stagger included (`MOTES.durationMs` for the moment
   * motes). Default: the original 2.6-3.9 s per-flake timing.
   */
  duration?: number;
}

function ConfettiBurst({
  play,
  count = 22,
  colors = DEFAULT_CONFETTI_COLORS,
  fallFraction = 0.72,
  duration,
}: ConfettiBurstProps) {
  if (!play) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Flake key={i} index={i} play={play} colors={colors} fallFraction={fallFraction} burstMs={duration} />
      ))}
    </>
  );
}

export default React.memo(ConfettiBurst);
