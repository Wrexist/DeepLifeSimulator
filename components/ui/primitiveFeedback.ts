/**
 * Shared press motion and cue haptics for the Stage 2 chrome primitives
 * (`Button`, `DepthCard`, `Sheet`). Internal to `components/ui/`.
 *
 * Why not `MotionPressable`: it hard-codes 0.975 / 140 ms. The primitives use
 * the `press` cue from `lib/config/motion.ts` (`PRESS_SCALE` 0.97 over
 * `duration.press` on `easing.standard`), so the token is the one source.
 *
 * Why only the haptic half of a cue: the `cue()` runner over haptics + sound
 * is Stage 4 (see the note on `cues` in motion.ts). Until it lands, the
 * primitives fire the cue's HAPTIC from the table and leave sound alone, so a
 * cue's sound is not played twice once the runner exists.
 */
import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';
import { PRESS_SCALE, cues, duration, easing, type CueEvent } from '@/lib/config/motion';
import { haptic } from '@/utils/haptics';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { touchTargets } from '@/utils/scaling';

/**
 * The 44 pt floor every interactive primitive meets from its OWN box (SYSTEM
 * §5.5 rule 4: no hitSlop dependence). `touchTargets.minimum` is `scale(44)`,
 * which shrinks on a narrow phone; the floor keeps it at 44.
 */
export const MIN_TARGET = Math.max(44, touchTargets.minimum);

/** Fire the haptic the cue map assigns to `event`, if any. Never throws. */
export function fireCueHaptic(event: CueEvent | undefined): void {
  if (!event) return;
  const kind = cues[event]?.haptic;
  if (!kind) return;
  try {
    haptic[kind]();
  } catch {
    // Feedback must never break a press.
  }
}

/**
 * Scale-on-press per the `press` cue. Native driver, transform only. Reduce
 * Motion (or `disabled`) holds the scale at 1, the cue map's instant path.
 */
export function usePressMotion(disabled = false) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = useCallback(
    (toValue: number) => {
      scale.stopAnimation();
      if (reduced || disabled) {
        scale.setValue(1);
        return;
      }
      Animated.timing(scale, {
        toValue,
        duration: duration.press,
        easing: easing.standard,
        useNativeDriver: true,
      }).start();
    },
    [scale, reduced, disabled],
  );

  const onPressIn = useCallback(() => animateTo(PRESS_SCALE), [animateTo]);
  const onPressOut = useCallback(() => animateTo(1), [animateTo]);

  return { scale, onPressIn, onPressOut, reduced } as const;
}
