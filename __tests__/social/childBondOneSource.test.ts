/**
 * SOC-6: one child, one bond. Family read `family.children[].relationshipScore`,
 * Contacts read `relationships[].relationshipScore`, and the weekly passes moved
 * only the second, so the same child read "bond 80%" on Family and "close" on
 * Contacts.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { aggregateContacts } from '@/lib/contacts/aggregator';
import {
  childBondScore,
  reconcileChildBondsAfterTick,
  withChildBondsFromFamily,
} from '@/lib/social/childBond';

const childRel = (id: string, score: number): Relationship =>
  ({ id, name: id, type: 'child', relationshipScore: score, personality: 'kind', gender: 'male', age: 8 }) as Relationship;
const childFam = (id: string, score: number): ChildInfo =>
  ({ ...childRel(id, score), birthWeeksLived: 0 }) as ChildInfo;

function drifted(): GameState {
  const base = createTestGameState();
  return {
    ...base,
    relationships: [childRel('kid', 62), { ...childRel('pal', 50), type: 'friend' } as Relationship],
    family: { ...base.family, children: [childFam('kid', 80)] },
  };
}

describe('childBondScore', () => {
  it('reads the Family record, the authoritative bond', () => {
    expect(childBondScore(drifted(), 'kid')).toBe(80);
  });

  it('falls back to the contact when there is no Family record, and is undefined for a non-child', () => {
    const s = drifted();
    const noFam = { ...s, family: { ...s.family, children: [] } };
    expect(childBondScore(noFam, 'kid')).toBe(62);
    expect(childBondScore(s, 'pal')).toBeUndefined();
  });
});

describe('Contacts shows the same number as Family', () => {
  it('the aggregated child contact carries the Family bond (failed before: 62)', () => {
    const s = drifted();
    const views = withChildBondsFromFamily(aggregateContacts(s), s);
    expect(views.find((v) => v.id === 'kid')?.strength).toBe(80);
    expect(views.find((v) => v.id === 'pal')?.strength).toBe(50);
  });

  it('returns the same array when nothing differs', () => {
    const base = createTestGameState();
    const s = { ...base, relationships: [childRel('kid', 70)], family: { ...base.family, children: [childFam('kid', 70)] } };
    const views = aggregateContacts(s);
    expect(withChildBondsFromFamily(views, s)).toBe(views);
  });
});

describe('reconcileChildBondsAfterTick (the tick-side half)', () => {
  it('applies the week\'s contact delta to the Family bond, so both copies end equal', () => {
    const prev = [childRel('kid', 62)];
    // The weekly passes took 2 off the contact copy.
    const processed = [childRel('kid', 60)];
    const out = reconcileChildBondsAfterTick(prev, processed, [childFam('kid', 80)]);
    expect(out[0].relationshipScore).toBe(78);
  });

  it('ten weeks of decay keep the two copies equal every week', () => {
    let rels = [childRel('kid', 62)];
    let fam = [childFam('kid', 80)];
    for (let w = 0; w < 10; w += 1) {
      const processed = rels.map((r) => ({ ...r, relationshipScore: r.relationshipScore - 1 }));
      const next = reconcileChildBondsAfterTick(rels, processed, fam);
      // The merge then takes the reconciled score onto the Family record.
      fam = fam.map((c) => ({ ...c, relationshipScore: next.find((r) => r.id === c.id)!.relationshipScore }));
      rels = next;
      expect(rels[0].relationshipScore).toBe(fam[0].relationshipScore);
    }
    expect(fam[0].relationshipScore).toBe(70);
  });

  it('leaves a newborn (no Family record yet) and non-children alone, and clamps to 0-100', () => {
    const friend = { ...childRel('pal', 50), type: 'friend' } as Relationship;
    const processed = [childRel('newborn', 50), friend];
    expect(reconcileChildBondsAfterTick([], processed, [])).toBe(processed);
    const out = reconcileChildBondsAfterTick([childRel('kid', 90)], [childRel('kid', 95)], [childFam('kid', 99)]);
    expect(out[0].relationshipScore).toBe(100);
  });
});
