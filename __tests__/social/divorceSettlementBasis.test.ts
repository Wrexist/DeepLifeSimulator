/**
 * EDGE-1 / EDGE-2 (swarm pass 2).
 *
 * EDGE-1: the divorce settlement was based on a private net worth that missed
 * crypto, deposits, vehicles, luxury and every non-mortgage debt. Moving cash
 * into BTC before filing cut the bill to the lawyer fee, and an indebted
 * player was billed on gross cash. The basis is now the canonical `netWorth`,
 * floored at 0.
 *
 * EDGE-2: the divorce forced sale kept rooms, decor and the upgrade tier on
 * the unowned record, so a re-buy at list price merged them back in for free.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { calculateDivorceCosts, fileDivorce } from '@/contexts/game/actions/DatingActions';
import { buyPropertyWithMortgage } from '@/contexts/game/actions/RealEstateActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { updateStats } from '@/contexts/game/actions/StatsActions';
import { netWorth } from '@/lib/progress/achievements';
import { PROPERTY_CATALOG } from '@/lib/realEstate/catalog';
import { sellProperty } from '@/lib/realEstate/operations';
import { unownedPropertyRecord } from '@/lib/realEstate/unownedProperty';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Loan, RealEstate, Relationship } from '@/contexts/game/types';

function married(money: number): GameState {
  const spouse = { id: 'sp1', name: 'Robin', type: 'spouse', relationshipScore: 60 } as Relationship;
  const s = createTestGameState({ weeksLived: 400, stats: { money } });
  s.relationships = [spouse];
  s.family = { ...s.family, spouse };
  s.bankSavings = 0;
  return s;
}

function harness(state: GameState) {
  let s = state;
  const set: Dispatch<SetStateAction<GameState>> = (u) => {
    s = typeof u === 'function' ? u(s) : u;
  };
  return { set, get: () => s };
}

describe('EDGE-1: the divorce settlement is based on the canonical net worth', () => {
  it('moving cash into crypto does not shield it from the settlement', () => {
    const cash = married(1_000_000);
    const btc = married(0);
    btc.cryptos = (btc.cryptos ?? []).map((c, i) =>
      i === 0 ? { ...c, owned: 1_000_000 / c.price } : { ...c, owned: 0 },
    );
    expect(Math.round(netWorth(btc))).toBe(Math.round(netWorth(cash)));

    const a = calculateDivorceCosts(cash, 'sp1')!;
    const b = calculateDivorceCosts(btc, 'sp1')!;
    expect(b.totalCost).toBe(a.totalCost); // was 5,000 vs 315,000
    expect(b.totalCost).toBeGreaterThan(100_000);
  });

  it('debts count: the basis never exceeds net worth', () => {
    const s = married(500_000);
    const loan: Loan = {
      id: 'l1', name: 'Personal', principal: 500_000, remaining: 500_000, rateAPR: 0.1, termWeeks: 260,
      weeklyPayment: 2000, startWeek: 0, autoPay: true, type: 'personal', weeksRemaining: 250, interestRate: 0.1,
    };
    s.loans = [loan];
    const costs = calculateDivorceCosts(s, 'sp1')!;
    expect(costs.netWorth).toBeLessThanOrEqual(Math.max(0, netWorth(s))); // was 500,000
  });

  it('an insolvent life settles on 0, never a negative basis', () => {
    const s = married(1_000);
    s.loans = [{
      id: 'l1', name: 'Personal', principal: 900_000, remaining: 900_000, rateAPR: 0.1, termWeeks: 260,
      weeklyPayment: 2000, startWeek: 0, autoPay: true, type: 'personal', weeksRemaining: 250, interestRate: 0.1,
    }];
    const costs = calculateDivorceCosts(s, 'sp1')!;
    expect(costs.netWorth).toBe(0);
    expect(costs.settlement).toBe(0);
  });

  it('fileDivorce charges the same basis the preview quotes (crypto life books the rest as a settlement loan)', () => {
    const s = married(0);
    s.cryptos = (s.cryptos ?? []).map((c, i) =>
      i === 0 ? { ...c, owned: 1_000_000 / c.price } : { ...c, owned: 0 },
    );
    const quoted = calculateDivorceCosts(s, 'sp1')!;
    const h = harness(s);
    expect(fileDivorce(h.get(), h.set, 'sp1', { updateMoney, updateStats }).success).toBe(true);
    const debt = (h.get().loans ?? []).find((l) => l.name === 'Divorce Settlement Debt');
    expect(debt?.principal).toBe(quoted.totalCost);
    expect(quoted.projectedDebt).toBe(quoted.totalCost);
  });
});

describe('EDGE-2: a property force-sold in a divorce loses its improvements', () => {
  const catalog = PROPERTY_CATALOG.find((p) => p.id === 'duplex')!;
  const improved = (): RealEstate => ({
    ...catalog,
    owned: true,
    status: 'owner',
    currentValue: catalog.price,
    purchasePrice: catalog.price,
    interior: ['decor_a', 'decor_b'],
    upgradeLevel: 3,
    rooms: ['gym', 'pool'],
    totalHappinessBonus: 25,
    rentMode: 'commercial',
    launderingFront: true,
  } as RealEstate);

  it('a re-buy at list price does not bring rooms, decor or upgrades back', () => {
    const base = married(0);
    base.realEstate = [improved()];
    const h = harness(base);
    expect(fileDivorce(h.get(), h.set, 'sp1', { updateMoney, updateStats }).success).toBe(true);

    const sold = h.get().realEstate!.find((p) => p.id === 'duplex')!;
    expect(sold.owned).toBe(false);
    expect(sold.interior).toEqual([]);
    expect(sold.upgradeLevel).toBe(0);
    expect(sold.rooms).toBeUndefined();
    expect(sold.totalHappinessBonus).toBeUndefined();
    expect(sold.rentMode).toBeUndefined();
    expect(sold.launderingFront).toBe(false);

    const h2 = harness({ ...h.get(), stats: { ...h.get().stats, money: 5_000_000 } });
    expect(buyPropertyWithMortgage(h2.get(), h2.set, { property: catalog, tier: 'cash', term: '15y', weeklyIncome: 5000 }).success).toBe(true);
    const rebought = h2.get().realEstate!.find((p) => p.id === 'duplex')!;
    expect(rebought.interior).toEqual([]);
    expect(rebought.upgradeLevel).toBe(0);
    expect(rebought.rooms ?? []).toEqual([]);
    expect(rebought.totalHappinessBonus ?? 0).toBe(0);
  });

  it('the shared reset matches what sellProperty writes', () => {
    const p = improved();
    const viaSale = sellProperty([p], p.id, 0).properties[0];
    expect(unownedPropertyRecord(p)).toEqual(viaSale);
  });
});
