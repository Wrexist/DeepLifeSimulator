import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * iOS "Reduce Transparency". Under it an overlay's glass fill goes to alpha
 * 1.0 (`glassOpaque.*`, SYSTEM §3.4). Same survivability rules as
 * `useReducedMotion`: a missing or rejecting API reads as "off", never throws.
 * Android and web have no such setting, so they always read `false`.
 */
export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    let subscription: { remove?: () => void } | undefined;
    try {
      const query = AccessibilityInfo?.isReduceTransparencyEnabled;
      if (typeof query === 'function') {
        Promise.resolve(query.call(AccessibilityInfo))
          .then((value) => {
            if (mounted) setReduced(!!value);
          })
          .catch(() => {
            // A rejected query is just "not reduced".
          });
      }
      if (typeof AccessibilityInfo?.addEventListener === 'function') {
        subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', (value) => {
          if (mounted) setReduced(!!value);
        });
      }
    } catch {
      // Platform without the API: stay at "not reduced".
    }
    return () => {
      mounted = false;
      try {
        subscription?.remove?.();
      } catch {
        // Nothing to clean up.
      }
    };
  }, []);
  return reduced;
}

export default useReduceTransparency;
