/**
 * Tests the hook's REAL grouping (`groupAchievements`), not a copy of it.
 *
 * This file used to reimplement the grouping in a local `compute()`. The copy
 * had drifted from the hook (no gold filter, first unclaimed entry per group
 * only), so it could not fail when the hook changed (swarm pass 2, STAB-8).
 */
import { groupAchievements } from './useAchievements';
import { achievements } from '@/src/features/onboarding/achievementsData';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

const groupOf = (id: string) => {
  const a = achievements.find((x) => x.id === id);
  if (!a) throw new Error(`no achievement ${id}`);
  return a.group ?? a.id.split('_')[0];
};

describe('groupAchievements (useAchievements)', () => {
  it('returns every catalogue entry, in catalogue order, when nothing is claimed', () => {
    const list = groupAchievements(createTestGameState(), []);
    expect(list.map((a) => a.id)).toEqual(achievements.map((a) => a.id));
  });

  it('hides a gold achievement claimed on this device, and only that one', () => {
    expect(groupOf('gold_hoarder')).toBe('gold');
    const list = groupAchievements(createTestGameState(), ['gold_hoarder', 'wealth_1m']);
    const ids = list.map((a) => a.id);
    expect(ids).not.toContain('gold_hoarder');
    expect(ids).toContain('gold_collector');
    // The device-wide list only hides GOLD entries; a non-gold id in it is ignored.
    expect(ids).toContain('wealth_1m');
    expect(list).toHaveLength(achievements.length - 1);
  });

  it('stacks a group with stackIndex / stackSize, and nextTitle skips claimed entries', () => {
    const wealthSize = achievements.filter((a) => groupOf(a.id) === 'wealth').length;
    const before = groupAchievements(createTestGameState(), []);
    const first = before.find((a) => a.id === 'wealth_1m');
    expect(first).toMatchObject({ stackIndex: 0, stackSize: wealthSize, claimed: false });
    expect(first?.nextTitle).toBe(achievements.find((a) => a.id === 'wealth_10m')?.title);

    const after = groupAchievements(
      createTestGameState({ claimedProgressAchievements: ['wealth_1m', 'wealth_10m'] }),
      [],
    );
    const claimedFirst = after.find((a) => a.id === 'wealth_1m');
    // Claimed entries stay in the list (the UI shows completed ones), marked claimed.
    expect(claimedFirst).toMatchObject({ stackIndex: 0, claimed: true });
    // wealth_10m is claimed too, so the NEXT unclaimed one is wealth_100m.
    expect(claimedFirst?.nextTitle).toBe(achievements.find((a) => a.id === 'wealth_100m')?.title);
    expect(after.find((a) => a.id === 'wealth_10m')).toMatchObject({ stackIndex: 1, claimed: true });
  });

  it('the last entry of a group has no nextTitle', () => {
    const list = groupAchievements(createTestGameState(), []);
    const wealth = list.filter((a) => a.group === 'wealth');
    expect(wealth[wealth.length - 1].nextTitle).toBeUndefined();
  });

  it('progress is the shared achievementProgress value (money drives the wealth ladder)', () => {
    const rich = createTestGameState({ stats: { money: 2_000_000 } });
    const list = groupAchievements(rich, []);
    expect(list.find((a) => a.id === 'wealth_1m')?.progress).toBeGreaterThanOrEqual(1);
    expect(list.find((a) => a.id === 'wealth_100b')?.progress).toBeLessThan(1);
  });
});
