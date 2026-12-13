/**
 * v60 (swarm 3 ECO-3, jury A P2-1, Codex on PR #308): a goal completed under
 * the pre-v60 rule was paid at completion, so the migration marks it settled
 * and the new held-full rule never pays it a second time.
 */
import { runMigrations } from '@/utils/saveMigrations';
import { applySavingsGoals } from '@/contexts/game/actions/weekly/applySavingsGoals';
import { GOAL_REWARD_HOLD_WEEKS } from '@/lib/banking/operations';
import { createTestGameState } from '../helpers/createTestGameState';

const COMPLETED = 400;

function v59Save() {
  const base = createTestGameState();
  const goal = {
    id: 'g-old', name: 'Car', category: 'purchase', targetAmount: 50_000, currentAmount: 50_000,
    createdWeek: 300, completedWeek: COMPLETED,
  };
  const open = { id: 'g-open', name: 'Trip', category: 'travel', targetAmount: 10_000, currentAmount: 2_000, createdWeek: 380 };
  return {
    ...JSON.parse(JSON.stringify(base)),
    version: 59,
    banking: { ...base.banking, savingsGoals: [goal, open] },
  };
}

describe('v60 settles goals the old rule already paid', () => {
  it('stamps completed goals and leaves open ones alone', () => {
    const migrated = runMigrations(v59Save()).state as ReturnType<typeof v59Save>;
    const [old, open] = migrated.banking.savingsGoals as { holdRewardSettled?: boolean }[];
    expect(old.holdRewardSettled).toBe(true);
    expect(open.holdRewardSettled).toBeUndefined();
  });

  it('a goal completed in the 4 weeks before the update does not pay again', () => {
    const migrated = runMigrations(v59Save()).state as ReturnType<typeof v59Save>;
    const tick = applySavingsGoals({ banking: migrated.banking, cash: 0, currentWeek: COMPLETED + GOAL_REWARD_HOLD_WEEKS });
    expect(tick.rewardCash).toBe(0);
    expect(tick.rewardedGoalIds).toEqual([]);
  });

  it('a goal paid by the new rule is settled and cannot pay twice', () => {
    const banking = {
      ...createTestGameState().banking,
      savingsGoals: [{ id: 'g', name: 'New', category: 'purchase', targetAmount: 50_000, currentAmount: 50_000, createdWeek: 300, completedWeek: COMPLETED }],
    } as never;
    const first = applySavingsGoals({ banking, cash: 0, currentWeek: COMPLETED + GOAL_REWARD_HOLD_WEEKS });
    expect(first.rewardCash).toBeGreaterThan(0);
    expect((first.banking!.savingsGoals[0] as { holdRewardSettled?: boolean }).holdRewardSettled).toBe(true);
    const again = applySavingsGoals({ banking: first.banking, cash: 0, currentWeek: COMPLETED + GOAL_REWARD_HOLD_WEEKS });
    expect(again.rewardCash).toBe(0);
  });
});
