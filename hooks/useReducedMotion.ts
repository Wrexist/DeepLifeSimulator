/**
 * useReducedMotion — shared accessibility hook for the OS "Reduce Motion" setting.
 *
 * Returns a reactive boolean that is `true` when the user has asked the system
 * to minimize animation. Components should skip/curtail non-essential motion
 * (looping pulses, parallax, spring overshoot) when this is true.
 *
 * Reads ONE cached answer (`lib/a11y/motionPrefs.ts`, queried once at boot and
 * kept current by one listener) through `useSyncExternalStore`, so the FIRST
 * render already carries the real value. It used to start every instance at
 * `false` and ask the OS per component, which let every sheet entrance and
 * ambient loop start before the answer arrived (swarm 3 A11Y-1).
 *
 * A missing or rejecting accessibility API reads as "not reduced" and never
 * throws (see the store).
 */
import { useSyncExternalStore } from 'react';
import { reduceMotionChannel } from '@/lib/a11y/motionPrefs';

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    reduceMotionChannel.subscribe,
    reduceMotionChannel.getSnapshot,
    reduceMotionChannel.getSnapshot,
  );
}

export default useReducedMotion;
