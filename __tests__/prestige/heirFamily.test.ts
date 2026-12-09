import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { continueAsChild } from '@/lib/prestige/prestigeExecution';
import { recordMetRelationship } from '@/lib/statistics/statisticsTracker';

/**
 * SOC-6 (jury D4): the heir used to start with NO relationships - every type
 * was dropped, so the surviving parent and all siblings vanished. The heir now
 * starts with the family they were born into, built fresh.
 */
function child(id: string, name: string, age: number, gender: 'male' | 'female' = 'female'): ChildInfo {
  return { id, name, type: 'child', relationshipScore: 70, personality: 'Curious', gender, age };
}

const SPOUSE: Relationship = {
  id: 'spouse-1',
  name: 'Maria',
  type: 'spouse',
  relationshipScore: 95,
  personality: 'warm',
  gender: 'female',
  age: 50,
  income: 60_000,
  isPregnant: false,
  datesCount: 40,
  engagementWeek: 100,
  marriageWeek: 120,
};

function parentState(children: ChildInfo[], spouse?: Relationship): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 1_800,
    lineageId: 'heir-family-lineage',
    generationNumber: 1,
    userProfile: { ...base.userProfile, firstName: 'John', lastName: 'Doe', gender: 'male', sex: 'male' },
    date: { ...base.date, year: 2060, age: 52 },
    family: { spouse, children },
    relationships: [...(spouse ? [spouse] : []), ...children],
  });
}

describe('SOC-6 - the heir keeps their family', () => {
  const kids = [child('kid-a', 'Anna', 25), child('kid-b', 'Ben', 22, 'male'), child('kid-c', 'Cleo', 20)];

  it('a married parent with three adult children: the spouse becomes a parent, the others siblings', () => {
    const heir = continueAsChild(parentState(kids, SPOUSE), 'kid-a');
    const parents = heir.relationships.filter((r) => r.type === 'parent');
    const siblings = heir.relationships.filter((r) => r.type === 'friend');

    expect(parents).toHaveLength(1);
    expect(parents[0].name).toBe('Maria');
    expect(parents[0].age).toBe(50); // adult heir: no years pass at the handover
    expect(siblings.map((s) => s.name).sort()).toEqual(['Ben', 'Cleo']);
    expect(heir.relationships).toHaveLength(3);

    // Fresh ids: never the heir's own, the spouse's, or a child record's.
    const ids = heir.relationships.map((r) => r.id);
    for (const taken of ['kid-a', 'kid-b', 'kid-c', 'spouse-1']) expect(ids).not.toContain(taken);
    expect(new Set(ids).size).toBe(ids.length);
    expect(heir.relationships.some((r) => r.name === 'Anna')).toBe(false);
    expect(heir.relationships.some((r) => r.type === 'spouse' || r.type === 'partner')).toBe(false);
    expect(heir.family.spouse).toBeUndefined();
  });

  it('builds the records fresh - none of the spouse bookkeeping carries', () => {
    const heir = continueAsChild(parentState(kids, { ...SPOUSE, isPregnant: true, pregnancyStartWeek: 1_790 }), 'kid-a');
    const mother = heir.relationships.find((r) => r.type === 'parent');
    expect(mother).toBeDefined();
    expect(mother?.relationshipScore).toBe(50);
    for (const key of ['income', 'isPregnant', 'pregnancyStartWeek', 'datesCount', 'engagementWeek', 'marriageWeek'] as const) {
      expect(mother?.[key]).toBeUndefined();
    }
  });

  it('ages move forward with a minor heir; minor siblings are skipped', () => {
    // Heir is 10, simulated to 18: eight years pass.
    const young = [child('kid-a', 'Anna', 10), child('kid-b', 'Ben', 12, 'male'), child('kid-c', 'Cleo', 4)];
    const heir = continueAsChild(parentState(young, SPOUSE), 'kid-a');
    expect(heir.date.age).toBe(18);
    expect(heir.relationships.find((r) => r.type === 'parent')?.age).toBe(58);
    const siblings = heir.relationships.filter((r) => r.type === 'friend');
    expect(siblings.map((s) => [s.name, s.age])).toEqual([['Ben', 20]]);
  });

  it('no surviving spouse: the seeded parent who is not the deceased stands in', () => {
    const heir = continueAsChild(parentState(kids), 'kid-a');
    const parents = heir.relationships.filter((r) => r.type === 'parent');
    // The deceased was the father, so only the seeded mother is alive.
    expect(parents).toHaveLength(1);
    expect(parents[0].gender).toBe('female');
    expect(parents[0].id).not.toBe('parent1');
    expect(parents[0].age).toBeGreaterThan(heir.date.age);
  });

  it('is deterministic', () => {
    const state = parentState(kids, SPOUSE);
    expect(continueAsChild(state, 'kid-b').relationships).toEqual(continueAsChild(state, 'kid-b').relationships);
  });

  it('the carried family stays out of the met-record and never counts as met', () => {
    const heir = continueAsChild(parentState(kids, SPOUSE), 'kid-a');
    expect(heir.metRelationshipIds).toEqual([]);
    const before = heir.lifetimeStatistics?.totalRelationships ?? 0;
    // A genuinely new person still counts once.
    const met = recordMetRelationship(heir, 'met-w1');
    expect(met.metRelationshipIds).toEqual(['met-w1']);
    expect(met.lifetimeStatistics?.totalRelationships).toBe(before + 1);
  });
});
