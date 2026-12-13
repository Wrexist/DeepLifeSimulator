/**
 * SOC-7 (swarm 3): the Legacy Pass names how XP is earned, from the same table
 * the game awards from, and that table holds no source nothing awards.
 */
import { LEGACY_PASS_XP, legacyPassXpSourcesLine } from '@/lib/legacyPass/legacyPass';

describe('Legacy Pass XP sources', () => {
  it('the explainer names every source with its number', () => {
    const line = legacyPassXpSourcesLine();
    for (const value of Object.values(LEGACY_PASS_XP)) expect(line).toContain(`(${value})`);
    expect(line).toMatch(/daily challenge/);
    expect(line).toMatch(/weekly challenges/);
    expect(line).toMatch(/achievements/);
    expect(line).toMatch(/prestige/);
    expect(line).not.toMatch(/!/);
  });

  it('carries no milestone source, which nothing awarded', () => {
    expect(Object.keys(LEGACY_PASS_XP)).toEqual(['dailyChallenge', 'weeklyChallenge', 'achievement', 'prestige']);
  });
});
