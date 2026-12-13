import { useCallback, useEffect, useRef } from 'react';
import { cue } from '@/utils/cue';
import { choiceOutcomeCue, outcomeSnapshot, type OutcomeSnapshot } from '@/utils/choiceOutcomeCue';

interface Observed {
  stats?: { money?: number; health?: number; happiness?: number; energy?: number };
}

/**
 * The outcome beat of a choice sheet (IM1-08). Call `arm(key)` in the choice's
 * `onPress`, BEFORE dispatching; the next committed state decides the cue
 * (`choiceOutcomeCue`) and fires it once. A resolver that refuses returns
 * `prev`, so no new state commits and nothing fires: a refused choice never
 * plays a success. Presentation only: it observes committed state.
 */
export function useChoiceOutcomeCue<S extends Observed>(state: S, netWorthOf: (s: S) => number): (key: string) => void {
  const pending = useRef<{ before: OutcomeSnapshot; from: S; key: string } | null>(null);
  const netWorthRef = useRef(netWorthOf);
  netWorthRef.current = netWorthOf;
  useEffect(() => {
    const armed = pending.current;
    if (!armed || state === armed.from) return;
    pending.current = null;
    try {
      const { event, opts } = choiceOutcomeCue(armed.before, outcomeSnapshot(state.stats, netWorthRef.current(state)));
      cue(event, { ...opts, key: `choice:${armed.key}` });
    } catch {
      // Feedback must never break a choice.
    }
  }, [state]);
  return useCallback(
    (key: string) => {
      pending.current = { before: outcomeSnapshot(state.stats, netWorthRef.current(state)), from: state, key };
    },
    [state],
  );
}

export default useChoiceOutcomeCue;
