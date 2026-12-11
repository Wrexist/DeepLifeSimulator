import { useCallback } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cue, type CueEvent, type CueMotion, type CueOptions } from '@/utils/cue';

/**
 * `cue()` bound to the OS Reduce Motion setting, for components.
 *
 *   const fire = useCue();
 *   const motion = fire('purchase');
 *   Animated.timing(v, { toValue: 1, duration: motion.duration, useNativeDriver: true }).start();
 *
 * Haptics and sound still follow the player's settings through the device
 * modules' own flags; pass `hapticsEnabled` / `soundEnabled` to override.
 */
export function useCue(): (event: CueEvent, opts?: CueOptions) => CueMotion {
  const reduceMotion = useReducedMotion();
  return useCallback(
    (event: CueEvent, opts?: CueOptions) => cue(event, { reduceMotion, ...opts }),
    [reduceMotion],
  );
}

export default useCue;
