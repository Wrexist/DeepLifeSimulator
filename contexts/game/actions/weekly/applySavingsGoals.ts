/**
 * Weekly savings-goals sweep (STATE_VERSION 22, shared banking core).
 *
 * For each savings goal with a positive `autoContribute`, move that much money
 * FROM a real source (the goal's `linkedAccountId` balance, or cash if unlinked)
 * INTO the goal — never minting a new pool, so total assets are conserved. Caps
 * the goal at its target and fires a bounded, once-only completion reward.
 *
 * ── Money-printing guardrails ─────────────────────────────────────────────
 *   - Contributions are pulled from an existing balance (account or cash); the
 *     amount swept is clamped to what the source actually holds, so nothing is
 *     created — money is only relocated into the earmarked goal bucket.
 *   - A goal can never exceed its `targetAmount` (excess is left in the source).
 *   - Completion is marked exactly once (via `completedWeek`) → idempotent.
 *   - The completion reward is bounded: happiness + a cash bonus of at most
 *     `min(1% of target, $500)`. This is the ONLY new money and it is tiny.
 *   - ECO-3 (swarm 3 F1b-1): the reward pays on the tick exactly
 *     `GOAL_REWARD_HOLD_WEEKS` after completion, only if the goal still holds
 *     its target and was at least `GOAL_REWARD_MIN_AGE_WEEKS` old when it
 *     completed (`goalHoldRewardDue`). This covers goals completed by hand and
 *     by this sweep alike. Fill, collect, withdraw no longer pays: withdrawing
 *     before the hold ends forfeits it, and a completed goal cannot be refilled.
 *     Every goal whose hold ends this tick is paid its cash, so finishing two
 *     goals in the same week no longer forfeits one. The happiness half is
 *     granted once a week however many pay, so it does not stack. The old
 *     "one reward a week" cap guarded the fill/withdraw farm, which the hold
 *     and the minimum age now close on their own.
 *   - Completed goals that are empty and a year old are pruned
 *     (`pruneSpentSavingsGoals`), so the list stops growing every week.
 *
 * Pure function. No React, no setGameState, no wall-clock. `currentWeek` is
 * `weeksLived` (absolute), the same counter the manual contribute path stamps.
 */
import type { BankingState, SavingsGoal } from '@/contexts/game/types';
import {
  GOAL_COMPLETION_HAPPINESS as OPS_GOAL_COMPLETION_HAPPINESS,
  GOAL_COMPLETION_REWARD_CAP as OPS_GOAL_COMPLETION_REWARD_CAP,
  MIRRORED_ACCOUNT_IDS,
  goalHoldRewardDue,
  pruneSpentSavingsGoals,
} from '@/lib/banking/operations';

const safe = (n: number | undefined, fb = 0): number =>
  typeof n === 'number' && isFinite(n) ? n : fb;

/** Completion reward cap: min(1% of target, $500). One definition, in operations. */
export const GOAL_COMPLETION_REWARD_CAP = OPS_GOAL_COMPLETION_REWARD_CAP;
/** Happiness granted on a savings goal's reward. One definition, in operations. */
export const GOAL_COMPLETION_HAPPINESS = OPS_GOAL_COMPLETION_HAPPINESS;

export interface SavingsGoalsInput {
  banking: BankingState | undefined;
  /** Player cash on hand (source for unlinked goals). */
  cash: number;
  currentWeek: number;
}

export interface SavingsGoalContribution {
  goalId: string;
  amount: number;
  from: 'cash' | string; // 'cash' or the linked account id
}

export interface SavingsGoalsResult {
  banking: BankingState | undefined;
  /** Cash AFTER unlinked contributions were debited. Does NOT include the reward. */
  cash: number;
  /** Happiness to add (completion rewards). */
  happinessDelta: number;
  /**
   * Bounded cash reward earned on completions this tick. NOT reflected in `cash`
   * — the caller credits it via the money helper WITH a reason string.
   */
  rewardCash: number;
  /** Goal ids that reached their target this tick. */
  completedGoalIds: string[];
  /** Goal ids whose held-full reward paid this tick. */
  rewardedGoalIds: string[];
  /** Per-goal contributions applied this tick (for the day summary). */
  contributions: SavingsGoalContribution[];
}

