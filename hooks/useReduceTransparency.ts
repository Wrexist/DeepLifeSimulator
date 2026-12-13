import { useSyncExternalStore } from 'react';
import { reduceTransparencyChannel } from '@/lib/a11y/motionPrefs';

/**
 * iOS "Reduce Transparency". Under it an overlay's glass fill goes to alpha
 * 1.0 (`glassOpaque.*`, SYSTEM §3.4). Reads the one cached answer in
 * `lib/a11y/motionPrefs.ts` (queried once at boot), so the first render is
 * already right. A missing or rejecting API reads as "off", never throws.
 * Android and web have no such setting, so they always read `false`.
 */
export function useReduceTransparency(): boolean {
  return useSyncExternalStore(
    reduceTransparencyChannel.subscribe,
    reduceTransparencyChannel.getSnapshot,
    reduceTransparencyChannel.getSnapshot,
  );
}

export default useReduceTransparency;
