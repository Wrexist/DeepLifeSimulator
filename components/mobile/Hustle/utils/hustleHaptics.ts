/**
 * Hustle haptics - intent names mapped onto the cue map (Immersive 2, IM1-03).
 *
 * A card press is a routine tap and silent (`press`); a launch or hire is a
 * `commit`; money in is `success`; a scandal or failed IPO is `caution`; a
 * refusal (insufficient funds, declined) is `refuse` with the pressed
 * control's shake (`utils/refuse.ts`).
 */
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';

export const hustleHaptics = {
  /** Card press / generic tap: silent (routine taps are silent). */
  tap: () => cue('press'),
  /** Heavier action: launch campaign, hire, accept acquisition. */
  commit: () => cue('commit'),
  /** Money-in events: IPO close, deal accepted, big revenue lift. */
  success: () => cue('success'),
  /** Scandal alert / IPO failure / fired. */
  warning: () => cue('caution'),
  /** Insufficient funds / declined offer: the pressed control shakes. */
  error: () => {
    signalRefusal();
  },
};
