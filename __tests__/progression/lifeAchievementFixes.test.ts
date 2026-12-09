/**
 * Achievement fixes from the LIFE audit:
 *  - LIFE-2: "Connected" and "Stacking Up" were complete on frame one for
 *    scenarios that start with a smartphone or $5,000+ cash.
 *  - LIFE-3: "Reformed" copy must name the rule the closure applies.
 *  - LIFE-7: "Debt Free" ignored card balances and arrears.
 *  - LIFE-8: Mayor/Governor/President read the live seat, not the peak office.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { initialGameState, STATE_VERSION } from '@/contexts/game/initialState';
import type { CreditCard, GameState } from '@/contexts/game/types';
import { achievements } from '@/src/features/onboarding/achievementsData';
import { buildNewGameState } from '@/src/features/onboarding/gameStateBuilder';
import { scenarios } from '@/src/features/onboarding/scenarioData';
import { SCENARIOS as CHALLENGES } from '@/lib/scenarios/scenarioDefinitions';

function isMet(id: string, gs: GameState): boolean {
  const a = achievements.find((x) => x.id === id);
  if (!a) throw new Error(`no achievement ${id}`);
  const p = a.progressSpec;
  return p.kind === 'boolean' ? p.met(gs) : p.current(gs) >= p.goal;
}

function seed(scenario: { id: string; start: unknown }, challengeScenarioId?: string): GameState {
  return buildNewGameState({
    initialGameState,
    stateVersion: STATE_VERSION,
    firstName: 'New',
    lastName: 'Player',
    sex: 'female',
    sexuality: 'straight',
    scenario: scenario as Parameters<typeof buildNewGameState>[0]['scenario'],
    challengeScenarioId,
    selectedPerks: [],
    permanentPerks: [],
    selectedMindset: null,
  }) as GameState;
}

describe('LIFE-2: no beginner achievement is met on a fresh life', () => {
  const beginner = achievements.filter((a) => a.group === 'beginner');

  it.each(scenarios.map((s) => [s.id, s]))('life path %s', (_id, scenario) => {
    const gs = seed(scenario);
    const met = beginner.filter((a) => isMet(a.id, gs)).map((a) => a.id);
    expect(met).toEqual([]);
  });

  it('a challenge that seeds a smartphone does not tick Connected', () => {
    const challenge = CHALLENGES.find((c) => c.startingConditions.items?.includes('smartphone'));
    expect(challenge).toBeDefined();
    const gs = seed(
      { id: challenge!.id, start: { age: 20, cash: 1000, items: challenge!.startingConditions.items } },
      challenge!.id,
    );
    expect(gs.items?.find((i) => i.id === 'smartphone')?.owned).toBe(true);
    expect(isMet('beginner_connected', gs)).toBe(false);
  });

  it('Connected is met by buying a phone in a life that did not start with one', () => {
    const noPhone = scenarios.find((s) => !s.start.items?.includes('smartphone'))!;
    const gs = seed(noPhone);
    expect(isMet('beginner_connected', gs)).toBe(false);
    const bought = { ...gs, items: gs.items?.map((i) => (i.id === 'smartphone' ? { ...i, owned: true } : i)) };
    expect(isMet('beginner_connected', bought)).toBe(true);
  });

  it('Stacking Up counts money earned, not a starting balance', () => {
    const rich = createTestGameState({ stats: { ...createTestGameState().stats, money: 50_000 } });
    expect(isMet('beginner_five_k', { ...rich, lifetimeStatistics: { ...rich.lifetimeStatistics, totalMoneyEarned: 0 } } as GameState)).toBe(false);
    expect(isMet('beginner_five_k', { ...rich, lifetimeStatistics: { ...rich.lifetimeStatistics, totalMoneyEarned: 5_000 } } as GameState)).toBe(true);
  });
});

describe('LIFE-3: Reformed says what it checks', () => {
  it('names five activities in one week, matching the closure', () => {
    const a = achievements.find((x) => x.id === 'prison_reformed')!;
    expect(a.description).toMatch(/5 different prison activities in one week/);
    if (a.progressSpec.kind !== 'boolean') throw new Error('expected boolean');
    const four = { a: 1, b: 1, c: 1, d: 1 };
    const five = { ...four, e: 1 };
    expect(a.progressSpec.met(createTestGameState({ weeklyJailActivities: four }))).toBe(false);
    expect(a.progressSpec.met(createTestGameState({ weeklyJailActivities: five }))).toBe(true);
  });
});

describe('LIFE-7: Debt Free counts every debt', () => {
  const cleared = (): GameState => {
    const base = createTestGameState();
    return {
      ...base,
      loans: [],
      overdueBalance: 0,
      progress: { ...base.progress, hasBeenInDebt: true },
      banking: { ...base.banking, creditCards: [] },
    } as GameState;
  };
  const withCardBalance = (gs: GameState, balance: number): GameState =>
    ({
      ...gs,
      banking: { ...gs.banking, creditCards: [{ id: 'c1', balance } as CreditCard] },
    }) as GameState;

  it('is met once loans, cards and arrears are all clear', () => {
    expect(isMet('debt_free', cleared())).toBe(true);
    expect(isMet('debt_free', withCardBalance(cleared(), 0))).toBe(true);
  });
  it('is not met with a card balance', () => {
    expect(isMet('debt_free', withCardBalance(cleared(), 20_000))).toBe(false);
  });
  it('is not met with arrears', () => {
    expect(isMet('debt_free', { ...cleared(), overdueBalance: 300 })).toBe(false);
  });
});

describe('LIFE-8: office achievements keep the peak office', () => {
  const politics = (careerLevel: number, peakOfficeLevel: number): GameState => {
    const base = createTestGameState();
    return { ...base, politics: { ...base.politics, careerLevel, peakOfficeLevel } } as GameState;
  };
  it('a former Governor still has Mayor and Governor, not President', () => {
    const gs = politics(0, 4);
    expect(isMet('mayor', gs)).toBe(true);
    expect(isMet('governor', gs)).toBe(true);
    expect(isMet('president', gs)).toBe(false);
  });
  it('a sitting President has all three', () => {
    const gs = politics(6, 6);
    expect(isMet('president', gs)).toBe(true);
  });
});
