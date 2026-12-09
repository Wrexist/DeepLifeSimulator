/**
 * SOC-3: Generational Wealth (`legacy_wealth`) paid 10% of raw net worth, so a
 * family business was paid twice - carried in kind AND 10% of its value in cash.
 * It now pays 10% of the ESTATE (`estateValue`), on both prestige paths.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { executePrestige, continueAsChild } from '@/lib/prestige/prestigeExecution';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { estateValue } from '@/lib/legacy/inheritance';
import { netWorth } from '@/lib/progress/achievements';

function familyFirm(unlockedBonuses: string[]): GameState {
  const base = createTestGameState();
  const company = { id: 'fam_co', name: 'Family Co', weeklyIncome: 250_000 } as never;
  const state: GameState = {
    ...base,
    weeksLived: 2_600,
    stats: { ...base.stats, money: 1_000 },
    bankSavings: 0,
    loans: [],
    realEstate: [],
    companies: [company],
    familyBusinesses: [{ companyId: 'fam_co', foundedGeneration: 1, generationsHeld: 1, brandValue: 0, reputation: 50 }],
    prestige: { ...base.prestige!, unlockedBonuses },
    family: {
      ...base.family,
      children: [{ id: 'kid1', name: 'Sam', type: 'child', relationshipScore: 80, personality: 'curious', age: 20 } as never],
    },
  };
  return state;
}

describe('legacy_wealth pays a share of the estate, not of carried family businesses (SOC-3)', () => {
  it('the fixture really is a family business worth more than the estate', () => {
    const s = familyFirm([]);
    expect(netWorth(s)).toBeGreaterThanOrEqual(getPrestigeThreshold(0));
    expect(estateValue(s)).toBe(1_000);
  });

  it.each([
    ['prestige reset', (s: GameState) => executePrestige(s, 'reset')],
    ['prestige heir', (s: GameState) => executePrestige(s, 'child', 'kid1')],
    ['death to heir', (s: GameState) => continueAsChild(s, 'kid1')],
  ])('%s: the bonus adds 10%% of the estate', (_name, transition) => {
    const without = transition(familyFirm([]));
    const withBonus = transition(familyFirm(['legacy_wealth']));
    expect(withBonus.stats.money - without.stats.money).toBe(Math.floor(estateValue(familyFirm([])) * 0.1));
  });
});
