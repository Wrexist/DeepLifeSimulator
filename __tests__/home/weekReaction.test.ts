/**
 * weekReaction (immersive Stage 5, SYSTEM 3.8; Immersive 2 IM3-02): the ONE
 * glow region the Home stage lights when a week lands, picked from committed
 * state only. Light marks what CHANGED: a routine payday and routine rent are
 * quiet.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { Career, GameState, RealEstate, Relationship } from '@/contexts/game/types';
import { weekReaction } from '@/lib/home/weekReaction';

type History = NonNullable<GameState['lifetimeStatistics']>['careerHistory'];

function withHistory(state: GameState, careerHistory: History): GameState {
  return { ...state, lifetimeStatistics: { ...state.lifetimeStatistics!, careerHistory } };
}

/** One janitor history entry with `earnings`. */
function withCareer(state: GameState, earnings: number, job = 'janitor', startWeek = 0): GameState {
  return withHistory(state, [{ job, weeks: 1, earnings, startWeek }]);
}

/** Holding job `id` at `level` (salary per rung), optionally with a raise multiplier. */
function holding(state: GameState, id: string, level: number, raiseMultiplier?: number): GameState {
  const career: Career = {
    id,
    levels: [
      { name: 'Junior', salary: 100 },
      { name: 'Senior', salary: 200 },
    ],
    level,
    description: '',
    requirements: {},
    progress: 0,
    applied: true,
    accepted: true,
    ...(raiseMultiplier ? { raiseMultiplier } : {}),
  };
  return { ...state, currentJob: id, careers: [career] };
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

function ownedHome(): RealEstate {
  return {
    id: 'sub-house', name: 'House', price: 300_000, weeklyHappiness: 0, weeklyEnergy: 0,
    owned: true, interior: [], upgradeLevel: 0, currentResidence: true,
  };
}

const RENTAL: GameState['rental'] = { tierId: 'rented-apartment', startedWeek: 0 };
const QUIET = { region: null, tone: 'warm' };

describe('weekReaction: what changed lights, routine is quiet', () => {
  const base = createTestGameState();

  it('is quiet when nothing consequential happened', () => {
    expect(weekReaction(base, base)).toEqual(QUIET);
  });

  describe('routine weeks stay quiet', () => {
    it('a routine payday (same job, same rung) is quiet', () => {
      const prev = withCareer(holding(base, 'janitor', 0), 100);
      const next = withCareer(holding(base, 'janitor', 0), 200);
      expect(weekReaction(prev, next, prev)).toEqual(QUIET);
    });

    it('routine rent on an existing tenancy is quiet', () => {
      const prev = createTestGameState({ rental: RENTAL });
      const next = createTestGameState({ rental: RENTAL, overdueBalance: 0 });
      expect(weekReaction(prev, next, prev)).toEqual(QUIET);
    });

    it('a week with no paid work is not a payday', () => {
      const prev = withCareer(base, 100);
      expect(weekReaction(prev, withCareer(base, 100)).region).toBeNull();
    });

    it('a pay cut is not lit (the light is warm)', () => {
      const since = withCareer(holding(base, 'janitor', 1), 100);
      const prev = withCareer(holding(base, 'janitor', 0), 100);
      const next = withCareer(holding(base, 'janitor', 0), 200);
      expect(weekReaction(prev, next, since)).toEqual(QUIET);
    });
  });

  describe('crises', () => {
    it('arrears opened -> window, cold', () => {
      const prev = createTestGameState({ overdueBalance: 0 });
      const next = createTestGameState({ overdueBalance: 120 });
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'cold' });
    });

    it('arrears that were already open do not re-fire the cold window', () => {
      const prev = createTestGameState({ overdueBalance: 50 });
      const next = createTestGameState({ overdueBalance: 120 });
      expect(weekReaction(prev, next)).toEqual(QUIET);
    });

    it('rent falling behind -> window, cold', () => {
      const prev = createTestGameState({ rental: RENTAL });
      const next = createTestGameState({ rental: { ...RENTAL!, missedWeeks: 1 } });
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'cold' });
    });

    it('losing the job -> screen, cold', () => {
      const prev = holding(base, 'janitor', 0);
      const next: GameState = { ...base, currentJob: undefined };
      expect(weekReaction(prev, next)).toEqual({ region: 'screen', tone: 'cold' });
    });
  });

  describe('pay changed -> screen, warm', () => {
    it('the first payday of the life', () => {
      const prev = withHistory(base, []);
      const next = withCareer(base, 110);
      expect(weekReaction(prev, next)).toEqual({ region: 'screen', tone: 'warm' });
    });

    it('the first payday at a new job (a new history entry)', () => {
      const prev = withHistory(base, [{ job: 'janitor', weeks: 10, earnings: 1000, startWeek: 0, endWeek: 10 }]);
      const next = withHistory(base, [
        { job: 'janitor', weeks: 10, earnings: 1000, startWeek: 0, endWeek: 10 },
        { job: 'retail', weeks: 1, earnings: 120, startWeek: 11 },
      ]);
      expect(weekReaction(prev, next)).toEqual({ region: 'screen', tone: 'warm' });
    });

    it('a promotion taken between weeks lights the week that follows', () => {
      const since = withCareer(holding(base, 'janitor', 0), 100);
      const prev = withCareer(holding(base, 'janitor', 1), 100);
      const next = withCareer(holding(base, 'janitor', 1), 300);
      expect(weekReaction(prev, next, since)).toEqual({ region: 'screen', tone: 'warm' });
    });

    it('a negotiated raise lights it too', () => {
      const since = withCareer(holding(base, 'janitor', 0), 100);
      const prev = withCareer(holding(base, 'janitor', 0, 1.1), 100);
      const next = withCareer(holding(base, 'janitor', 0, 1.1), 210);
      expect(weekReaction(prev, next, since).region).toBe('screen');
    });

    it('and the week after, the same pay is routine again', () => {
      const since = withCareer(holding(base, 'janitor', 1), 300);
      const prev = since;
      const next = withCareer(holding(base, 'janitor', 1), 500);
      expect(weekReaction(prev, next, since)).toEqual(QUIET);
    });
  });

  describe('a new home -> window, warm', () => {
    it('the first rent of a new tenancy', () => {
      const prev = createTestGameState();
      const next = createTestGameState({ rental: RENTAL });
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'warm' });
    });

    it('signed between weeks: compared against the last land', () => {
      const since = createTestGameState();
      const prev = createTestGameState({ rental: RENTAL });
      const next = createTestGameState({ rental: RENTAL });
      expect(weekReaction(prev, next, since)).toEqual({ region: 'window', tone: 'warm' });
    });

    it('moving into a home you bought', () => {
      const home = { ...ownedHome() };
      const since = createTestGameState({ realEstate: [] });
      const next = createTestGameState({ realEstate: [home] });
      expect(weekReaction(next, next, since)).toEqual({ region: 'window', tone: 'warm' });
      expect(weekReaction(next, next, next)).toEqual(QUIET);
    });
  });

  describe('a bond -> lamp, warm', () => {
    it('a bond crossing into close', () => {
      const prev = createTestGameState({ relationships: [rel('a', 58)] });
      const next = createTestGameState({ relationships: [rel('a', 61)] });
      expect(weekReaction(prev, next)).toEqual({ region: 'lamp', tone: 'warm' });
    });

    it('a new partner, a wedding (partner -> spouse) and a child are new bonds', () => {
      const cases: [Relationship[], Relationship[]][] = [
        [[], [rel('p', 50, 'partner')]],
        [[rel('p', 70, 'partner')], [rel('p', 70, 'spouse')]],
        [[], [rel('c', 80, 'child')]],
      ];
      for (const [before, after] of cases) {
        const prev = createTestGameState({ relationships: before });
        const next = createTestGameState({ relationships: after });
        expect(weekReaction(prev, next).region).toBe('lamp');
      }
    });

    it('movement inside a band, below close, a child, or a new acquaintance does not light the lamp', () => {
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
  });

  describe('ranking: the most consequential one only', () => {
    it('a crisis beats a raise, a new home and a bond', () => {
      const prev = withHistory(createTestGameState({ overdueBalance: 0, relationships: [rel('a', 58)] }), []);
      const next = withCareer(createTestGameState({ rental: RENTAL, overdueBalance: 40, relationships: [rel('a', 61)] }), 200);
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'cold' });
    });

    it('a pay change beats a new home and a bond', () => {
      const prev = withHistory(createTestGameState({ relationships: [rel('a', 58)] }), []);
      const next = withCareer(createTestGameState({ rental: RENTAL, relationships: [rel('a', 61)] }), 200);
      expect(weekReaction(prev, next).region).toBe('screen');
    });

    it('a new home beats a bond', () => {
      const prev = createTestGameState({ relationships: [rel('a', 58)] });
      const next = createTestGameState({ rental: RENTAL, relationships: [rel('a', 61)] });
      expect(weekReaction(prev, next)).toEqual({ region: 'window', tone: 'warm' });
    });

    it('a routine payday no longer hides a bond rising', () => {
      const prev = withCareer(holding(createTestGameState({ rental: RENTAL, relationships: [rel('a', 58)] }), 'janitor', 0), 100);
      const next = withCareer(holding(createTestGameState({ rental: RENTAL, relationships: [rel('a', 61)] }), 'janitor', 0), 200);
      expect(weekReaction(prev, next, prev)).toEqual({ region: 'lamp', tone: 'warm' });
    });
  });

  it('tolerates missing slices (old saves)', () => {
    const bare = { ...base, lifetimeStatistics: undefined, relationships: undefined, family: undefined } as unknown as GameState;
    expect(weekReaction(bare, bare, null)).toEqual(QUIET);
  });
});
