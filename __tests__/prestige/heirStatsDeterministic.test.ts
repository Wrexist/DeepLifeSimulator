/**
 * SOC-7: the heir's base stats were drawn with Math.random(), so killing the
 * app on the death screen and continuing again re-rolled the heir. They are a
 * function of the child and the parent's state now.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { continueAsChild } from '@/lib/prestige/prestigeExecution';
import { calculateChildStats } from '@/lib/prestige/childStats';
import { defaultPrestigeData } from '@/lib/prestige/prestigeTypes';

function parent(weeksLived = 2_600): GameState {
  const base = createTestGameState({ weeksLived });
  return {
    ...base,
    family: {
      ...base.family,
      children: [{ id: 'kid1', name: 'Sam', type: 'child', relationshipScore: 80, personality: 'curious', age: 20 } as never],
    },
  };
}

describe('heir starting stats are deterministic (SOC-7)', () => {
  it('continuing as the same heir twice gives identical stats', () => {
    const a = continueAsChild(parent(), 'kid1');
    const b = continueAsChild(parent(), 'kid1');
    expect(a.stats).toEqual(b.stats);
  });

  it('calculateChildStats is a pure function of its inputs, and never calls Math.random', () => {
    const spy = jest.spyOn(Math, 'random');
    const s = parent();
    const child = s.family!.children![0];
    const first = calculateChildStats(child, s, defaultPrestigeData);
    const second = calculateChildStats(child, s, defaultPrestigeData);
    expect(second).toEqual(first);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('still varies between lives (the roll is keyed, not constant)', () => {
    const child = parent().family!.children![0];
    const seen = new Set<string>();
    for (let w = 2_600; w < 2_640; w++) {
      const st = calculateChildStats(child, parent(w), defaultPrestigeData);
      seen.add(`${st.health}:${st.happiness}:${st.energy}:${st.fitness}`);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});
