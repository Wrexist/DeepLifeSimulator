/**
 * LATE-7 (swarm pass 2, 2026-12-09): founding a company must count in
 * `lifetimeStatistics.totalCompaniesOwned` (the "Founded" stat).
 *
 * `trackNewCompany` had no caller, so the Statistics app read "Companies 0",
 * the "Founded N companies" milestone never appeared, and the Founder
 * contracts fell back to companies held right now.
 */
import type { Dispatch, SetStateAction } from 'react';
import { createTestGameState } from '../helpers/createTestGameState';
import { createCompany } from '@/contexts/game/actions/CompanyActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { buildMilestones } from '@/lib/statistics/milestones';
import { readMetric } from '@/lib/legacy/contracts';
import type { GameState } from '@/contexts/game/types';

function found(snapshot: GameState, type: string): GameState {
  let updater: ((prev: GameState) => GameState) | undefined;
  const setGameState: Dispatch<SetStateAction<GameState>> = (u) => {
    if (typeof u === 'function') updater = u as (prev: GameState) => GameState;
  };
  const res = createCompany(snapshot, setGameState, type, { updateMoney });
  expect(res.success).toBe(true);
  if (!updater) throw new Error('no updater');
  return updater(snapshot);
}

const foundable = (over: Partial<GameState> = {}): GameState =>
  createTestGameState({
    stats: { money: 5_000_000 },
    companies: [],
    educations: [
      { id: 'entrepreneurship', name: 'Entrepreneurship', description: '', cost: 0, duration: 0, completed: true },
    ],
    economy: { priceIndex: 1 },
    ...over,
  } as never);

describe('LATE-7: founding a company counts as founded', () => {
  it('createCompany bumps lifetimeStatistics.totalCompaniesOwned to 1', () => {
    const after = found(foundable(), 'factory');
    expect(after.lifetimeStatistics?.totalCompaniesOwned).toBe(1);
    expect(buildMilestones(after).some((m) => m.id === 'first-company')).toBe(true);
  });

  it('works on a save with no lifetimeStatistics at all', () => {
    const after = found(foundable({ lifetimeStatistics: undefined }), 'factory');
    expect(after.lifetimeStatistics?.totalCompaniesOwned).toBe(1);
  });

  it('a double-invoked updater counts once', () => {
    const snapshot = foundable();
    let updater: ((prev: GameState) => GameState) | undefined;
    createCompany(
      snapshot,
      (u) => {
        if (typeof u === 'function') updater = u as (prev: GameState) => GameState;
      },
      'factory',
      { updateMoney },
    );
    const once = updater!(snapshot);
    const twice = updater!(once);
    expect(twice.lifetimeStatistics?.totalCompaniesOwned).toBe(1);
  });

  it('selling the company does not lower Founder contract progress', () => {
    const after = found(foundable(), 'factory');
    const sold: GameState = { ...after, companies: [], company: undefined };
    expect(readMetric(sold, 'companiesFounded')).toBe(1);
  });
});
