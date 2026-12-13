/**
 * SOC-3 (swarm 3, owner decision 2): every dating counter achievement must be
 * reachable in ONE life. The counters start empty each life and the deck shows
 * each of the `DATING_PROFILES` once, filtered by who the player is seeking, so
 * the smallest single-orientation deck bounds every goal.
 */
import { achievements as ACHIEVEMENTS } from '@/src/features/onboarding/achievementsData';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';

const DATING_COUNTER_IDS = [
  'social_dating_first_match',
  'social_dating_casanova',
  'relationship_serial_dater',
  'spark_first_swipe',
  'spark_first_match',
  'spark_serial_swiper',
  'spark_heartbreaker',
  'spark_super_liker',
  'spark_celebrity_dater',
];

const smallestDeck = Math.min(
  DATING_PROFILES.filter((p) => p.gender === 'female').length,
  DATING_PROFILES.filter((p) => p.gender === 'male').length,
);

function goalOf(id: string): number {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  expect(a).toBeDefined();
  const spec = a!.progressSpec as { kind: string; goal?: number } | undefined;
  expect(spec?.kind).toBe('counter');
  return spec!.goal!;
}

describe('SOC-3 - dating achievement goals fit one life', () => {
  it('the smallest deck is the 25 the goals were sized to', () => {
    expect(smallestDeck).toBe(25);
  });

  it.each(DATING_COUNTER_IDS)('%s needs no more than one deck holds', (id) => {
    expect(goalOf(id)).toBeLessThanOrEqual(smallestDeck);
  });

  it('the tiers still climb', () => {
    expect(goalOf('social_dating_first_match')).toBeLessThan(goalOf('social_dating_casanova'));
    expect(goalOf('social_dating_casanova')).toBeLessThan(goalOf('relationship_serial_dater'));
    expect(goalOf('spark_first_match')).toBeLessThan(goalOf('spark_heartbreaker'));
    expect(goalOf('spark_heartbreaker')).toBeLessThan(goalOf('spark_celebrity_dater'));
  });

  it('the description states the goal', () => {
    for (const id of DATING_COUNTER_IDS) {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      const goal = goalOf(id);
      if (goal > 1) expect(a.description).toContain(String(goal));
    }
  });

  it('at the 0.95 odds cap, liking the smallest deck reaches the top match goal almost always', () => {
    // Binomial tail P(X >= goal) for n = 25, p = 0.95.
    const n = smallestDeck;
    const p = 0.95;
    const goal = goalOf('spark_celebrity_dater');
    const choose = (a: number, b: number) => {
      let r = 1;
      for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i;
      return r;
    };
    let tail = 0;
    for (let k = goal; k <= n; k++) tail += choose(n, k) * p ** k * (1 - p) ** (n - k);
    expect(tail).toBeGreaterThan(0.9);
  });
});
