/**
 * useHoldRepeat (IM1-06) - a `-` / `+` stepper that repeats while held.
 *
 * A tap steps once (on press, so a screen reader's activate works the same
 * way). A hold waits `HOLD_REPEAT_DELAY_MS`, then repeats, each interval
 * shorter than the last down to `HOLD_REPEAT_MIN_MS` (the cap). Lifting the
 * finger stops it; the release after a hold does not add an extra step.
 *
 *   const minus = useHoldRepeat(() => adjust(-1));
 *   <Pressable {...minus} />
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { HOLD_REPEAT_DELAY_MS, HOLD_REPEAT_START_MS, nextHoldInterval } from '@/utils/sliderFeel';

export interface HoldRepeatHandlers {
  onPress: () => void;
  onPressIn: () => void;
  onPressOut: () => void;
}

export function useHoldRepeat(step: () => void, disabled = false): HoldRepeatHandlers {
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);

  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  useEffect(() => clear, [clear]);
  useEffect(() => {
    if (disabled) clear();
  }, [disabled, clear]);

  const schedule = useCallback(
    (ms: number) => {
      timer.current = setTimeout(() => {
        stepRef.current();
        schedule(nextHoldInterval(ms));
      }, ms);
    },
    [],
  );

  const onPressIn = useCallback(() => {
    clear();
    repeated.current = false;
    if (disabled) return;
    timer.current = setTimeout(() => {
      repeated.current = true;
      stepRef.current();
      schedule(HOLD_REPEAT_START_MS);
    }, HOLD_REPEAT_DELAY_MS);
  }, [clear, disabled, schedule]);

  const onPressOut = useCallback(() => clear(), [clear]);

  const onPress = useCallback(() => {
    clear();
    if (disabled) return;
    if (!repeated.current) stepRef.current();
    repeated.current = false;
  }, [clear, disabled]);

  return useMemo(() => ({ onPress, onPressIn, onPressOut }), [onPress, onPressIn, onPressOut]);
}

export default useHoldRepeat;
