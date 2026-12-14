/**
 * Pulse haptics - intent names mapped onto the cue map (Immersive 2, IM1-03).
 *
 * Every Pulse interaction asks `cue()` for an EVENT, so the de-dupe and the
 * player's haptics switch apply: a like is a `tick`, a repost or going live
 * a `commit`, a viral post `success`, a scandal banner `caution`, and a
 * refusal (low energy, cooldown) `refuse` with the pressed control's shake.
 */
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';

export const pulseHaptics = {
  /** Like / bookmark / follow - most-frequent feedback. */
  light: () => cue('tick'),
  /** Repost - slightly weightier action. */
  medium: () => cue('commit'),
  /** Viral post lands · brand deal completed. */
  success: () => cue('success'),
  /** Scandal banner enters · brand deal breached. */
  warning: () => cue('caution'),
  /** Composer error · low energy / cooldown: the pressed control shakes. */
  error: () => {
    signalRefusal();
  },
  /** Live stream goes live. */
  goLive: () => cue('commit'),
};
