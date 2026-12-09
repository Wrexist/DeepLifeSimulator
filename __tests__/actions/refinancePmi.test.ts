/**
 * ECON-5: refinance rebuilt a mortgage's APR without its origination PMI
 * surcharge (or high-down discount), and offered only 1- and 2-year terms.
 */
import type { Dispatch, SetStateAction } from 'react';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { buyPropertyWithMortgage } from '@/contexts/game/actions/RealEstateActions';
import {
  mortgageOriginationAprAdjustment,
  refinanceTermOptions,
  resolveRefinanceLoan,
} from '@/contexts/game/actions/LoanActions';
import { COMMERCIAL_CATALOG } from '@/lib/realEstate/catalog';
import { HIGH_DOWN_APR_DISCOUNT, PMI_APR_SURCHARGE, TERM_OPTIONS_WEEKS } from '@/lib/realEstate/mortgage';

function makeStore(initial: GameState) {
  let current = initial;
  const setGameState: Dispatch<SetStateAction<GameState>> = (u) => {
    current = typeof u === 'function' ? (u as (p: GameState) => GameState)(current) : u;
  };
  return { get: () => current, setGameState };
}

const WEEKLY_INCOME = 50_000;

function boughtWith(tier: 'low' | 'standard' | 'high') {
  const property = COMMERCIAL_CATALOG.find((c) => c.id === 'warehouse')!;
  const base = createTestGameState({ stats: { money: 5_000_000 }, realEstate: [], rental: undefined });
  const store = makeStore(base);
  const r = buyPropertyWithMortgage(base, store.setGameState, {
    property,
    tier,
    term: '30y',
    weeklyIncome: WEEKLY_INCOME,
  });
  expect(r.success).toBe(true);
  const s = store.get();
  const loan = (s.loans ?? []).find((l) => l.type === 'mortgage')!;
  expect(loan).toBeDefined();
  return { state: s, loan };
}

describe('ECON-5 refinance keeps the mortgage origination adjustment', () => {
  it('derives the adjustment from the down-payment tier', () => {
    const low = boughtWith('low');
    expect(mortgageOriginationAprAdjustment(low.state, low.loan)).toBeCloseTo(PMI_APR_SURCHARGE, 9);
    const std = boughtWith('standard');
    expect(mortgageOriginationAprAdjustment(std.state, std.loan)).toBe(0);
    const high = boughtWith('high');
    expect(mortgageOriginationAprAdjustment(high.state, high.loan)).toBeCloseTo(-HIGH_DOWN_APR_DISCOUNT, 9);
  });

  it.each(['low', 'standard', 'high'] as const)(
    'a %s-tier mortgage refinanced the same week at the same term keeps its origination APR',
    (tier) => {
      const { state, loan } = boughtWith(tier);
      const r = resolveRefinanceLoan(state, loan.id, TERM_OPTIONS_WEEKS['30y'], WEEKLY_INCOME);
      expect(r.ok).toBe(true);
      const refi = (r.next.loans ?? []).find((l) => l.id === loan.id)!;
      expect(refi.rateAPR).toBeGreaterThanOrEqual(loan.rateAPR - 1e-9);
      expect(refi.rateAPR).toBeCloseTo(loan.rateAPR, 9);
    },
  );

  it('offers mortgage-length terms for a mortgage', () => {
    const weeks = refinanceTermOptions('mortgage').map((t) => t.weeks);
    expect(weeks).toEqual(expect.arrayContaining(Object.values(TERM_OPTIONS_WEEKS)));
    expect(refinanceTermOptions('personal').map((t) => t.weeks)).toEqual([52, 104]);
  });
});
