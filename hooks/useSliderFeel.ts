/**
 * useSliderFeel (IM1-06) - the thumb that grows while held and the detent
 * tick, shared by `AmountSlider` and `AccountTransferPanel`.
 *
 *   const feel = useSliderFeel();
 *   feel.grab();              // finger down and claimed: thumb to 1.2
 *   feel.track(ratio);        // each drag step: one `select` cue per detent crossed
 *   feel.release();           // finger up: thumb back to 1
 *   feel.sync(ratio);         // a chip or typed value moved it: new baseline, no tick
 *
 * Native driver only (a transform). Reduce Motion: the thumb never grows; the
 * detent haptic stays, since it is not motion.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated } from 'react-native';
import { duration } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cue } from '@/utils/cue';
import { crossesDetent, THUMB_HELD_SCALE } from '@/utils/sliderFeel';

export interface SliderFeel {
  thumbScale: Animated.Value;
  grab: () => void;
  release: () => void;
  track: (ratio: number) => void;
  sync: (ratio: number) => void;
}

export function useSliderFeel(key = 'slider'): SliderFeel {
  const reduceMotion = useReducedMotion();
  const thumbScale = useRef(new Animated.Value(1)).current;
  const last = useRef<number | null>(null);
  const reduceRef = useRef(reduceMotion);
  useEffect(() => {
    reduceRef.current = reduceMotion;
    if (reduceMotion) thumbScale.setValue(1);
  }, [reduceMotion, thumbScale]);

  const to = useCallback(
    (value: number) => {
      if (reduceRef.current) {
        thumbScale.setValue(1);
        return;
      }
      Animated.timing(thumbScale, { toValue: value, duration: duration.press, useNativeDriver: true }).start();
    },
    [thumbScale],
  );

  const grab = useCallback(() => to(THUMB_HELD_SCALE), [to]);
  const release = useCallback(() => to(1), [to]);

  const sync = useCallback((ratio: number) => {
    last.current = Number.isFinite(ratio) ? ratio : null;
  }, []);

  const track = useCallback(
    (ratio: number) => {
      const prev = last.current;
      last.current = Number.isFinite(ratio) ? ratio : prev;
      if (prev === null || !Number.isFinite(ratio)) return;
      if (crossesDetent(prev, ratio)) cue('select', { reduceMotion: reduceRef.current, key: `${key}:detent` });
    },
    [key],
  );

  return useMemo(() => ({ thumbScale, grab, release, track, sync }), [thumbScale, grab, release, track, sync]);
}

export default useSliderFeel;
