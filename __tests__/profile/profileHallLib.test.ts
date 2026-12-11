/**
 * Stage 6 (S2 P1/P2): the pure reads behind the Profile hall and the trophy
 * cabinet.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import {
  achievementProgressCount,
  achievementRarity,
  formatCount,
  profileIdentityLine,
  recentEarnedAchievements,
} from '@/lib/profile/profileHall';

describe('profileIdentityLine', () => {
  it('reads generation, age and the held job', () => {
    const s = createTestGameState();
    s.generationNumber = 2;
    s.date = { ...s.date, age: 45.6 };
    const career = s.careers.find((c) => Array.isArray(c.levels) && c.levels.length > 1)!;
    career.accepted = true;
    career.level = 1;
    s.currentJob = career.id;
    expect(profileIdentityLine(s)).toBe(`Generation 2 · Age 45 · ${career.levels[1].name}`);
  });

  it('says Unemployed with no job, and generation 1 by default', () => {
    const s = createTestGameState();
    s.currentJob = undefined;
    (s as { generationNumber?: number }).generationNumber = undefined;
    expect(profileIdentityLine(s)).toMatch(/^Generation 1 · Age \d+ · Unemployed$/);
  });
});

describe('recentEarnedAchievements', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id, claimed: id !== 'g' }));

  it('only claimed entries, newest unlock stamp first, at most n', () => {
    const unlocks = {
      a: { unlockedAt: 100, age: 20, weeksLived: 10, money: 0, year: 2025 },
      b: { unlockedAt: 500, age: 20, weeksLived: 50, money: 0, year: 2025 },
      c: { unlockedAt: 300, age: 20, weeksLived: 30, money: 0, year: 2025 },
      g: { unlockedAt: 900, age: 20, weeksLived: 90, money: 0, year: 2025 },
    };
    const ids = recentEarnedAchievements(list, unlocks, ['a', 'c', 'b', 'd', 'e', 'f'], 5).map((a) => a.id);
    // g is not claimed; d/e/f have no stamp and fall back to claim order (f newest).
    expect(ids).toEqual(['b', 'c', 'a', 'f', 'e']);
  });

  it('falls back to the claim order when nothing is stamped', () => {
    const ids = recentEarnedAchievements(list, undefined, ['f', 'a', 'c'], 3).map((a) => a.id);
    expect(ids).toEqual(['c', 'a', 'f']);
  });

  it('is empty when nothing is claimed', () => {
    expect(recentEarnedAchievements([{ id: 'x', claimed: false }], undefined, [], 5)).toEqual([]);
  });
});

describe('achievement helpers', () => {
  it('rarity keeps the old rule', () => {
    expect(achievementRarity(0, 0)).toBe('common');
    expect(achievementRarity(100, 0)).toBe('rare');
    expect(achievementRarity(0, 3)).toBe('epic');
    expect(achievementRarity(500, 0)).toBe('legendary');
  });

  it('a counter reads "62 / 100", a boolean reads nothing', () => {
    expect(achievementProgressCount({ progress: 0.62, progressSpec: { kind: 'counter', goal: 100 } })).toEqual({ current: 62, goal: 100 });
    expect(achievementProgressCount({ progress: 3, progressSpec: { kind: 'counter', goal: 100 } })).toEqual({ current: 100, goal: 100 });
    expect(achievementProgressCount({ progress: 1, progressSpec: { kind: 'boolean' } })).toBeNull();
  });

  it('formats big counts short', () => {
    expect(formatCount(62)).toBe('62');
    expect(formatCount(1_000_000)).toBe('1M');
    expect(formatCount(2_500_000_000)).toBe('2.5B');
  });
});
