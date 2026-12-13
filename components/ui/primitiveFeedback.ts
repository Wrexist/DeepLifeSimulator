/**
 * Shared press motion and cue haptics for the Stage 2 chrome primitives
 * (`Button`, `DepthCard`, `Sheet`). Internal to `components/ui/`.
 *
 * Why not `MotionPressable`: it hard-codes 0.975 / 140 ms. The primitives use
 * the `press` cue from `lib/config/motion.ts` (`PRESS_SCALE` 0.97 over
 * `duration.press` on `easing.standard`), so the token is the one source.
 *
 * Why only the haptic half of a cue: a primary press is felt, not heard
 * (routine taps are silent, owner rule). The haptic goes through `cue()` with
 * its sound off, so the de-dupe and the settings switches apply (IM1-03).
 *
 * `armedPress` runs the press handler with the control ARMED as the refuse
 * target (IM1-02, `utils/refuse.ts`): if the action it starts is refused, the
 * control shakes. Press-in never arms, so a press that becomes a scroll
 * cannot be shaken by a refusal raised elsewhere.
 */
import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';
import { PRESS_SCALE, cues, duration, easing, type CueEvent } from '@/lib/config/motion';
import { cue } from '@/utils/cue';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useRefuseShake } from '@/hooks/useRefuseShake';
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
  if (!cues[event]?.haptic) return;
  try {
    // Its own de-dupe key: the press half must never swallow the full cue
    // the action fires next (a sheet's commit cue with its sound).
    cue(event, { soundEnabled: false, key: 'primitive-press' });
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

  const { offset: shake, armedPress } = useRefuseShake();
  const onPressIn = useCallback(() => animateTo(PRESS_SCALE), [animateTo]);
  const onPressOut = useCallback(() => animateTo(1), [animateTo]);

  return { scale, shake, onPressIn, onPressOut, armedPress, reduced } as const;
}
