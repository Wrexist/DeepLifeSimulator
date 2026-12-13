/**
 * Auto-checkpoint creation — R7 Phase 2 step 2.8-C.
 *
 * Scope: previously an inline IIFE in `GameActionsContext.tsx:1587-1616`
 * (~30 lines) spread into the final state-merge object. ONE gate:
 *
 *   1. Year boundary. `shouldAutoCheckpoint(nextWeeksLived)` is true
 *      every WEEKS_PER_YEAR weeks, except on the tick that killed the
 *      character (SAV-2). Label: `Age <yearAge>` where `yearAge` is
 *      `floor(getAge(snapshot))`, so a Youth Pill is honoured (SAV-3).
 *      Snapshot uses `postTickState` - the tick's fully assembled next
 *      state - so the checkpoint is a state the game was actually in (see
 *      the field's note for what the old synthetic snapshot duplicated).
 *
 * A second gate used to snapshot `prevState` as "Before Death" on the tick
 * that killed you. It is gone — see the note at the removal site. In short, a
 * 500-gem rewind to it returned a living character one week older, which is
 * what Revive charges thousands for and what the $2.99 Revival Pack sells.
 *
 * The try/catch is PRESERVED VERBATIM. Reason: the catalog of checkpoint
 * slots + snapshot serialization can throw on edge cases; legacy code
 * silently logged and returned `{}` so the state-merge could still succeed.
 *
 * Pure with respect to inputs (apart from logger / module side effects).
 *
 * Returns:
 *   - `{ partial: { checkpoints } }` on success.
 *   - `{ partial: {} }` (empty) when neither gate fires or on throw.
 */

