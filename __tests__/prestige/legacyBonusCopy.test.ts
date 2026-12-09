import { PRESTIGE_BONUSES } from '@/lib/prestige/prestigeBonuses';

/**
 * SOC-3 follow-up (jury D5): the legacy_* bonuses apply on BOTH next-life
 * paths (heir and same-character reset), so their copy says "your next life",
 * not "future generations".
 */
describe('legacy_* bonus copy matches where they apply', () => {
  const byId = (id: string) => PRESTIGE_BONUSES.find((b) => b.id === id);

  it.each(['legacy_wealth', 'legacy_education', 'legacy_reputation'])('%s says "your next life"', (id) => {
    const bonus = byId(id);
    expect(bonus).toBeDefined();
    expect(bonus?.description).toMatch(/^Your next life starts with/);
    expect(bonus?.description).not.toMatch(/future generations/i);
  });

  it('legacy_wealth names the estate, which is what it pays from', () => {
    expect(byId('legacy_wealth')?.description).toMatch(/10% of the estate/);
  });
});
