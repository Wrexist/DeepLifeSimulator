/**
 * ECON-7: `company.ts::createCompany` wrote `prev.stats.money - cost` with no
 * re-check inside its updater, so a same-batch double tap from any caller
 * founded the company once and charged twice. That legacy copy had no UI
 * caller and is deleted (jury D10-L3, 2026-12-09); these assertions now run
 * against the live path every screen uses, `actions/CompanyActions.createCompany`,
 * which gates, debits and grants in one updater (CLAUDE.md §4.4).
 */
import type React from 'react';
import type { GameState } from '@/contexts/game/types';
import { createCompany as createCompanyAction } from '@/contexts/game/actions/CompanyActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { COMPANY_FOUNDING_COST } from '@/contexts/game/companyUpgradeCatalog';
import { createTestGameState } from '../helpers/createTestGameState';

const createCompany = (
  state: GameState,
  setState: React.Dispatch<React.SetStateAction<GameState>>,
  type: string,
) => createCompanyAction(state, setState, type, { updateMoney });

function batched(initial: GameState) {
  let state = initial;
  const queue: ((p: GameState) => GameState)[] = [];
  const setState = ((u: unknown) => {
    if (typeof u === 'function') queue.push(u as (p: GameState) => GameState);
    else state = u as GameState;
  }) as Parameters<typeof createCompany>[1];
  const flush = () => {
    for (const u of queue.splice(0)) state = u(state);
    return state;
  };
  return { setState, flush };
}

describe('ECON-7 createCompany is atomic', () => {
  const base = createTestGameState();
  const fresh = (money: number) =>
    createTestGameState({
      stats: { ...base.stats, money },
      economy: { ...base.economy, priceIndex: 1 },
      educations: [{ id: 'entrepreneurship', name: 'Entrepreneurship', description: '', cost: 0, duration: 0, completed: true }],
      companies: [],
    });

  it('two same-batch taps found one company and charge once', () => {
    const cost = COMPANY_FOUNDING_COST.factory;
    const snapshot = fresh(cost * 3);
    const { setState, flush } = batched(snapshot);
    createCompany(snapshot, setState, 'factory');
    createCompany(snapshot, setState, 'factory');
    const after = flush();
    expect((after.companies ?? []).filter((c) => c.id === 'factory')).toHaveLength(1);
    expect(snapshot.stats.money - after.stats.money).toBe(cost);
  });

  it('never drives money negative when funds ran out earlier in the batch', () => {
    const cost = COMPANY_FOUNDING_COST.factory;
    const snapshot = fresh(cost);
    const { setState, flush } = batched(snapshot);
    // Drain the cash in an earlier same-batch update.
    setState((p: GameState) => ({ ...p, stats: { ...p.stats, money: 0 } }));
    createCompany(snapshot, setState, 'factory');
    const after = flush();
    expect(after.stats.money).toBe(0);
    expect(after.companies ?? []).toHaveLength(0);
  });
});
