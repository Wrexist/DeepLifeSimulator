/**
 * Why the character died, in the player's terms - for the death screen.
 *
 * ── Why this exists (Master Program 7, fair failure) ────────────────────
 *
 * A vital death takes four consecutive weeks at zero (`ZERO_STAT_DEATH_WEEKS`),
 * and the death screen said "The weight of life became too much" / "You lost
 * the will to go on". Both true, neither an explanation. A player who died at
 * week 13 with $4,000 in the bank could not answer the three fair-failure
 * questions: what happened, what was pulling the number down, and what they
 * could have done. The tick had the answers all along - the recap line names
 * the drains every week - so the death screen reads the SAME projection over
 * the final state and says them once more, with the free fix beside them.
 *
 * Pure and total: a state with no drains, or a malformed one, yields a short
 * neutral line rather than a throw - this renders on the one screen that must
 * never crash.
 */
import type { GameState } from '@/contexts/game/types';
import { ZERO_STAT_DEATH_WEEKS } from '@/lib/config/gameConstants';
import { driftDrainLabels, projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';

export type VitalDeathReason = 'health' | 'happiness';

export interface DeathExplanation {
  /** "Happiness sat at 0 for 4 weeks." */
  what: string;
  /** "Pulling it down each week: No home · Janitor shifts · Natural decay." Empty when nothing was. */
  why: string;
  /** "Free fixes were one tap away in Life → Health; a room is $45/week in Market → Housing." */
  fix: string;
}

const isVitalReason = (r: unknown): r is VitalDeathReason => r === 'health' || r === 'happiness';

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * The illness whose countdown ran out: of the diseases carrying a numeric
 * `weeksUntilDeath`, the one with the fewest weeks left. The tick leaves the
 * fatal disease in `state.diseases` (it stops writing the countdown at the
 * death week), so the final state still names it. Null when there is none.
 */
function fatalDisease(state: GameState): { name: string; critical: boolean } | null {
  const list = Array.isArray(state.diseases) ? state.diseases : [];
  let best: { name: string; critical: boolean; weeks: number } | null = null;
  for (const d of list) {
    if (!d || typeof d.weeksUntilDeath !== 'number' || !Number.isFinite(d.weeksUntilDeath)) continue;
    if (best && d.weeksUntilDeath >= best.weeks) continue;
    const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'A serious illness';
    best = { name, critical: d.severity === 'critical', weeks: d.weeksUntilDeath };
  }
  return best ? { name: best.name, critical: best.critical } : null;
}

/**
 * Explain a vital death from the state the character died in.
 * Returns null for any other death (old age, no reason).
 *
 * A disease countdown ALSO dies with `deathReason: 'health'` (applyDiseases
 * shares the reason), usually with health well above 0. Telling that apart:
 * a zero-stat death needs `ZERO_STAT_DEATH_WEEKS` weeks at zero, so a health
 * death with fewer is the countdown. It used to fall through to the zero-stat
 * line and print "Health sat at 0 for 4 weeks" (the floor invented the 4) for
 * a character who died at health 83 of untreated Substance Abuse (LATE-2).
 */
export function explainVitalDeath(state: GameState | null | undefined): DeathExplanation | null {
  if (!state || !isVitalReason(state.deathReason)) return null;
  const reason = state.deathReason;
  const rawZeroWeeks = num(
    reason === 'health' ? state.healthZeroWeeks : state.happinessZeroWeeks,
    ZERO_STAT_DEATH_WEEKS,
  );
  if (reason === 'health' && rawZeroWeeks < ZERO_STAT_DEATH_WEEKS) {
    const disease = fatalDisease(state);
    if (disease) {
      return {
        what: `${disease.name} went untreated until it was fatal.`,
        why: '',
        fix: disease.critical
          ? 'Experimental Treatment in Life → Health could have cured it.'
          : 'A hospital stay in Life → Health could have cured it.',
      };
    }
  }
  const zeroWeeks = Math.max(ZERO_STAT_DEATH_WEEKS, rawZeroWeeks);
  const what = `${reason === 'health' ? 'Health' : 'Happiness'} sat at 0 for ${zeroWeeks} weeks.`;

  let why = '';
  let homeless = false;
  try {
    const drift = projectWeeklyVitalDrift(state);
    const drains = drift.causes.filter((c) => (reason === 'health' ? c.health < 0 : c.happiness < 0));
    homeless = drains.some((c) => c.id === 'home' && c.label === 'No home');
    const labels = driftDrainLabels({ ...drift, causes: drains }, 3);
    if (labels.length > 0) why = `Pulling it down each week: ${labels.join(' · ')}.`;
  } catch {
    why = '';
  }

  const fix = homeless
    ? 'Free fixes were one tap away in Life → Health; a room is $45/week in Market → Housing.'
    : 'Free fixes were one tap away in Life → Health.';

  return { what, why, fix };
}
