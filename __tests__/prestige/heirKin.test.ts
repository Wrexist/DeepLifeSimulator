/**
 * LATE-6 / SOC-6b: the heir's other parent is the person they were born to -
 * a partner as well as a spouse - not a generic seeded "Mom"/"Dad",
 * and not a later spouse who is not their parent.
 * LATE-5: an heir who already has children keeps them.
 * EDGE-3: an heir never starts with negative cash.
 */
import type { ChildInfo, GameState, Loan, Relationship } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { continueAsChild } from '@/lib/prestige/prestigeExecution';
import { estateValue } from '@/lib/legacy/inheritance';

function child(id: string, name: string, age: number, extra: Partial<ChildInfo> = {}): ChildInfo {
  return { id, name, type: 'child', relationshipScore: 70, personality: 'Curious', gender: 'female', age, ...extra };
}

function rel(id: string, name: string, type: Relationship['type'], gender: 'male' | 'female', age: number): Relationship {
  return { id, name, type, relationshipScore: 80, personality: 'warm', gender, age };
}

function parentState(children: ChildInfo[], others: Relationship[], spouse?: Relationship): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 2_300,
    lineageId: 'heir-kin-lineage',
    generationNumber: 1,
    userProfile: { ...base.userProfile, firstName: 'Jane', lastName: 'Roe', gender: 'female', sex: 'female' },
    date: { ...base.date, year: 2070, age: 62 },
    family: { spouse, children },
    relationships: [...others, ...children],
  });
}

const parentsOf = (s: GameState) => s.relationships.filter((r) => r.type === 'parent');

describe('LATE-6 / SOC-6b - the heir keeps the parent they were born to', () => {
  it('an unmarried partner who fathered the heir is carried as their parent', () => {
    const ryan = rel('rel_ryan', 'Ryan Taylor', 'partner', 'male', 44);
    const heirChild = child('child_900_ab_rel_ryan', 'Milo', 20);
    const heir = continueAsChild(parentState([heirChild], [ryan]), heirChild.id);
    const parents = parentsOf(heir);
    expect(parents).toHaveLength(1);
    expect(parents[0].name).toBe('Ryan Taylor');
    expect(parents[0].age).toBe(44);
    expect(parents[0].id).not.toBe('rel_ryan');
  });

  it('a later spouse who is not the heir\'s parent does not replace the real co-parent', () => {
    const coParent = rel('rel_sam', 'Sam Lee', 'partner', 'male', 60);
    const stepParent = rel('rel_tom', 'Tom Hart', 'spouse', 'male', 58);
    const heirChild = child('child_500_cd_rel_sam', 'Ava', 30);
    const heir = continueAsChild(parentState([heirChild], [coParent, stepParent], stepParent), heirChild.id);
    expect(parentsOf(heir).map((p) => p.name)).toEqual(['Sam Lee']);
  });

  it('an old-format child id falls back to the spouse, then the partner', () => {
    const partner = rel('rel_kim', 'Kim Park', 'partner', 'male', 50);
    const heirChild = child('kid-old', 'Ivy', 22);
    const heir = continueAsChild(parentState([heirChild], [partner]), heirChild.id);
    expect(parentsOf(heir).map((p) => p.name)).toEqual(['Kim Park']);
  });
});

describe('LATE-5 - an heir with children keeps them', () => {
  it('two recorded grandchildren become the heir\'s children with consistent ages', () => {
    // Born 8 and 4 years before the handover, on the deceased's counter.
    const heirChild = child('kid-milo', 'Milo', 34, {
      gender: 'male',
      grandchildren: [
        { id: 'Milo:100-gc-1', name: 'Iris', birthWeeksLived: 2_300 - 8 * 52, geneticTraits: ['tall'] },
        { id: 'Milo:100-gc-2', name: 'Otto', birthWeeksLived: 2_300 - 4 * 52 },
      ],
    });
    const heir = continueAsChild(parentState([heirChild], []), heirChild.id);

    const kids = heir.family.children;
    expect(kids.map((k) => [k.name, k.age, k.gender])).toEqual([['Iris', 8, 'female'], ['Otto', 4, 'male']]);
    // Birth weeks are restated on the heir's own counter.
    for (const k of kids) expect(heir.weeksLived - (k.birthWeeksLived ?? 0)).toBe((k.age ?? 0) * 52);
    expect(kids[0].geneticTraits).toEqual(['tall']);

    const childRels = heir.relationships.filter((r) => r.type === 'child');
    expect(childRels.map((r) => r.id).sort()).toEqual(kids.map((k) => k.id).sort());
    // Fresh ids, not the grandchild record ids.
    expect(kids.some((k) => k.id.startsWith('Milo:'))).toBe(false);
  });

  it('an heir without grandchildren still starts with no children', () => {
    const heir = continueAsChild(parentState([child('kid-a', 'Anna', 25)], []), 'kid-a');
    expect(heir.family.children).toEqual([]);
    expect(heir.relationships.some((r) => r.type === 'child')).toBe(false);
  });
});

describe('EDGE-3 - an heir never starts with negative cash', () => {
  it('an insolvent estate leaves the heir $0, not a debt in the wallet', () => {
    const kid: ChildInfo = {
      ...child('kid1', 'Kim Doe', 20),
      personality: 'Sweet', educationLevel: 'highSchool', careerPath: 'blueCollar', savings: 0,
    };
    const base = createTestGameState({ weeksLived: 52 * 30, stats: { ...createTestGameState().stats, money: 1000 } });
    const s: GameState = {
      ...base,
      date: { ...base.date, age: 48 },
      family: { ...base.family, children: [kid] },
      relationships: [...(base.relationships || []), kid],
      bankSavings: 0,
      showDeathPopup: true,
      loans: [{
        id: 'l1', name: 'Personal', principal: 500_000, remaining: 500_000, rateAPR: 0.1, termWeeks: 260,
        weeklyPayment: 2000, startWeek: 0, autoPay: true, type: 'personal', weeksRemaining: 200, interestRate: 0.1,
      } as Loan],
    };
    expect(estateValue(s)).toBeLessThan(0);
    expect(continueAsChild(s, 'kid1').stats.money).toBeGreaterThanOrEqual(0);
  });

  it('negative child savings never reach the wallet either', () => {
    const kid: ChildInfo = { ...child('kid1', 'Kim Doe', 20), savings: -2_000 };
    const s = parentState([kid], []);
    expect(continueAsChild({ ...s, stats: { ...s.stats, money: 0 }, bankSavings: 0 }, 'kid1').stats.money).toBeGreaterThanOrEqual(0);
  });
});
