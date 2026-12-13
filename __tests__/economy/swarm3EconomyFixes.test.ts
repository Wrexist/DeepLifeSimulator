/**
 * Swarm 3 economy fixes (tasks/swarm3/05-economy.md):
 *   ECO-3 savings-goal reward needs goal age; spent goals are pruned
 *   ECO-4 no loan quote or refinance can price at or below the deposit cap
 *   ECO-5 family-business Manage refuses a push that moves nothing
 *   ECO-7 prepaying from the savings mirror takes from savings, not cash
 */
import type { BankingState, GameState, Loan, SavingsGoal } from '@/contexts/game/types';
import {
  addSavingsGoal,
  contributeToGoal,
  withdrawFromGoal,
  pruneSpentSavingsGoals,
  goalCompletionReward,
  goalHoldRewardDue,
  GOAL_REWARD_HOLD_WEEKS,
  quoteLoan,
  GOAL_REWARD_MIN_AGE_WEEKS,
  GOAL_COMPLETION_REWARD_CAP,
  GOAL_COMPLETION_HAPPINESS,
  SPENT_GOAL_RETENTION_WEEKS,
  LEGACY_SAVINGS_ACCOUNT_ID,
} from '@/lib/banking/operations';
import { LOAN_APR_FLOOR, RATE_ENVIRONMENT_TABLE } from '@/lib/banking/rateEnvironment';
import { SAVINGS_APR_HARD_CAP } from '@/lib/economy/constants';
import { HIGH_DOWN_APR_DISCOUNT } from '@/lib/realEstate/mortgage';
import {
  resolveRefinanceLoan,
  prepayLoan,
  PRIVATE_BANKING_APR_CAP,
} from '@/contexts/game/actions/LoanActions';
import {
  resolveFamilyBusinessManage,
  familyBusinessManageWouldChange,
} from '@/contexts/game/actions/FamilyBusinessActions';
import { applySavingsGoals } from '@/contexts/game/actions/weekly/applySavingsGoals';
import { createTestGameState } from '../helpers/createTestGameState';

function banking(): BankingState {
  return { ...createTestGameState().banking!, savingsGoals: [] };
}

describe('ECO-3: the goal reward needs goal age', () => {
  const fundNow = (createdWeek: number, week: number) => {
    const { banking: b, goal } = addSavingsGoal(banking(), {
      name: 'House', targetAmount: 50_000, category: 'house', createdWeek,
    });
    return contributeToGoal(b, goal.id, 50_000, week);
  };

  it('create, fund and complete in the same week pays nothing', () => {
    const r = fundNow(100, 100);
    expect(r.completed).toBe(true);
    expect(r.rewardCash).toBe(0);
    expect(r.happinessDelta).toBe(0);
  });

  it('one week short of the minimum age pays nothing; at the minimum it pays after the hold', () => {
    const due = (r: ReturnType<typeof fundNow>, week: number) => goalHoldRewardDue(r.banking.savingsGoals[0], week);
    const young = fundNow(100, 100 + GOAL_REWARD_MIN_AGE_WEEKS - 1);
    expect(due(young, 100 + GOAL_REWARD_MIN_AGE_WEEKS - 1 + GOAL_REWARD_HOLD_WEEKS).cash).toBe(0);
    const ok = fundNow(100, 100 + GOAL_REWARD_MIN_AGE_WEEKS);
    // Completion itself pays nothing now; the tick pays after the hold.
    expect(ok.rewardCash).toBe(0);
    expect(due(ok, 100 + GOAL_REWARD_MIN_AGE_WEEKS + GOAL_REWARD_HOLD_WEEKS)).toEqual({
      cash: GOAL_COMPLETION_REWARD_CAP,
      happiness: GOAL_COMPLETION_HAPPINESS,
    });
  });

  it('the weekly farm (create, fund, withdraw, repeat) earns nothing over 10 weeks', () => {
    let b = banking();
    let earned = 0;
    for (let w = 200; w < 210; w++) {
      const created = addSavingsGoal(b, { name: 'Farm', targetAmount: 50_000, category: 'other', createdWeek: w });
      const funded = contributeToGoal(created.banking, created.goal.id, 50_000, w);
      earned += funded.rewardCash;
      b = withdrawFromGoal(funded.banking, created.goal.id, 50_000).banking;
    }
    expect(earned).toBe(0);
  });

  it('a too-young goal held alongside an old one does not use up the old goal\'s reward', () => {
    let b = banking();
    const old = addSavingsGoal(b, { name: 'Old', targetAmount: 10_000, category: 'other', createdWeek: 0 });
    b = old.banking;
    const young = addSavingsGoal(b, { name: 'Young', targetAmount: 10_000, category: 'other', createdWeek: 50 });
    b = contributeToGoal(young.banking, young.goal.id, 10_000, 50).banking;
    b = contributeToGoal(b, old.goal.id, 10_000, 50).banking;
    const tick = applySavingsGoals({ banking: b, cash: 0, currentWeek: 50 + GOAL_REWARD_HOLD_WEEKS });
    expect(tick.rewardCash).toBe(100);
    expect(tick.rewardedGoalIds).toEqual([old.goal.id]);
  });

  it('a goal with no usable creation week does not pay', () => {
    expect(goalCompletionReward({ createdWeek: NaN, targetAmount: 50_000 }, 500)).toEqual({ cash: 0, happiness: 0 });
  });
});

