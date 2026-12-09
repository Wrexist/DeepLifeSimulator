import type { ChildInfo, GameState } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { applyChildAging } from '@/contexts/game/actions/weekly/applyChildAging';
import {
  settleAdultOutcome,
  simulateChildToAge,
  simulateChildrenToAdulthood,
} from '@/lib/legacy/childSimulation';
import { calculateChildInheritance } from '@/lib/prestige/childStats';
import { continueAsChild } from '@/lib/prestige/prestigeExecution';
import { estateValue } from '@/lib/legacy/inheritance';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { makeRealEstate } from '@/__tests__/helpers/makeRealEstate';

/**
 * SOC-1: a child who became an adult during the parent's life never had an
 * education or career written (only `simulateChildToAge`, which ran for minors
 * at death, wrote them), so the most common heir inherited at the base rate
 * while a 17-year-old sibling got up to +40%.
 */
function makeChild(overrides: Partial<ChildInfo> = {}): ChildInfo {
  return {
    id: 'kid-1',
    name: 'Test Child',
    type: 'child',
    relationshipScore: 60,
    personality: 'Curious',
    gender: 'female',
    age: 17,
    ...overrides,
  };
}

function makeParent(children: ChildInfo[], money = 20_000_000): GameState {
  return createTestGameState({
    weeksLived: 2_000,
    lineageId: 'soc1-lineage',
    generationNumber: 1,
    bankSavings: 0,
    stats: { health: 60, happiness: 60, energy: 60, fitness: 60, money, reputation: 60, gems: 0 },
    family: { children },
    relationships: children,
  });
}

describe('SOC-1 - adult children are settled like minors', () => {
  it('the tick settles education and career as a child crosses 18', () => {
    const child = makeChild({ age: 18 - 1 / WEEKS_PER_YEAR / 2, intelligence: 80, discipline: 70 });
    const parent = makeParent([child]);
    const aged = applyChildAging(child, parent.weeksLived, 'soc1-lineage:1', parent) as ChildInfo;

    expect(aged.age).toBeGreaterThanOrEqual(18);
    expect(aged.educationLevel).toBeDefined();
    expect(aged.careerPath).toBeDefined();
    expect(aged.isHeirEligible).toBe(true);
    // The same coming-of-age rolls the heir simulation makes, nurture included.
    const expected = simulateChildToAge({ ...child, age: 17 }, parent, 18);
    expect(aged.educationLevel).toBe(expected.educationLevel);
    expect(aged.careerPath).toBe(expected.careerPath);
  });

  it('reads nurture from the family record, not the bare relationship', () => {
    const rel = makeChild({ age: 18 - 1 / WEEKS_PER_YEAR / 2 });
    const familyChild = { ...rel, intelligence: 100, discipline: 100 };
    const parent = makeParent([familyChild]);
    const aged = applyChildAging(rel, parent.weeksLived, 'soc1-lineage:1', parent) as ChildInfo;
    const expected = simulateChildToAge({ ...familyChild, age: 17 }, parent, 18);
    expect(aged.educationLevel).toBe(expected.educationLevel);
    expect(aged.careerPath).toBe(expected.careerPath);
  });

  it('a minor is left alone, and no parent state means no settlement (old callers)', () => {
    const minor = makeChild({ age: 10 });
    const parent = makeParent([minor]);
    expect((applyChildAging(minor, parent.weeksLived, 'x', parent) as ChildInfo).educationLevel).toBeUndefined();
    const adult = makeChild({ age: 25 });
    expect((applyChildAging(adult, 2_000) as ChildInfo).educationLevel).toBeUndefined();
  });

  it('a settled child is never re-rolled', () => {
    const child = makeChild({ age: 30, educationLevel: 'highSchool', careerPath: 'blueCollar', jobTier: 1, isHeirEligible: true });
    const parent = makeParent([child]);
    const aged = applyChildAging(child, parent.weeksLived, 'x', parent) as ChildInfo;
    expect(aged.educationLevel).toBe('highSchool');
    expect(aged.careerPath).toBe('blueCollar');
  });

  it('two heirs with identical rolls, aged 17 and 19 at death, get the same multiplier', () => {
    const minor = makeChild({ id: 'same-kid', age: 17 });
    const adult = makeChild({ id: 'same-kid', age: 19 });
    const minorParent = makeParent([minor]);
    const adultParent = makeParent([adult]);

    const [simMinor] = simulateChildrenToAdulthood([minor], minorParent);
    const [simAdult] = simulateChildrenToAdulthood([adult], adultParent);
    expect(simAdult.educationLevel).toBe(simMinor.educationLevel);
    expect(simAdult.careerPath).toBe(simMinor.careerPath);
    expect(simAdult.age).toBe(19);

    const estate = estateValue(minorParent);
    expect(calculateChildInheritance(estate, simAdult)).toBe(calculateChildInheritance(estate, simMinor));
  });

  it('settleAdultOutcome uses net worth for affordability, not cash + bank only', () => {
    const child = makeChild({ id: 'rich-kid', age: 20, intelligence: 100, discipline: 100 });
    const cashPoor = createTestGameState({
      weeksLived: 2_000,
      lineageId: 'soc1-lineage',
      generationNumber: 1,
      bankSavings: 0,
      stats: { health: 60, happiness: 60, energy: 60, fitness: 60, money: 0, reputation: 60, gems: 0 },
      family: { children: [child] },
      realEstate: [makeRealEstate({ id: 'villa', price: 5_000_000 })],
    });
    const settled = settleAdultOutcome(child, cashPoor);
    const broke = settleAdultOutcome(child, { ...cashPoor, realEstate: [] });
    // Same child, same rolls; only the parent's wealth differs. A broke parent
    // can only produce high school; the property-rich one affords more.
    expect(broke.educationLevel).toBe('highSchool');
    expect(['university', 'specialized']).toContain(settled.educationLevel);
  });

  it('the heir transition pays an adult child the settled rate', () => {
    // Settled the way startNewLifeFromLegacy settles before continueAsChild.
    const adult = makeChild({ id: 'adult-heir', age: 22 });
    const parent = makeParent([adult]);
    const settled = settleAdultOutcome(adult, parent);
    const prepared = { ...parent, family: { ...parent.family, children: [settled] } };
    const heir = continueAsChild(prepared, 'adult-heir');
    const expectedShare = calculateChildInheritance(estateValue(parent), settled);
    expect(heir.stats.money).toBeGreaterThanOrEqual(expectedShare);
  });
});
