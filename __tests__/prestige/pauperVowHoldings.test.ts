/**
 * LATE-12 (swarm pass 2): Pauper's Vow ("Begin with $0") zeroed the cash only.
 * The prestige shop's starting portfolio ($50k of shares), starting house and
 * starting company survived, and each sold for cash on day one.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { applyStartingBonuses } from '@/lib/prestige/applyBonuses';
import { applyTrialEffectsToNewLife } from '@/lib/dynasty/trials';

const HEAD_START = ['starting_investment_portfolio', 'starting_real_estate', 'starting_company'];

describe("LATE-12: Pauper's Vow forfeits the starting holdings too", () => {
  it('premise: the bonuses grant shares, a house and a company', () => {
    const life = applyStartingBonuses(createTestGameState({ companies: [], realEstate: [] }), HEAD_START);
    expect(life.stocks?.holdings.length ?? 0).toBeGreaterThan(0);
    expect((life.realEstate ?? []).some((p) => p.owned)).toBe(true);
    expect(life.companies.length).toBe(1);
  });

  it('the vow clears them, and the opening cash is $0', () => {
    const life = applyStartingBonuses(createTestGameState({ companies: [], realEstate: [] }), HEAD_START);
    applyTrialEffectsToNewLife(life, ['trial_pauper']);
    expect(life.stats.money).toBe(0);
    expect(life.stocks?.holdings ?? []).toEqual([]);
    expect((life.realEstate ?? []).some((p) => p.owned)).toBe(false);
    expect(life.companies).toEqual([]);
    expect(life.company).toBeUndefined();
  });

  it('a carried family business stays', () => {
    const carried = createTestGameState({
      realEstate: [],
      companies: [{ id: 'bank', name: 'Old Bank', type: 'bank', weeklyIncome: 1_000 }] as never,
      familyBusinesses: [
        { companyId: 'bank', foundedGeneration: 1, generationsHeld: 1, brandValue: 0, reputation: 50 },
      ],
    });
    const life = applyStartingBonuses(carried, HEAD_START);
    expect(life.companies.map((c) => c.id).sort()).toEqual(['bank', 'factory']);
    applyTrialEffectsToNewLife(life, ['trial_pauper']);
    expect(life.companies.map((c) => c.id)).toEqual(['bank']);
    expect(life.company?.id ?? 'bank').toBe('bank');
  });

  it('other Trials leave the holdings alone', () => {
    const life = applyStartingBonuses(createTestGameState({ companies: [], realEstate: [] }), HEAD_START);
    applyTrialEffectsToNewLife(life, ['trial_frail']);
    expect(life.stocks?.holdings.length ?? 0).toBeGreaterThan(0);
    expect(life.companies.length).toBe(1);
  });
});
