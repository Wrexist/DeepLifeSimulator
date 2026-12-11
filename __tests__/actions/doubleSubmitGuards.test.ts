/**
 * Same-batch double submit on the sheet-driven actions (review of PR #292).
 *
 * The Sheet migration blocks a second tap while a sheet is exiting, but the
 * action itself has to be safe when it is dispatched twice before the first
 * commit (CLAUDE.md §4.4). The stub applies each updater to the previous
 * updater's result, which is exactly what React does with two functional
 * updates queued in one batch: the second sees the first's output as `prev`.
 */
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { createSetGameStateStub } from '../helpers/setGameStateStub';
import { acceptLoan } from '@/contexts/game/actions/LoanActions';
import { applyForCard, addBill } from '@/contexts/game/actions/BankingActions';
import { beginDarkWebJob, submitMixerTransaction } from '@/contexts/game/actions/CrimeActions';
import { addCryptoDCA } from '@/contexts/game/actions/CryptoTradingActions';
import { resolveQuitJob } from '@/contexts/game/actions/JobActions';

const WEEK = 300;

function twice(state: GameState, act: (set: ReturnType<typeof createSetGameStateStub>['setGameState']) => void) {
  const stub = createSetGameStateStub(state);
  act(stub.setGameState);
  const once = stub.current();
  act(stub.setGameState);
  return { once, twice: stub.current(), calls: stub.calls() };
}

describe('acceptLoan - a double tap on Accept takes one loan', () => {
  const spec = {
    principal: 5_000,
    termWeeks: 52,
    type: 'personal' as const,
    name: 'Personal Loan',
    weeklyIncome: 100_000,
    depositAccountId: 'checking-default',
  };

  it('one loan, principal credited once', () => {
    const before = createTestGameState({ weeksLived: WEEK, stats: { money: 1_000 } as GameState['stats'] });
    const r = twice(before, (set) => acceptLoan(set, spec));
    expect(r.calls).toBe(2);
    expect(r.once.loans).toHaveLength((before.loans ?? []).length + 1);
    expect(r.twice.loans).toHaveLength((before.loans ?? []).length + 1);
    expect(r.twice.stats.money).toBe(before.stats.money + spec.principal);
    expect(r.twice).toBe(r.once);
  });

  it('a different amount the same week is still a real second loan', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const stub = createSetGameStateStub(before);
    acceptLoan(stub.setGameState, spec);
    acceptLoan(stub.setGameState, { ...spec, principal: 4_000 });
    expect(stub.current().loans).toHaveLength((before.loans ?? []).length + 2);
  });
});

describe('applyForCard - a double tap on Apply opens one card', () => {
  it('one card, one inquiry', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const cards = before.banking!.creditCards.length;
    const inquiries = before.banking!.creditScore.inquiries.length;
    const r = twice(before, (set) => applyForCard(set, 'starter', 0.2));
    expect(r.once.banking!.creditCards).toHaveLength(cards + 1);
    expect(r.twice.banking!.creditCards).toHaveLength(cards + 1);
    expect(r.twice.banking!.creditScore.inquiries).toHaveLength(inquiries + 1);
    expect(r.twice).toBe(r.once);
  });
});

describe('addBill - a double tap on Add sets up one bill', () => {
  const rule = {
    label: 'Gym',
    category: 'lifestyle' as const,
    amount: 40,
    fromAccountId: 'checking-default',
    cadence: 'weekly' as const,
    nextDueWeek: WEEK + 1,
    source: 'subscription' as const,
  };

  it('one rule', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const rules = before.banking!.billPayRules.length;
    const r = twice(before, (set) => addBill(set, rule));
    expect(r.twice.banking!.billPayRules).toHaveLength(rules + 1);
    expect(r.twice).toBe(r.once);
  });

  it('a different bill is still added', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const stub = createSetGameStateStub(before);
    addBill(stub.setGameState, rule);
    addBill(stub.setGameState, { ...rule, label: 'Streaming', amount: 12 });
    expect(stub.current().banking!.billPayRules).toHaveLength(before.banking!.billPayRules.length + 2);
  });
});

describe('submitMixerTransaction - a double tap on Launder mixes once', () => {
  function withDirty(btc: number): GameState {
    const base = createTestGameState({ weeksLived: WEEK });
    return { ...base, darkWeb: { ...base.darkWeb!, dirtyBtc: btc, laundering: [] } };
  }

  it('one pending run, dirty wallet debited once', () => {
    const before = withDirty(1);
    const r = twice(before, (set) => submitMixerTransaction(set, 'standard', 0.3));
    expect(r.twice.darkWeb!.laundering).toHaveLength(1);
    expect(r.twice.darkWeb!.dirtyBtc).toBeCloseTo(0.7, 10);
    expect(r.twice).toBe(r.once);
  });

  it('a different amount the same week is still mixed', () => {
    const stub = createSetGameStateStub(withDirty(1));
    submitMixerTransaction(stub.setGameState, 'standard', 0.3);
    submitMixerTransaction(stub.setGameState, 'standard', 0.2);
    expect(stub.current().darkWeb!.laundering).toHaveLength(2);
    expect(stub.current().darkWeb!.dirtyBtc).toBeCloseTo(0.5, 10);
  });
});

describe('beginDarkWebJob - a double tap on Start starts one job', () => {
  it('one active job (already guarded by the weekly cap + duplicate-template check)', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const r = twice(before, (set) => beginDarkWebJob(set, 'phish-pack'));
    expect(r.once.darkWeb!.activeJobs).toHaveLength(1);
    expect(r.twice.darkWeb!.activeJobs).toHaveLength(1);
    expect(r.twice).toBe(r.once);
  });
});

describe('addCryptoDCA - a double tap on Create sets up one plan', () => {
  const plan = { cryptoId: 'btc', amount: 100, fromAccountId: 'checking-default', cadence: 'weekly' as const };

  it('one plan', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const rules = before.cryptoMarket!.dcaRules.length;
    const r = twice(before, (set) => addCryptoDCA(set, plan));
    expect(r.twice.cryptoMarket!.dcaRules).toHaveLength(rules + 1);
    expect(r.twice).toBe(r.once);
  });

  it('a plan for another coin is still added', () => {
    const before = createTestGameState({ weeksLived: WEEK });
    const stub = createSetGameStateStub(before);
    addCryptoDCA(stub.setGameState, plan);
    addCryptoDCA(stub.setGameState, { ...plan, cryptoId: 'eth' });
    expect(stub.current().cryptoMarket!.dcaRules).toHaveLength(before.cryptoMarket!.dcaRules.length + 2);
  });
});

describe('resolveQuitJob - a double tap on Quit quits once', () => {
  it('the second pass finds no job and returns prev unchanged', () => {
    const base = createTestGameState({ weeksLived: WEEK });
    const before: GameState = {
      ...base,
      currentJob: 'fast_food',
      careers: base.careers.map((c) => (c.id === 'fast_food' ? { ...c, applied: true, accepted: true, progress: 40 } : c)),
      lifetimeStatistics: {
        ...base.lifetimeStatistics!,
        careerHistory: [{ job: 'fast_food', weeks: 0, earnings: 0, startWeek: WEEK - 10 }],
      },
    };
    const once = resolveQuitJob(before);
    expect(once.currentJob).toBeUndefined();
    expect(once.lifetimeStatistics!.careerHistory[0]).toMatchObject({ endWeek: WEEK, weeks: 10 });
    expect(once.careers.find((c) => c.id === 'fast_food')).toMatchObject({ accepted: false, applied: false, progress: 0 });
    expect(resolveQuitJob(once)).toBe(once);
  });
});
