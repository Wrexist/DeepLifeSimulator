/**
 * SOC-6 on the real tick (swarm 3 U2-1). `reconcileChildBondsAfterTick` existed
 * but nothing on the week loop called it, so the weekly social passes moved only
 * the Contacts copy of a child's bond and the Family copy (the authoritative
 * one) never moved: the two drifted apart every week. Checked over ten weeks of
 * the real tick (earlyGameSim), not a stub.
 */
import { runPersona } from '../helpers/earlyGameSim';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    discardSlot: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

jest.setTimeout(300_000);

const bonds = (s: GameState): { family?: number; contact?: number } => ({
  family: (s.family?.children ?? []).find((c) => c?.id === 'kid')?.relationshipScore,
  contact: (s.relationships ?? []).find((r) => r?.id === 'kid')?.relationshipScore,
});

describe('SOC-6: child bond reconciled on the weekly tick', () => {
  it('keeps the Family and Contacts copies equal for ten weeks, moving from the Family bond', async () => {
    const seen: { family?: number; contact?: number }[] = [];
    const result = await runPersona({
      name: 'child bond reconcile',
      weeks: 10,
      seed: 7,
      scenarioId: 'food_courier',
      policy: (ctx) => {
        if (ctx.week > 0) seen.push(bonds(ctx.state()));
      },
      mutateSeed: (s: GameState) => {
        const w = s.weeksLived || 0;
        const child = {
          id: 'kid',
          name: 'Sam',
          type: 'child',
          relationshipScore: 62,
          personality: 'kind',
          gender: 'male',
          age: 8,
        } as Relationship;
        // Drifted on purpose: Family says 80, Contacts says 62.
        const fam = { ...child, relationshipScore: 80, birthWeeksLived: w - 8 * 52 } as ChildInfo;
        return {
          ...s,
          stats: { ...s.stats, money: 20_000 },
          relationships: [...(s.relationships || []), child],
          family: { ...s.family, children: [fam] },
        };
      },
    });
    seen.push(bonds(result.finalState));

    expect(seen.length).toBeGreaterThanOrEqual(10);
    for (const b of seen) {
      expect(typeof b.family).toBe('number');
      // Failed before: the Contacts copy decayed from 62 while Family stayed 80.
      expect(b.contact).toBe(b.family);
    }
    // The Family bond is the base: it starts from 80, not from the Contacts 62,
    // and the weekly passes are counted on it (it does not sit frozen at 80
    // unless the passes moved nothing at all).
    const first = seen[0].family as number;
    expect(first).toBeGreaterThan(70);
    const last = seen[seen.length - 1].family as number;
    expect(last).toBeGreaterThanOrEqual(0);
    expect(last).toBeLessThanOrEqual(100);
    // Measured on this seed: the weekly passes took 4 points off over ten
    // weeks, and those points came off the Family bond (80 -> 76), not off a
    // separate Contacts copy that drifted on its own.
    expect(last).toBeLessThan(first);
  });
});
