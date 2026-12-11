/**
 * weekReaction (immersive Stage 5, SYSTEM 3.8): the ONE glow region the Home
 * stage lights when a week lands, picked from committed state only.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState, Relationship } from '@/contexts/game/types';
import { weekReaction } from '@/lib/home/weekReaction';

function withCareer(state: GameState, earnings: number): GameState {
  const ls = state.lifetimeStatistics!;
  return {
    ...state,
    lifetimeStatistics: {
      ...ls,
      careerHistory: [{ job: 'janitor', weeks: 1, earnings, startWeek: 0 }],
    },
  };
}

function rel(id: string, score: number, type: Relationship['type'] = 'friend'): Relationship {
  return {
    id,
    name: id,
    type,
    relationshipScore: score,
    personality: 'kind',
    gender: 'female',
    age: 30,
  };
}

const RENTAL: GameState['rental'] = { tierId: 'rented-apartment', startedWeek: 0 };

describe('weekReaction', () => {
  const base = createTestGameState();

  it('is quiet when nothing consequential happened', () => {
    expect(weekReaction(base, base)).toEqual({ region: null, tone: 'warm' });
  });

  it('arrears opened -> window, cold', () => {
    const prev = createTestGameState({ overdueBalance: 0 });
    const next = createTestGameState({ overdueBalance: 120 });
    expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'cold' });
  });

  it('arrears that were already open do not re-fire the cold window', () => {
    const prev = createTestGameState({ overdueBalance: 50 });
    const next = createTestGameState({ overdueBalance: 120 });
    expect(weekReaction(prev, next).tone).toBe('warm');
  });

  it('payday (career earnings grew) -> screen', () => {
    const prev = withCareer(base, 100);
    const next = withCareer(base, 210);
    expect(weekReaction(prev, next)).toEqual({ region: 'screen', tone: 'warm' });
  });

  it('a week with no paid work is not a payday', () => {
    const prev = withCareer(base, 100);
    expect(weekReaction(prev, withCareer(base, 100)).region).toBeNull();
  });

  it('rent cleared (a tenancy and no arrears) -> window, warm', () => {
    const prev = createTestGameState({ rental: RENTAL });
    const next = createTestGameState({ rental: RENTAL, overdueBalance: 0 });
    expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'warm' });
  });

  it('a bond crossing into close -> lamp', () => {
    const prev = createTestGameState({ relationships: [rel('a', 58)] });
    const next = createTestGameState({ relationships: [rel('a', 61)] });
    expect(weekReaction(prev, next)).toEqual({ region: 'lamp', tone: 'warm' });
  });

  it('a bond crossing close -> trusted also lights the lamp', () => {
    const prev = createTestGameState({ relationships: [rel('a', 78)] });
    const next = createTestGameState({ relationships: [rel('a', 81)] });
    expect(weekReaction(prev, next).region).toBe('lamp');
  });

  it('movement inside a band, below close, a child, or somebody new does not light the lamp', () => {
    const cases: [Relationship[], Relationship[]][] = [
      [[rel('a', 62)], [rel('a', 66)]],
      [[rel('a', 30)], [rel('a', 50)]],
      [[rel('c', 50, 'child')], [rel('c', 70, 'child')]],
      [[], [rel('new', 90)]],
    ];
    for (const [before, after] of cases) {
      const prev = createTestGameState({ relationships: before });
      const next = createTestGameState({ relationships: after });
      expect(weekReaction(prev, next).region).toBeNull();
    }
  });

  describe('priority: the most consequential one only', () => {
    it('arrears beat payday, rent and a bond', () => {
      const prev = withCareer(createTestGameState({ rental: RENTAL, overdueBalance: 0, relationships: [rel('a', 58)] }), 100);
      const next = withCareer(createTestGameState({ rental: RENTAL, overdueBalance: 40, relationships: [rel('a', 61)] }), 200);
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'cold' });
    });

    it('payday beats rent and a bond', () => {
      const prev = withCareer(createTestGameState({ rental: RENTAL, relationships: [rel('a', 58)] }), 100);
      const next = withCareer(createTestGameState({ rental: RENTAL, relationships: [rel('a', 61)] }), 200);
      expect(weekReaction(prev, next).region).toBe('screen');
    });

    it('rent beats a bond', () => {
      const prev = createTestGameState({ rental: RENTAL, relationships: [rel('a', 58)] });
      const next = createTestGameState({ rental: RENTAL, relationships: [rel('a', 61)] });
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'warm' });
    });

    it('a tenancy in arrears that were already open is not "rent cleared"', () => {
      const prev = createTestGameState({ rental: RENTAL, overdueBalance: 30, relationships: [rel('a', 58)] });
      const next = createTestGameState({ rental: RENTAL, overdueBalance: 60, relationships: [rel('a', 61)] });
      expect(weekReaction(prev, next).region).toBe('lamp');
    });
  });

  it('tolerates missing slices (old saves)', () => {
    const bare = { ...base, lifetimeStatistics: undefined, relationships: undefined } as unknown as GameState;
    expect(weekReaction(bare, bare)).toEqual({ region: null, tone: 'warm' });
  });
});