export function applySavingsGoals(input: SavingsGoalsInput): SavingsGoalsResult {
  const banking = input.banking;
  let cash = safe(input.cash);
  let happinessDelta = 0;
  let rewardCash = 0;
  const completedGoalIds: string[] = [];
  const rewardedGoalIds: string[] = [];
  const contributions: SavingsGoalContribution[] = [];

  if (!banking || !Array.isArray(banking.savingsGoals) || banking.savingsGoals.length === 0) {
    return { banking, cash, happinessDelta, rewardCash, completedGoalIds, rewardedGoalIds, contributions };
  }

  // Work on shallow copies so the input isn't mutated.
  const accounts = (banking.accounts || []).map((a) => ({ ...a }));
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  // Only this tick pays rewards now (the manual contribute path no longer
  // does). Every due goal pays its cash; happiness is granted once a week.
  let happinessGrantedThisWeek = false;
  const nextGoals: SavingsGoal[] = banking.savingsGoals.map((goal) => {
    if (!goal || typeof goal !== 'object') return goal;

    const target = safe(goal.targetAmount);
    let current = Math.max(0, safe(goal.currentAmount));
    // Already complete → leave untouched (idempotent, no re-reward).
    const alreadyComplete = typeof goal.completedWeek === 'number';

    // 1. Auto-contribution sweep from a real source.
    const desired = Math.max(0, safe(goal.autoContribute));
    const remainingToTarget = Math.max(0, target - current);
    if (!alreadyComplete && desired > 0 && remainingToTarget > 0) {
      // Never fund from a mirrored (read-only cash-mirror) account — its balance
      // is overwritten from the legacy fields every tick, so debiting it prints
      // money. Same guard the manual contribute path uses; fall through to cash.
      const linked = goal.linkedAccountId && !MIRRORED_ACCOUNT_IDS.has(goal.linkedAccountId)
        ? accountById.get(goal.linkedAccountId)
        : undefined;
      if (linked) {
        const available = Math.max(0, safe(linked.balance));
        const amount = Math.min(desired, remainingToTarget, available);
        if (amount > 0) {
          linked.balance = safe(linked.balance) - amount;
          current += amount;
          contributions.push({ goalId: goal.id, amount, from: linked.id });
        }
      } else {
        // Unlinked → pull from cash.
        const amount = Math.min(desired, remainingToTarget, Math.max(0, cash));
        if (amount > 0) {
          cash -= amount;
          current += amount;
          contributions.push({ goalId: goal.id, amount, from: 'cash' });
        }
      }
    }

    // 2. Cap at target (defensive — the sweep already clamps).
    if (current > target && target > 0) current = target;

    // 3. Completion — mark once. No reward here (ECO-3): see step 4.
    let completedWeek = goal.completedWeek;
    if (!alreadyComplete && target > 0 && current >= target) {
      completedWeek = input.currentWeek;
      completedGoalIds.push(goal.id);
    }

    // 4. The held-full reward: pays on the tick exactly GOAL_REWARD_HOLD_WEEKS
    //    after completion, if the goal still holds its target. A goal that
    //    completes THIS tick is GOAL_REWARD_HOLD_WEEKS away, so never pays now.
    const reward = goalHoldRewardDue(
      { createdWeek: goal.createdWeek, targetAmount: target, currentAmount: current, completedWeek, holdRewardSettled: goal.holdRewardSettled },
      input.currentWeek,
    );
    const paysNow = reward.cash > 0 || reward.happiness > 0;
    if (paysNow) {
      rewardedGoalIds.push(goal.id);
      rewardCash += reward.cash;
      if (!happinessGrantedThisWeek) {
        happinessGrantedThisWeek = true;
        happinessDelta += reward.happiness;
      }
    }

    return paysNow
      ? { ...goal, currentAmount: current, completedWeek, holdRewardSettled: true }
      : { ...goal, currentAmount: current, completedWeek };
  });

  const kept = pruneSpentSavingsGoals(nextGoals, input.currentWeek);
  const nextBanking: BankingState = { ...banking, accounts, savingsGoals: kept };
  return { banking: nextBanking, cash, happinessDelta, rewardCash, completedGoalIds, rewardedGoalIds, contributions };
}
