/**
 * Weekly child aging — R7 Phase 2 step 2.6-iii-B.
 *
 * Scope: the per-rel branch previously inline in
 * `GameActionsContext.tsx:918-925` (~8 lines). Tiny but exercised on every
 * tick for every child relationship.
 *
 * Caller invokes ONLY when `rel.type === 'child'`. The helper:
 *   - Increments `age` by `1 / WEEKS_PER_YEAR` (i.e. 1 calendar year over
 *     52 weeks of game time). Treats missing/undefined `age` as 0.
 *   - Re-clamps `relationshipScore` through `clampRelationshipScore` even
 *     though it isn't being modified here — this preserves the inline
 *     behavior of opportunistically clamping any drifted score.
 *
 * SOC-1: when the optional `parentState` is passed, a child who is an adult
 * after this week's aging and has no settled education/career gets one here,
 * once, from the same deterministic coming-of-age rolls the heir simulation
 * uses (`settleAdultOutcome`). The nurture stats that bias those rolls live on
 * the `family.children` record, not on the relationship, so they are read
 * from there.
 *
 * Pure function. No ctx. No side effects.
 *
 * Returns a NEW Relationship object (spread, never mutates input).
 */

import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { ADULTHOOD_AGE, WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { clampRelationshipScore } from '@/utils/stateValidation';
import { applyGrandchildWeek } from '@/lib/parenting/grandchildren';
import { hasSettledAdultOutcome, settleAdultOutcome } from '@/lib/legacy/childSimulation';
import { rollChildGenes } from '@/lib/legacy/genetics';
import { logger } from '@/utils/logger';

/**
 * SOC-5: a child with no genes gets them here, ONCE. Children born before
 * genetics was wired (and newborns whose birth was not handed the parent
 * state) have none; the roll is `rollChildGenes(parent, child.id)`, the same
 * call the birth makes, so the result does not depend on when it runs. A
 * record already on `family.children` wins, so the two copies never disagree.
 * Once stamped the genes are frozen: a later catalogue change cannot re-roll a
 * living child. Guarded so one bad child cannot cost the week (§4.3).
 */
function stampGenes(child: Relationship, parentState: GameState | undefined): Relationship {
  if (!parentState || Array.isArray((child as ChildInfo).geneticTraits)) return child;
  try {
    const familyChild = (parentState.family?.children || []).find((c) => !!c && c.id === child.id);
    const genes = Array.isArray(familyChild?.geneticTraits)
      ? [...familyChild.geneticTraits]
      : rollChildGenes(parentState, String(child.id));
    const stamped: ChildInfo = { ...(child as ChildInfo), geneticTraits: genes };
    return stamped;
  } catch (error) {
    logger.warn('[applyChildAging] gene stamp skipped', { childId: child.id, error });
    return child;
  }
}

/**
 * SOC-1: settle the coming-of-age outcome of a child who is now an adult.
 * Returns `aged` itself when there is nothing to settle.
 */
function settleComingOfAge(aged: Relationship, parentState: GameState | undefined): Relationship {
  if (!parentState || Math.floor(aged.age || 0) < ADULTHOOD_AGE) return aged;
  const agedChild = aged as ChildInfo;
  if (hasSettledAdultOutcome(agedChild) && agedChild.isHeirEligible) return aged;
  const familyChild = (parentState.family?.children || []).find((c) => !!c && c.id === aged.id);
  // The relationship's own fields win (age, score); nurture and any outcome
  // already recorded come from the family record.
  const child: ChildInfo = {
    ...familyChild,
    ...agedChild,
    educationLevel: agedChild.educationLevel ?? familyChild?.educationLevel,
    careerPath: agedChild.careerPath ?? familyChild?.careerPath,
    jobTier: agedChild.jobTier ?? familyChild?.jobTier,
  };
  const settled = settleAdultOutcome(child, parentState);
  const result: ChildInfo = {
    ...agedChild,
    educationLevel: settled.educationLevel,
    careerPath: settled.careerPath,
    jobTier: settled.jobTier,
    isHeirEligible: true,
  };
  return result;
}

export function applyChildAging(
  rel: Relationship,
  weeksLived?: number,
  lifeSaltKey?: string,
  parentState?: GameState,
): Relationship {
  const aged: Relationship = stampGenes(settleComingOfAge({
    ...rel,
    age: (rel.age || 0) + (1 / WEEKS_PER_YEAR),
    relationshipScore: clampRelationshipScore(rel.relationshipScore),
  }, parentState), parentState);

  // Grandchild births are evaluated in THIS pass rather than a loop of their
  // own: the tick already walks every child once, and the perf audit tracks
  // nested-loop density in the weekly path as a live ceiling.
  //
  // `weeksLived` is optional so every existing caller and test keeps working
  // unchanged — without it, no birth is ever rolled, which is the correct
  // conservative answer for a caller that has no clock to seed from.
  if (typeof weeksLived !== 'number' || !Number.isFinite(weeksLived)) return aged;
  // `lifeSaltKey` (the tick passes `lifeSalt(state)`) keys the birth roll on
  // the life, so an heir does not replay the parent's grandchild rolls (S3).
  return applyGrandchildWeek(aged as ChildInfo, weeksLived, lifeSaltKey);
}
