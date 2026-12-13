/**
 * ECO-3 tick side (swarm 3 F1b-1). The age gate stopped "open, fund, withdraw"
 * in one visit, but a player could still let empty goals age for free and then
 * fill one, collect, and withdraw every week. The reward now pays only on the
 * weekly tick GOAL_REWARD_HOLD_WEEKS after completion, for a goal still full.
 */
import {
  addSavingsGoal,
  contributeToGoal,
  withdrawFromGoal,
  goalHoldRewardDue,
  GOAL_COMPLETION_REWARD_CAP,
  GOAL_REWARD_HOLD_WEEKS,
  GOAL_REWARD_MIN_AGE_WEEKS,
} from '@/lib/banking/operations';
import { applySavingsGoals } from '@/contexts/game/actions/weekly/applySavingsGoals';
import { createTestGameState } from '../helpers/createTestGameState';
import type { BankingState } from '@/contexts/game/types';

const START = 300;

function aged(count: number): { banking: BankingState; ids: string[] } {
  let banking: BankingState = { ...createTestGameState().banking!, accounts: [], savingsGoals: [] };
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const g = addSavingsGoal(banking, {
      name: `Aged ${i}`, category: 'other', targetAmount: 50_000, createdWeek: START - GOAL_REWARD_MIN_AGE_WEEKS - 1,
    });
    banking = g.banking;
    ids.push(g.goal.id);
  }
  return { banking, ids };
}

describe('the held-full savings goal reward', () => {
  it('a pipeline of aged goals, each filled, collected and emptied, pays nothing over 12 weeks', () => {
    const { banking: start, ids } = aged(8);
    let banking = start;
    let cash = 50_000;
    let rewards = 0;
    for (let w = START; w < START + 12; w++) {
      const id = ids[(w - START) % ids.length];
      const funded = contributeToGoal(banking, id, 50_000, w);
      if (funded.ok) {
        cash -= funded.cashDebit;
        rewards += funded.rewardCash;
        banking = funded.banking;
        const out = withdrawFromGoal(banking, id, 50_000);
        cash += out.cashCredit;
        banking = out.banking;
      }
      const tick = applySavingsGoals({ banking, cash, currentWeek: w + 1 });
      rewards += tick.rewardCash;
      cash = tick.cash + tick.rewardCash;
      banking = tick.banking!;
    }
    expect(rewards).toBe(0);
    expect(cash).toBe(50_000);
  });

  it('withdrawing one week before the hold ends forfeits the reward, and a refill is refused', () => {
    const { banking: start, ids } = aged(1);
    let banking = contributeToGoal(start, ids[0], 50_000, START).banking;
    let rewards = 0;
    for (let w = START + 1; w < START + GOAL_REWARD_HOLD_WEEKS; w++) {
      const t = applySavingsGoals({ banking, cash: 0, currentWeek: w });
      rewards += t.rewardCash;
      banking = t.banking!;
    }
    banking = withdrawFromGoal(banking, ids[0], 1).banking;
    // Refill to the target: refused, the goal is complete.
    expect(contributeToGoal(banking, ids[0], 1, START + GOAL_REWARD_HOLD_WEEKS - 1).ok).toBe(false);
    for (let w = START + GOAL_REWARD_HOLD_WEEKS; w < START + GOAL_REWARD_HOLD_WEEKS + 3; w++) {
      const t = applySavingsGoals({ banking, cash: 0, currentWeek: w });
      rewards += t.rewardCash;
      banking = t.banking!;
    }
    expect(rewards).toBe(0);
  });

  it('a goal kept full pays once, exactly GOAL_REWARD_HOLD_WEEKS after completion, and withdrawing after that keeps it', () => {
    const { banking: start, ids } = aged(1);
    let banking = contributeToGoal(start, ids[0], 50_000, START).banking;
    const paidAt: number[] = [];
    for (let w = START + 1; w <= START + GOAL_REWARD_HOLD_WEEKS + 4; w++) {
      const t = applySavingsGoals({ banking, cash: 0, currentWeek: w });
      if (t.rewardCash > 0) {
        expect(t.rewardCash).toBe(GOAL_COMPLETION_REWARD_CAP);
        paidAt.push(w);
        banking = withdrawFromGoal(t.banking!, ids[0], 50_000).banking;
      } else {
        banking = t.banking!;
      }
    }
    expect(paidAt).toEqual([START + GOAL_REWARD_HOLD_WEEKS]);
  });

  it('goalHoldRewardDue pays only on the exact week, full, and old enough', () => {
    const goal = { createdWeek: 0, targetAmount: 50_000, currentAmount: 50_000, completedWeek: 20 };
    expect(goalHoldRewardDue(goal, 20 + GOAL_REWARD_HOLD_WEEKS).cash).toBe(GOAL_COMPLETION_REWARD_CAP);
    expect(goalHoldRewardDue(goal, 20 + GOAL_REWARD_HOLD_WEEKS - 1).cash).toBe(0);
    expect(goalHoldRewardDue(goal, 20 + GOAL_REWARD_HOLD_WEEKS + 1).cash).toBe(0);
    expect(goalHoldRewardDue({ ...goal, currentAmount: 49_999 }, 20 + GOAL_REWARD_HOLD_WEEKS).cash).toBe(0);
    expect(goalHoldRewardDue({ ...goal, createdWeek: 15 }, 20 + GOAL_REWARD_HOLD_WEEKS).cash).toBe(0);
    expect(goalHoldRewardDue({ ...goal, completedWeek: undefined }, 24).cash).toBe(0);
  });
});
