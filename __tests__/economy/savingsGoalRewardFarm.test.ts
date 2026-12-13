/**
 * A savings goal's completion reward could be farmed by opening new goals.
 *
 * `completedWeek` stops one goal paying twice, but nothing limited how many
 * goals a player could open, and a funded goal can be withdrawn again. With
 * $50k in cash: create a $50k goal, fund it (+$500, +4 happiness), withdraw
 * the $50k, create another, repeat - unbounded money with no week passing.
 * 2026-10-17 audit. The reward is now one per week, and (ECO-3, swarm 3) it
 * pays only on the weekly tick GOAL_REWARD_HOLD_WEEKS after completion, for a
 * goal still full then, so funding and emptying a goal pays nothing.
 */
import {
  addSavingsGoal,
  contributeToGoal,
  withdrawFromGoal,
  GOAL_COMPLETION_REWARD_CAP,
  GOAL_REWARD_HOLD_WEEKS,
  GOAL_REWARD_MIN_AGE_WEEKS,
} from '@/lib/banking/operations';
import { applySavingsGoals } from '@/contexts/game/actions/weekly/applySavingsGoals';
import { initialGameState } from '@/contexts/game/initialState';
import type { BankingState } from '@/contexts/game/types';

const WEEK = 120;

function emptyBanking(): BankingState {
  return { ...initialGameState.banking!, accounts: [], savingsGoals: [] };
}

function openGoal(banking: BankingState, target: number, extra: Record<string, unknown> = {}) {
  return addSavingsGoal(banking, {
    name: 'Farm',
    category: 'emergency',
    targetAmount: target,
    // Old enough to pay (ECO-3), so these tests isolate the one-per-week rule.
    // The age gate itself is pinned in swarm3EconomyFixes.test.ts.
    createdWeek: WEEK - GOAL_REWARD_MIN_AGE_WEEKS,
    ...extra,
  } as never);
}

describe('savings goal completion rewards', () => {
  it('pays nothing for opening, funding and emptying goals, however many', () => {
    let banking = emptyBanking();
    let cash = 50_000;
    let rewards = 0;
    let happiness = 0;

    for (let i = 0; i < 10; i++) {
      const opened = openGoal(banking, 50_000);
      banking = opened.banking;
      const funded = contributeToGoal(banking, opened.goal.id, 50_000, WEEK);
      expect(funded.ok).toBe(true);
      expect(funded.completed).toBe(true);
      cash -= funded.cashDebit;
      rewards += funded.rewardCash;
      happiness += funded.happinessDelta;
      banking = funded.banking;
      const out = withdrawFromGoal(banking, opened.goal.id, 50_000);
      cash += out.cashCredit;
      banking = out.banking;
    }
    // ...and the ticks through the hold pay nothing either: every goal is empty.
    for (let w = WEEK + 1; w <= WEEK + GOAL_REWARD_HOLD_WEEKS + 1; w++) {
      const tick = applySavingsGoals({ banking, cash, currentWeek: w });
      rewards += tick.rewardCash;
      happiness += tick.happinessDelta;
      banking = tick.banking!;
    }

    expect(rewards).toBe(0);
    expect(happiness).toBe(0);
    expect(cash).toBe(50_000);
  });

  it('pays once, on the tick the hold ends, for a goal kept full', () => {
    const first = openGoal(emptyBanking(), 50_000);
    let banking = contributeToGoal(first.banking, first.goal.id, 50_000, WEEK).banking;
    const paid: number[] = [];
    for (let w = WEEK + 1; w <= WEEK + GOAL_REWARD_HOLD_WEEKS + 3; w++) {
      const tick = applySavingsGoals({ banking, cash: 0, currentWeek: w });
      if (tick.rewardCash > 0) paid.push(w);
      banking = tick.banking!;
    }
    expect(paid).toEqual([WEEK + GOAL_REWARD_HOLD_WEEKS]);
  });

  it('pays every goal whose hold ends together, with the happiness granted once', () => {
    let banking = emptyBanking();
    for (let i = 0; i < 5; i++) {
      banking = openGoal(banking, 50_000, { autoContribute: 50_000 }).banking;
    }
    const completing = applySavingsGoals({ banking, cash: 250_000, currentWeek: WEEK });
    expect(completing.completedGoalIds).toHaveLength(5);
    expect(completing.rewardCash).toBe(0);
    const result = applySavingsGoals({ banking: completing.banking, cash: 0, currentWeek: WEEK + GOAL_REWARD_HOLD_WEEKS });
    // Finishing five goals in one week no longer forfeits four of them.
    expect(result.rewardCash).toBe(5 * GOAL_COMPLETION_REWARD_CAP);
    expect(result.happinessDelta).toBe(4);
    expect(result.rewardedGoalIds).toHaveLength(5);
  });
});
