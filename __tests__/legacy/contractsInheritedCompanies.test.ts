/**
 * "Found 5 companies in a single life" must not count the family businesses an
 * heir was born holding: an ancestor founded those. A gen-1 life that founded
 * its own companies still counts them, and the founding counter still keeps a
 * company founded and later sold.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { readMetric } from '@/lib/legacy/contracts';

function company(id: string, foundedWeek?: number) {
  return { id, name: id, weeklyIncome: 1_000, ...(foundedWeek === undefined ? {} : { foundedWeek }) } as never;
}

const FAMILY = ['f1', 'f2', 'f3', 'f4', 'f5'];

function heirHolding(extra: string[] = []): GameState {
  const base = createTestGameState();
  return createTestGameState({
    generationNumber: 3,
    // Carried companies have no `foundedWeek`; companies founded this life do.
    companies: [...FAMILY.map((id) => company(id)), ...extra.map((id) => company(id, 900))],
    familyBusinesses: FAMILY.map((companyId) => ({ companyId, foundedGeneration: 1, generationsHeld: 2, brandValue: 0, reputation: 50 })),
    lifetimeStatistics: { ...base.lifetimeStatistics!, totalCompaniesOwned: extra.length },
  });
}

describe('companiesFounded contract metric', () => {
  it('an heir holding five inherited family businesses has founded none', () => {
    expect(readMetric(heirHolding(), 'companiesFounded')).toBe(0);
  });

  it('companies the heir founded still count', () => {
    expect(readMetric(heirHolding(['own1', 'own2']), 'companiesFounded')).toBe(2);
  });

  it('a first life counts the family businesses it founded itself', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      companies: FAMILY.map((id) => company(id, 10)),
      familyBusinesses: FAMILY.map((companyId) => ({ companyId, foundedGeneration: 1, generationsHeld: 0, brandValue: 0, reputation: 50 })),
      lifetimeStatistics: { ...base.lifetimeStatistics!, totalCompaniesOwned: 0 },
    });
    expect(readMetric(state, 'companiesFounded')).toBe(5);
  });

  it('the founding counter keeps a company founded and sold', () => {
    const base = heirHolding();
    const state: GameState = { ...base, lifetimeStatistics: { ...base.lifetimeStatistics!, totalCompaniesOwned: 3 } };
    expect(readMetric(state, 'companiesFounded')).toBe(3);
  });
});
