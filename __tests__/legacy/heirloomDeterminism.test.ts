/**
 * RACE-2 (swarm pass 2): heirlooms were rolled with an unseeded die, so the
 * death screen's preview (`computeInheritance` in DeathPopup) and the heir
 * handover (`computeInheritance` in `executePrestige`) drew independently and
 * could disagree on the heir's legacy bonuses, and a reload re-rolled them.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { generateHeirloom, makeHeirloomRoll } from '@/lib/legacy/dynasty';

/** A $60M estate: heirloom chance is the 50% cap, rarity rare or legendary. */
const richDeath = () =>
  createTestGameState({
    stats: { money: 60_000_000 },
    weeksLived: 3_000,
    generationNumber: 2,
    lineageId: 'lineage-race2',
  } as never);

describe('RACE-2: the heirloom is a function of the dying state', () => {
  let spy: jest.SpyInstance | undefined;
  afterEach(() => spy?.mockRestore());

  it('computeInheritance gives the same summary whatever Math.random returns', () => {
    const state = richDeath();
    spy = jest.spyOn(Math, 'random').mockReturnValue(0.9);
    const first = computeInheritance(state);
    spy.mockReturnValue(0.1);
    const second = computeInheritance(state);
    expect(second.legacyBonuses).toEqual(first.legacyBonuses);
    expect(second.updatedDynastyStats.heirlooms).toEqual(first.updatedDynastyStats.heirlooms);
  });

  it('generateHeirloom never touches Math.random or the clock', () => {
    spy = jest.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('unseeded draw');
    });
    const now = jest.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('clock read');
    });
    try {
      for (let nw = 1_000_000; nw <= 200_000_000; nw *= 3) {
        expect(() => generateHeirloom('Ada', nw, 2)).not.toThrow();
        expect(() => generateHeirloom('Ada', nw, 2, makeHeirloomRoll(richDeath()))).not.toThrow();
      }
    } finally {
      now.mockRestore();
    }
  });

  it('the same arguments give the same heirloom, id included; different lives can differ', () => {
    const a = generateHeirloom('Ada', 60_000_000, 2);
    const b = generateHeirloom('Ada', 60_000_000, 2);
    expect(b).toEqual(a);

    // Across many names the 50% chance is actually exercised both ways.
    const found = Array.from({ length: 40 }, (_, i) => generateHeirloom(`Heir ${i}`, 60_000_000, 2)).filter(Boolean);
    expect(found.length).toBeGreaterThan(5);
    expect(found.length).toBeLessThan(35);
    for (const h of found) expect(h!.id).toMatch(/^heirloom_g2_[0-9a-z]+$/);
  });

  it('a seeded roll from the life salt is stable too', () => {
    const roll1 = makeHeirloomRoll(richDeath());
    const roll2 = makeHeirloomRoll(richDeath());
    expect(generateHeirloom('Ada', 60_000_000, 2, roll1)).toEqual(generateHeirloom('Ada', 60_000_000, 2, roll2));
  });
});
