/**
 * PLAY-8: the rotation offered challenges that could not be finished in their
 * 4-week window - "Reach age 60+" to a 20-year-old, $100K cash and 50K
 * followers at $4.7K net worth.
 */
import { getOrRotateWeeklyChallenge, isChallengeFeasible, ROTATION_GAME_WEEKS } from '@/lib/challenges/weeklyChallenges';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

function freshTwenty(weeksLived: number, lineageId: string) {
  const s = createTestGameState();
  return {
    ...s,
    lineageId,
    date: { ...s.date, age: 20 },
    weeksLived,
    lifeStartWeek: 104,
    stats: { ...s.stats, money: 4_700 },
    bankSavings: 0,
    weeklyChallenge: undefined,
  };
}

describe('weekly challenge feasibility', () => {
  it('a fresh age-20 life is never offered The Survivor or Influencer Life', () => {
    const seen = new Set<string>();
    for (const lineage of ['life-a', 'life-b', 'life-c']) {
      for (let k = 0; k < 50; k++) {
        const c = getOrRotateWeeklyChallenge(freshTwenty(104 + k * ROTATION_GAME_WEEKS, lineage));
        if (c) seen.add(c.challengeId);
      }
    }
    expect(seen.has('wc_survivor')).toBe(false);
    expect(seen.has('wc_influencer')).toBe(false);
    expect(seen.size).toBeGreaterThan(0);
  });

  it('The Survivor becomes feasible once age 60 is inside the window', () => {
    const s = freshTwenty(104, 'x');
    const old = { ...s, date: { ...s.date, age: 59.97 }, stats: { ...s.stats, money: 50_000 } };
    expect(isChallengeFeasible('wc_survivor', old)).toBe(true);
    expect(isChallengeFeasible('wc_survivor', s)).toBe(false);
  });
});
