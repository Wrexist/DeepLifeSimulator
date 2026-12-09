/**
 * ECON-4: selling a financed vehicle confirmed the GROSS price while the sale
 * repaid the auto loan out of the proceeds (and kept any shortfall as debt).
 * `quoteVehicleSale` is now the one computation the screen shows and the sale
 * applies.
 */
import type { Dispatch, SetStateAction } from 'react';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import {
  purchaseVehicleWithAutoLoan,
  quoteVehicleSale,
  sellVehicle,
} from '@/contexts/game/actions/VehicleActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { updateStats } from '@/contexts/game/actions/StatsActions';

function makeStore(initial: GameState) {
  let current = initial;
  const setGameState: Dispatch<SetStateAction<GameState>> = (u) => {
    current = typeof u === 'function' ? (u as (p: GameState) => GameState)(current) : u;
  };
  return { get: () => current, setGameState };
}

function financedCar() {
  const store = makeStore(
    createTestGameState({ hasDriversLicense: true, stats: { money: 100_000, reputation: 0 } }),
  );
  const bought = purchaseVehicleWithAutoLoan(store.get(), store.setGameState, {
    templateId: 'economy_sedan',
    tier: 'low',
    term: '5y',
    weeklyIncome: 5000,
  });
  expect(bought.success).toBe(true);
  const loan = (store.get().loans ?? []).find((l) => l.vehicleId === 'economy_sedan');
  expect(loan).toBeDefined();
  return store;
}

describe('ECON-4 quoteVehicleSale', () => {
  it('net cash equals the money delta of the sale, and the residual stays as debt', () => {
    const store = financedCar();
    const before = store.get();
    const q = quoteVehicleSale(before, 'economy_sedan')!;
    expect(q.loanPayoff).toBeGreaterThan(0);
    expect(q.net).toBeLessThan(q.sellPrice);

    const res = sellVehicle(before, store.setGameState, 'economy_sedan', { updateMoney, updateStats });
    expect(res.success).toBe(true);
    const after = store.get();
    expect(after.stats.money - before.stats.money).toBeCloseTo(q.cashReceived, 6);

    // The car's loan either went away (covered) or shrank to the residual.
    const carLoanId = (before.loans ?? []).find((l) => l.vehicleId === 'economy_sedan')!.id;
    const remainingDebt = (after.loans ?? []).find((l) => l.id === carLoanId)?.remaining ?? 0;
    expect(remainingDebt).toBeCloseTo(q.residualDebt, 6);
    // The message names the cash actually received, not only the gross price.
    expect(res.message).toContain('received');
  });

  it('an underwater sale credits nothing and the message says what is still owed', () => {
    const store = financedCar();
    const s = store.get();
    const loans = (s.loans ?? []).map((l) => (l.vehicleId === 'economy_sedan' ? { ...l, remaining: 1_000_000 } : l));
    const underwater = { ...s, loans };
    const q = quoteVehicleSale(underwater, 'economy_sedan')!;
    expect(q.net).toBe(0);
    expect(q.residualDebt).toBeCloseTo(1_000_000 - q.sellPrice, 6);
    const store2 = makeStore(underwater);
    const res = sellVehicle(underwater, store2.setGameState, 'economy_sedan', { updateMoney, updateStats });
    expect(store2.get().stats.money - underwater.stats.money).toBeCloseTo(q.cashReceived, 6);
    expect(res.message).toContain('still owed');
  });

  it('an unfinanced car quotes the full price', () => {
    const store = makeStore(
      createTestGameState({ hasDriversLicense: true, stats: { money: 100_000, reputation: 0 } }),
    );
    purchaseVehicleWithAutoLoan(store.get(), store.setGameState, {
      templateId: 'economy_sedan', tier: 'cash', term: '5y', weeklyIncome: 5000,
    });
    const q = quoteVehicleSale(store.get(), 'economy_sedan')!;
    expect(q.loanPayoff).toBe(0);
    expect(q.net).toBe(q.sellPrice);
  });
});
