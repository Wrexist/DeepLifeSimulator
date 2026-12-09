/**
 * SOC-8: both prestige builders rebuild `relationships` from scratch, and a
 * pregnancy lives only on the partner/spouse record, so prestiging while
 * expecting erased a named, announced baby without a word. Prestige now waits
 * for the birth, like every other path that would remove the record.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState, Relationship } from '@/contexts/game/types';
import { executePrestige, prestigePregnancyBlock } from '@/lib/prestige/prestigeExecution';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { pregnancyBlocksSplitMessage } from '@/lib/dating/familyPlanning';

function richWith(partner: Partial<Relationship> | null): GameState {
  const base = createTestGameState({ stats: { money: getPrestigeThreshold(0) + 1_000_000 }, weeksLived: 2_600 });
  const relationships: Relationship[] = [...(base.relationships ?? [])];
  if (partner) {
    relationships.push({
      id: 'spouse-1', name: 'Alex', type: 'spouse', relationshipScore: 90,
      personality: 'caring', gender: 'female', age: 40, ...partner,
    } as Relationship);
  }
  return {
    ...base,
    relationships,
    family: {
      ...base.family,
      children: [{ id: 'kid1', name: 'Sam', type: 'child', relationshipScore: 80, personality: 'curious', age: 20 } as never],
    },
  };
}

describe('prestige waits for an expected baby (SOC-8)', () => {
  it.each([['reset' as const, undefined], ['child' as const, 'kid1']])(
    '%s path is a no-op while a spouse is pregnant',
    (path, childId) => {
      const state = richWith({ isPregnant: true, pregnancyStartWeek: 2_590 });
      expect(executePrestige(state, path, childId)).toBe(state);
    },
  );

  it('a pregnant partner (not only a spouse) blocks too', () => {
    const state = richWith({ type: 'partner', isPregnant: true });
    expect(executePrestige(state, 'reset')).toBe(state);
  });

  it('names the reason with the shared family-planning copy', () => {
    expect(prestigePregnancyBlock(richWith({ isPregnant: true }))).toBe(pregnancyBlocksSplitMessage('Alex'));
    expect(prestigePregnancyBlock(richWith({ isPregnant: false }))).toBeNull();
    expect(prestigePregnancyBlock(richWith(null))).toBeNull();
  });

  it('prestige still runs when nobody is expecting', () => {
    const state = richWith({ isPregnant: false });
    expect(executePrestige(state, 'reset')).not.toBe(state);
  });
});
