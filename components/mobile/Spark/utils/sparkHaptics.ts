/**
 * Spark haptics - intent names mapped onto the cue map (Immersive 2, IM1-03).
 *
 * Every Spark interaction asks `cue()` for an EVENT, so the de-dupe and the
 * player's haptics switch apply, and the haptic grammar is the app's: a
 * committed swipe is a `tick`, a match is `success` (the match moment itself
 * fires `cue('match')` with its sound), a refusal is `refuse` - the shake and
 * the error cue (`utils/refuse.ts`). A plain button tap is silent (`press`):
 * the swipe it starts answers for it.
 */
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';

export const sparkHaptics = {
  /** A swipe committed - most-frequent feedback. */
  swipe: () => cue('tick', { key: 'spark-swipe' }),
  /** Like / pass button tap: silent, the swipe it starts is felt. */
  tap: () => cue('press'),
  /** Super-like - slightly weightier. */
  superLike: () => cue('commit'),
  /** A match landed (haptic only; the match banner fires `cue('match')`). */
  match: () => cue('success'),
  /** Premium purchase / boost activated. */
  boost: () => cue('success'),
  /** Jealousy event banner / catfish exposed warning. */
  warning: () => cue('caution'),
  /**
   * Something bad HAPPENED (money lost to a scam): the `failure` cue. Not a
   * refusal: nothing was refused, so nothing shakes and no ring flashes.
   */
  loss: () => cue('failure', { key: 'spark-loss' }),
  /** Insufficient gems / energy / quota exhausted: the pressed control shakes. */
  error: () => {
    signalRefusal();
  },
};