import type { GameState, GameStats } from '@/contexts/game/types';
import { logger } from '@/utils/logger';
import { ADULTHOOD_AGE, WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import {
  shouldAutoCheckpoint,
  createCheckpoint,
  addCheckpoint,
} from '@/lib/timeMachine/checkpointSystem';
import { decayCommitmentLevels, recordCommitmentActivity } from '@/lib/commitments/commitmentSystem';
import { getAge } from '@/lib/progress/lifeChapters';

export interface AutoCheckpointInput {
  prevState: GameState;
  newStats: GameStats;
  nextWeeksLived: number;
  /**
   * True when the player held (and was able to work) a job this week - the
   * career equivalent of practising a hobby. See the growth block below.
   */
  workedThisWeek?: boolean;
  /**
   * The FULLY ASSEMBLED post-tick state, which is what a year checkpoint must
   * snapshot. The tick passes it; when absent the snapshot falls back to the
   * synthetic `{ ...prevState, stats: newStats, weeksLived }`, which is NOT a
   * state the game was ever in: `newStats.money` already carries the week's
   * sell-order proceeds, loan autopay, savings-goal sweeps and DCA buys while
   * holdings, loans and banking are last week's. Rewinding to it duplicated a
   * sale (shares AND cash) or lost a payment (debt back, cash still gone).
   */
  postTickState?: GameState;
}

export interface AutoCheckpointResult {
  partial: {
    checkpoints?: GameState['checkpoints'];
    /**
     * Weekly-decayed activity commitment levels (see below). Present only when the
     * player has an `activityCommitments` slice — otherwise omitted so the final
     * `...prevState` passthrough is preserved untouched.
     */
    activityCommitments?: GameState['activityCommitments'];
  };
}

export function applyAutoCheckpoint(input: AutoCheckpointInput): AutoCheckpointResult {
  // ---------------------------------------------------------------------------
  // Weekly activity-commitment decay (Fix 5a).
  // ---------------------------------------------------------------------------
  // `decayCommitmentLevels` (lib/commitments) had ZERO callers, so committed
  // levels never dropped and the ActivityCommitmentModal's bars never moved. The
  // natural once-per-tick composition point is inside GameActionsContext.nextWeek,
  // which is owned by another agent this wave. This reducer is a clean host: it
  // already runs exactly once per tick and its `.partial` is spread into the final
  // nextState AFTER `...prevState`, so returning a decayed `activityCommitments`
  // here overrides the passthrough and PERSISTS the decay — without editing the
  // forbidden composition point. It is immutable (never mutates prevState) and
  // idempotent under a double-invoked updater (recomputed from prevState each
  // time), and pure arithmetic so the weekly tick stays deterministic. Only areas
  // that are NOT the primary/secondary commitment decay, by 1/wk, floored at 0.
  const decayed = input.prevState.activityCommitments
    ? {
        ...input.prevState.activityCommitments,
        commitmentLevels: decayCommitmentLevels(input.prevState.activityCommitments),
      }
    : undefined;
  // ---------------------------------------------------------------------------
  // Weekly activity-commitment GROWTH for the career area.
  // ---------------------------------------------------------------------------
  // PLAYER REPORT (BBQ, 2026-08-31): "As weeks progress the commitment levels do
  // not go up. Even after performing activities." Fix 5a above gave the levels a
  // way DOWN and Fix 5b gave `hobbies` a way up; career, relationships and health
  // still had none, so a player who focused on their career watched a bar that
  // could only ever sit at 0. Working a week is to `career` what practising is to
  // `hobbies`, and this reducer is already the one weekly writer of the slice, so
  // growth belongs beside the decay rather than in a second writer that could
  // disagree with it. Applied AFTER the decay on purpose: an area you are
  // actively working is not a neglected one, so a week worked nets +1 even when
  // career is neither the primary nor the secondary focus (+2 when it is).
  const activityCommitments = input.workedThisWeek
    ? recordCommitmentActivity(decayed, 'career')
    : decayed;
  const decayPartial = activityCommitments ? { activityCommitments } : {};

  try {
    // The legacy code ALWAYS returns `{ checkpoints: currentCheckpoints }`
    // (including when neither gate fires) — `prevState.checkpoints ?? []`
    // means an undefined slice becomes `[]` in the final state. Preserved 1:1.
    let currentCheckpoints = input.prevState.checkpoints ?? [];

    // SAV-2 (swarm 3): never on the tick that killed the character. A year
    // checkpoint of the dying state is the "Before Death" snapshot again under
    // an "Age N" label - a 500-gem rewind back to life (or, for a zero-stat
    // death, a body that dies on the next tick). The previous year's checkpoint
    // stays the rewind target.
    const diedThisTick = input.postTickState?.showDeathPopup === true;
    if (shouldAutoCheckpoint(input.nextWeeksLived) && !diedThisTick) {
      const snapshot = input.postTickState
        ?? { ...input.prevState, stats: input.newStats, weeksLived: input.nextWeeksLived };
      // SAV-3: the label reads the character's real age through the canonical
      // reader, so a Youth Pill (`ageOffsetWeeks`) is honoured. The raw
      // `18 + weeksLived / 52` labelled a pilled 25-year-old "Age 67".
      // Only a v43+ life (`lifeStartWeek` stamped) derives its age from the
      // counter - and only there can a pill offset apply. A legacy state keeps
      // the old formula, because `getAge` would fall back to a stored
      // `date.age` that the synthetic snapshot has not advanced.
      const derivedAge = typeof snapshot.lifeStartWeek === 'number' ? getAge(snapshot) : NaN;
      const yearAge = Number.isFinite(derivedAge) && derivedAge >= ADULTHOOD_AGE
        ? Math.floor(derivedAge)
        : Math.floor(ADULTHOOD_AGE + input.nextWeeksLived / WEEKS_PER_YEAR);
      const cp = createCheckpoint(snapshot, `Age ${yearAge}`);
      currentCheckpoints = addCheckpoint(currentCheckpoints, cp);
    }

    // ── No pre-death checkpoint ──────────────────────────────────────────
    // There used to be one: on the tick that killed you, the PREVIOUS week's
    // state was snapshotted as "Before Death" so you could rewind to being
    // alive. It undercut the whole death economy. Rewinding to it cost
    // `BASE_REWIND_COST` - 500 gems - and handed back a living character one
    // week older, which is what Revive charges thousands for and what the
    // $2.99 Revival Pack sells. Nobody informed would ever have bought either.
    //
    // Year checkpoints stay, because they are a genuinely different product:
    // they cost you up to a year of progress, so paying to use one is a real
    // trade rather than a discount on dying.
    //
    // Removing it also gives back a slot. `MAX_CHECKPOINTS` is 3 and each is a
    // ~50-100KB clone, so the death snapshot was evicting a real year
    // checkpoint from the ring AND paying save size for the privilege.

    return { partial: { ...decayPartial, checkpoints: currentCheckpoints } };
  } catch (cpErr) {
    logger.error('[TIME_MACHINE] Checkpoint error:', cpErr);
    // Even on a checkpoint failure, still persist the commitment decay.
    return { partial: { ...decayPartial } };
  }
}
