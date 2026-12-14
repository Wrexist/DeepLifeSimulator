import { useCallback, useEffect, useRef } from 'react';
import { cue } from '@/utils/cue';
import { choiceOutcomeCue, outcomeSnapshot, type OutcomeSnapshot } from '@/utils/choiceOutcomeCue';

interface Observed {
  stats?: { money?: number; health?: number; happiness?: number; energy?: number };
}

/** An armed outcome older than this is dropped unplayed. */
export const CHOICE_OUTCOME_TTL_MS = 500;

/**
 * The outcome beat of a choice sheet (IM1-08). Call `arm(key, resolved)` in
 * the choice's `onPress`, BEFORE dispatching. The next committed state decides
 * the cue (`choiceOutcomeCue`) and fires it once, but only if `resolved(state)`
 * says the choice really went through (its event left `pendingEvents`, its
 * moment left `lifeMoments.pendingMoment`).
 *
 * An armed choice lives for ONE commit or `CHOICE_OUTCOME_TTL_MS`, whichever
 * comes first. A resolver that refuses returns `prev`, so nothing commits; a
 * duplicate guard may drop the dispatch entirely. Either way the arm must not
 * survive to be fired by the next, unrelated commit (a tick, a toast's state
 * write), which would play an outcome for a choice that never happened.
 * Presentation only: it observes committed state.
 */
export function useChoiceOutcomeCue<S extends Observed>(
  state: S,
  netWorthOf: (s: S) => number,
): (key: string, resolved: (s: S) => boolean, now?: number) => void {
  const pending = useRef<{ before: OutcomeSnapshot; from: S; key: string; resolved: (s: S) => boolean; at: number } | null>(null);
  const netWorthRef = useRef(netWorthOf);
  netWorthRef.current = netWorthOf;
  useEffect(() => {
    const armed = pending.current;
    if (!armed || state === armed.from) return;
    pending.current = null; // one commit, played or not
    try {
      if (Date.now() - armed.at > CHOICE_OUTCOME_TTL_MS) return;
      if (!armed.resolved(state)) return;
      const { event, opts } = choiceOutcomeCue(armed.before, outcomeSnapshot(state.stats, netWorthRef.current(state)));
      cue(event, { ...opts, key: `choice:${armed.key}` });
    } catch {
      // Feedback must never break a choice.
    }
  }, [state]);
  return useCallback(
    (key: string, resolved: (s: S) => boolean, now: number = Date.now()) => {
      pending.current = {
        before: outcomeSnapshot(state.stats, netWorthRef.current(state)),
        from: state,
        key,
        resolved,
        at: now,
      };
    },
    [state],
  );
}

export default useChoiceOutcomeCue;
