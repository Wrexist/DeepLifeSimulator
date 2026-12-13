/**
 * ECO-6 (swarm 3 F1b-3): net worth valued a company on its STORED base income
 * (`company.weeklyIncome x 52 x owner share`), not on what the tick pays it.
 * The paid figure applies the per-company ceiling and every modifier, so a
 * company pushed past its cap counted above anything it could ever pay, and
 * one on a strong Hustle overlay counted below. Net worth gates prestige.
 */
import { netWorth } from '@/lib/progress/achievements';
import { companyIncomeCap, companyWeeklyIncomeFor, companyCountEfficiency } from '@/lib/economy/passiveIncome';
import { createTestGameState } from '../helpers/createTestGameState';
import { createDefaultCompanyOverlay } from '@/lib/business/hustleLogic';
import { initialGameState } from '@/contexts/game/initialState';
import type { Company, GameState } from '@/contexts/game/types';

let uniqueMoney = 9_101;
const nextMoney = () => (uniqueMoney += 17);

const company = (over: Partial<Company> = {}): Company => ({
  id: 'co',
  name: 'Co',
  type: 'factory',
  weeklyIncome: 10_000,
  baseWeeklyIncome: 10_000,
  upgrades: [],
  employees: 0,
  workerSalary: 500,
  workerMultiplier: 1.1,
  marketingLevel: 1,
  miners: {},
  warehouseLevel: 0,
  ...over,
});

function base(companies: Company[], overlays: Record<string, unknown> = {}): GameState {
  const empty = createTestGameState({ stats: { money: 0 }, companies: [], cryptos: [], realEstate: [], loans: [] });
  return createTestGameState({
    stats: { money: nextMoney() },
    companies,
    hustleApp: {
      ...(initialGameState.hustleApp ?? { companies: {}, lifetimeStats: empty.hustleApp!.lifetimeStats }),
      companies: overlays as NonNullable<GameState['hustleApp']>['companies'],
    },
    cryptos: [],
    realEstate: [],
    loans: [],
  });
}

const companyPart = (s: GameState): number => netWorth(s) - netWorth({ ...s, companies: [], stats: { ...s.stats, money: s.stats.money + 1 } }) + 1;

describe('ECO-6: a company is valued on what it pays', () => {
  it('a company stored above its ceiling is valued at the ceiling (failed before: stored x 52)', () => {
    const stored = 1_000_000;
    const s = base([company({ weeklyIncome: stored, baseWeeklyIncome: stored, employees: 0 })]);
    const cap = companyIncomeCap({ employees: 0 });
    expect(stored).toBeGreaterThan(cap);
    expect(companyPart(s)).toBe(cap * 52);
  });

  it('a company on a strong overlay counts the multiplier it is paid', () => {
    const overlay = createDefaultCompanyOverlay('co', 100);
    const strong = { ...overlay, brand: { ...overlay.brand, score: 100 }, marketSharePercent: 40 };
    const s = base([company()], { co: strong });
    const paid = companyWeeklyIncomeFor(s, s.companies[0], companyCountEfficiency(1));
    expect(paid).toBeGreaterThan(10_000);
    expect(companyPart(s)).toBe(paid * 52);
  });

  it('the portfolio-size penalty the tick applies is applied to the value too', () => {
    const cos = [1, 2, 3, 4].map((i) => company({ id: `c${i}` }));
    const s = base(cos);
    expect(companyCountEfficiency(4)).toBeLessThan(1);
    const paidEach = companyWeeklyIncomeFor(s, cos[0], companyCountEfficiency(4));
    expect(companyPart(s)).toBe(paidEach * 52 * 4);
  });

  it('the memo is invalidated by a slice the paid figure reads (family business brand)', () => {
    const s = base([company()]);
    const first = netWorth(s);
    const fb = { ...s, familyBusinesses: [{ companyId: 'co', brandValue: 100, reputation: 50, generationsHeld: 0 }] as unknown as GameState['familyBusinesses'] };
    const paid = companyWeeklyIncomeFor(fb, fb.companies[0], 1);
    if (paid !== 10_000) {
      expect(netWorth(fb)).not.toBe(first);
    } else {
      expect(netWorth(fb)).toBe(first);
    }
  });
});
