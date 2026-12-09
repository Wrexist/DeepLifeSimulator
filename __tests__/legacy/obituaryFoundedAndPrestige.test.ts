/**
 * LATE-11 (swarm pass 2): the obituary credited a generation-3 heir with
 * founding the two family businesses they were born holding, and with the
 * dynasty's prestiges as "3x prestige".
 */
import { generateObituary } from '@/lib/legacy/obituaryGenerator';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const base = createTestGameState();

const heir = (over: Partial<GameState> = {}): GameState =>
  createTestGameState({
    weeksLived: 2_000,
    deathReason: 'health',
    generationNumber: 3,
    previousLives: [{ generation: 1 }, { generation: 2 }] as never,
    // Carried companies have no `foundedWeek` (the prestige builder strips it).
    companies: [
      { id: 'fam1', name: 'Fam One', type: 'factory', weeklyIncome: 0 },
      { id: 'fam2', name: 'Fam Two', type: 'factory', weeklyIncome: 0 },
    ] as never,
    familyBusinesses: [
      { companyId: 'fam1', foundedGeneration: 1, generationsHeld: 2, brandValue: 0, reputation: 50 },
      { companyId: 'fam2', foundedGeneration: 2, generationsHeld: 1, brandValue: 0, reputation: 50 },
    ],
    prestige: { ...base.prestige!, prestigeLevel: 3, totalPrestiges: 3 },
    ...over,
  });

describe('LATE-11: the obituary credits only what this life did', () => {
  it('an heir who founded nothing is not said to have founded the family businesses', () => {
    const { body } = generateObituary(heir());
    expect(body).not.toMatch(/founded \d/);
    expect(body).not.toContain('3x prestige');
    expect(body).toContain('heir to a family that prestiged 3 times');
  });

  it('a company the heir founded and still holds is counted, the inherited ones are not', () => {
    const s = heir();
    const withOwn = heir({
      companies: [...s.companies, { id: 'own', name: 'Own', type: 'factory', weeklyIncome: 0, foundedWeek: 1_900 }] as never,
    });
    expect(generateObituary(withOwn).body).toContain('founded 1 company');
  });

  it('a company founded and since sold still counts, through the founding counter', () => {
    const s = heir();
    const sold = heir({
      lifetimeStatistics: { ...s.lifetimeStatistics!, totalCompaniesOwned: 2 },
    });
    expect(generateObituary(sold).body).toContain('founded 2 companies');
  });

  it('a first-life founder keeps the old wording', () => {
    const first = createTestGameState({
      weeksLived: 2_000,
      deathReason: 'health',
      generationNumber: 1,
      companies: [{ id: 'c1', name: 'C1', type: 'factory', weeklyIncome: 0, foundedWeek: 5 }] as never,
      prestige: { ...base.prestige!, prestigeLevel: 2, totalPrestiges: 2 },
    });
    const { body } = generateObituary(first);
    expect(body).toContain('founded 1 company');
    expect(body).toContain('2x prestige');
  });
});