describe('ECO-3: spent goals do not pile up in the save', () => {
  const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
    id: Math.random().toString(36), name: 'G', targetAmount: 1000, currentAmount: 0, category: 'other', createdWeek: 0, ...over,
  });

  it('drops completed, empty goals a year past completion and keeps everything else', () => {
    const now = 500;
    const spentOld = goal({ completedWeek: now - SPENT_GOAL_RETENTION_WEEKS });
    const spentRecent = goal({ completedWeek: now - 1 });
    const completedFunded = goal({ completedWeek: 0, currentAmount: 1000 });
    const open = goal({});
    const kept = pruneSpentSavingsGoals([spentOld, spentRecent, completedFunded, open], now);
    expect(kept).toEqual([spentRecent, completedFunded, open]);
  });

  it('returns the same array when nothing is dropped, and addSavingsGoal prunes on create', () => {
    const goals = [goal({})];
    expect(pruneSpentSavingsGoals(goals, 1000)).toBe(goals);
    const b = { ...banking(), savingsGoals: [goal({ completedWeek: 0 })] };
    const next = addSavingsGoal(b, { name: 'New', targetAmount: 100, category: 'other', createdWeek: 1000 });
    expect(next.banking.savingsGoals.map((g) => g.name)).toEqual(['New']);
  });
});

describe('ECO-4: no loan is priced at or below the deposit cap', () => {
  it('the floor sits above the cap', () => {
    expect(LOAN_APR_FLOOR).toBeGreaterThan(SAVINGS_APR_HARD_CAP);
  });

  it('best-case new mortgage (800 score, 40% down, boom, Private Banking) stays above the cap', () => {
    const b: BankingState = { ...banking(), creditScore: { ...banking().creditScore, score: 820 } };
    const q = quoteLoan(b, [], {
      principal: 300_000,
      termWeeks: 1560,
      type: 'mortgage',
      weeklyIncome: 1_000_000,
      aprAdjustment: -HIGH_DOWN_APR_DISCOUNT,
      aprCap: PRIVATE_BANKING_APR_CAP,
      loanDelta: RATE_ENVIRONMENT_TABLE.boom.loanDelta,
    });
    expect(q.rejected).toBe(false);
    if (!q.rejected) expect(q.offeredAPR).toBeGreaterThan(SAVINGS_APR_HARD_CAP);
  });

  it('a refinance in a boom with Private Banking stays above the cap', () => {
    const base = createTestGameState();
    const loan: Loan = {
      id: 'm1', name: 'Mortgage', principal: 300_000, remaining: 250_000, rateAPR: 0.07,
      termWeeks: 1560, weeklyPayment: 600, startWeek: 0, autoPay: true, type: 'mortgage',
      weeksRemaining: 1400, interestRate: 0.07,
    };
    const state: GameState = {
      ...base,
      settings: { ...base.settings, privateBanking: true },
      loans: [loan],
      banking: {
        ...base.banking!,
        creditScore: { ...base.banking!.creditScore, score: 820 },
        rateEnvironment: { ...RATE_ENVIRONMENT_TABLE.boom },
      },
    };
    const r = resolveRefinanceLoan(state, 'm1', 1560, 1_000_000);
    expect(r.ok).toBe(true);
    expect(r.next.loans![0].rateAPR).toBeGreaterThan(SAVINGS_APR_HARD_CAP);
  });
});

describe('ECO-5: family-business Manage refuses a push that moves nothing', () => {
  const owner = (brandValue: number, reputation: number) =>
    createTestGameState({
      stats: { money: 1_000_000 } as never,
      companies: [{ id: 'co1', name: 'Acme' }] as never,
      familyBusinesses: [
        { companyId: 'co1', foundedGeneration: 1, generationsHeld: 0, brandValue, reputation },
      ] as never,
    });

  it('marketing at brand 100 is refused and charges nothing', () => {
    const s = owner(100, 50);
    const r = resolveFamilyBusinessManage(s, 'co1', 'marketing');
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Brand is already at 100. Nothing to gain.');
    expect(familyBusinessManageWouldChange({ brandValue: 100, reputation: 50 }, 'marketing')).toBe(false);
  });

  it('branding at 100/100 is refused; at brand 100 and reputation 99 it still runs', () => {
    expect(resolveFamilyBusinessManage(owner(100, 100), 'co1', 'branding').ok).toBe(false);
    const r = resolveFamilyBusinessManage(owner(100, 99), 'co1', 'branding');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.message).toBe('Branding done: reputation 100.');
      expect(r.next.stats.money).toBe(1_000_000 - 50_000);
    }
  });
});

describe('ECO-7: prepay from the savings mirror', () => {
  const run = (state: GameState, from: string, amount: number) => {
    let next = state;
    prepayLoan(((u: GameState | ((p: GameState) => GameState)) => {
      next = typeof u === 'function' ? u(next) : u;
    }) as React.Dispatch<React.SetStateAction<GameState>>, 'l1', from, amount);
    return next;
  };
  const withLoan = (over: Partial<GameState> = {}): GameState => {
    const base = createTestGameState();
    const loan: Loan = {
      id: 'l1', name: 'Personal', principal: 5000, remaining: 5000, rateAPR: 0.12, termWeeks: 104,
      weeklyPayment: 55, startWeek: 0, autoPay: true, type: 'personal', weeksRemaining: 100, interestRate: 0.12,
    };
    return { ...base, stats: { ...base.stats, money: 3000 }, bankSavings: 2000, loans: [loan], ...over };
  };

  it('takes from bankSavings, leaves cash alone, and is capped by savings', () => {
    const next = run(withLoan(), LEGACY_SAVINGS_ACCOUNT_ID, 4000);
    expect(next.stats.money).toBe(3000);
    expect(next.bankSavings).toBe(0);
    expect(next.loans![0].remaining).toBe(3000);
  });

  it('does nothing once the player is dead', () => {
    const s = withLoan({ showDeathPopup: true });
    expect(run(s, LEGACY_SAVINGS_ACCOUNT_ID, 1000)).toBe(s);
  });
});
