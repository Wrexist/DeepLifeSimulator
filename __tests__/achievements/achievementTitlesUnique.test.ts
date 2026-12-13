/**
 * Swarm 3 TXT-10: two achievements were both called "Survivor" and two
 * "Brand Ambassador", so the toast and the list could not tell them apart.
 */
import { achievements as ACHIEVEMENTS } from '@/src/features/onboarding/achievementsData';

describe('achievement copy', () => {
  it('every title is unique', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const a of ACHIEVEMENTS) {
      const prev = seen.get(a.title);
      if (prev) dupes.push(`${a.title}: ${prev} / ${a.id}`);
      seen.set(a.title, a.id);
    }
    expect(dupes).toEqual([]);
  });

  it('every description ends with a full stop', () => {
    const bare = ACHIEVEMENTS.filter(a => !/[.?]$/.test(a.description.trim())).map(a => a.id);
    expect(bare).toEqual([]);
  });
});
