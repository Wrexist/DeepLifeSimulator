/**
 * computeInheritance rolls the heirloom with `makeHeirloomRoll(state)`, so the
 * draw folds in the life salt: two lives dying with the same name, generation
 * and estate no longer share one heirloom, while the death-screen preview and
 * the prestige handover (both computeInheritance on the same dying state) agree.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { generateHeirloom, makeHeirloomRoll } from '@/lib/legacy/dynasty';

const death = (lineageId: string) =>
  createTestGameState({
    stats: { money: 60_000_000 },
    weeksLived: 3_000,
    generationNumber: 2,
    lineageId,
  } as never);

function newHeirloom(lineageId: string) {
  const state = death(lineageId);
  const before = new Set((state.dynastyStats?.heirlooms ?? []).map((h) => h.id));
  return computeInheritance(state).updatedDynastyStats.heirlooms.find((h) => !before.has(h.id)) ?? null;
}

describe('heirloom roll folds in the life salt', () => {
  it('computeInheritance draws through makeHeirloomRoll(state)', () => {
    let checked = 0;
    for (let i = 0; i < 24; i++) {
      const state = death(`lineage-${i}`);
      const summary = computeInheritance(state);
      const fresh = newHeirloom(`lineage-${i}`);
      if (!fresh) continue;
      const expected = generateHeirloom(fresh.originalOwner, summary.totalNetWorth, state.generationNumber ?? 1, makeHeirloomRoll(state));
      expect(fresh).toEqual(expected);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('preview and handover agree: the same dying state gives the same heirloom', () => {
    expect(newHeirloom('lineage-a')).toEqual(newHeirloom('lineage-a'));
  });

  it('different lives with the same name, generation and estate are not locked to one draw', () => {
    const outcomes = new Set(
      Array.from({ length: 24 }, (_, i) => JSON.stringify(newHeirloom(`lineage-${i}`))),
    );
    expect(outcomes.size).toBeGreaterThan(1);
  });
});
