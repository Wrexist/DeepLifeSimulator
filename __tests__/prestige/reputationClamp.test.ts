/**
 * SOC-11: `starting_reputation` (+10) and `legacy_reputation` (+20) added
 * without a clamp, so an heir who already sat at 100 from the Dynasty Tree
 * started at 130. Reputation is a 0-100 stat.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { applyStartingBonuses, applyLegacyBonuses } from '@/lib/prestige/applyBonuses';

describe('starting reputation bonuses respect the 0-100 stat (SOC-11)', () => {
  it.each([95, 100])('from %i, both bonuses never exceed 100', (start) => {
    const state = createTestGameState({ stats: { reputation: start } });
    const bonuses = ['starting_reputation', 'legacy_reputation'];
    const previous = createTestGameState({ stats: { reputation: 5 } });
    const afterStart = applyStartingBonuses(state, bonuses);
    expect(afterStart.stats.reputation).toBeLessThanOrEqual(100);
    const afterLegacy = applyLegacyBonuses(afterStart, bonuses, 0, previous);
    expect(afterLegacy.stats.reputation).toBe(100);
  });

  it('still grants the full bonus below the cap', () => {
    const state = createTestGameState({ stats: { reputation: 10 } });
    const after = applyLegacyBonuses(applyStartingBonuses(state, ['starting_reputation', 'legacy_reputation']), ['starting_reputation', 'legacy_reputation'], 0);
    expect(after.stats.reputation).toBe(40);
  });
});
