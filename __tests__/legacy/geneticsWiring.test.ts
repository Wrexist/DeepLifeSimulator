/**
 * SOC-5: genetics wired end to end, phase 1.
 *
 *   - the roll is seeded (same life + same child = same genes; another life
 *     differs) and `lib/legacy/genetics.ts` holds no `Math.random()` (§4.3);
 *   - a newborn is born with genes when the tick hands the birth the parent;
 *   - an old child with none is stamped ONCE on its aging pass, with exactly
 *     the genes its birth would have given it, and then frozen;
 *   - the heir's genes go into `activeTraits` and scale the starting stats;
 *     the family-tree node records the heir's genes, not the parent's
 *     scenario traits; grandchildren carried as the heir's children keep or
 *     get genes;
 *   - career pay reads them through `careerPayMultiplier`; a founder is x1;
 *   - every panel line is generated from an applied effect.
 */
import fs from 'fs';
import path from 'path';
import type { ChildInfo, GameState, GameStats, Relationship } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { zeroPreRolls } from '@/__tests__/helpers/zeroPreRolls';
import { applyPregnancyProgression } from '@/contexts/game/actions/weekly/applyPregnancyProgression';
import { applyChildAging } from '@/contexts/game/actions/weekly/applyChildAging';
import type { WeekContext, WeekNotification } from '@/contexts/game/actions/weekly/weekContext';
import { PREGNANCY_DURATION_WEEKS } from '@/lib/config/gameConstants';
import {
  applyGeneticStartingStats,
  coParentIdFromChildId,
  describeGeneticTrait,
  geneticCareerPay,
  geneticTraitsOf,
  geneticTraitViews,
  inheritTraits,
  makeGeneRoll,
  rollChildGenes,
} from '@/lib/legacy/genetics';
import { GENETIC_TRAITS, getTraitById } from '@/lib/legacy/geneticTraits';
import { careerPayMultiplier } from '@/lib/careers/weeklySalary';
import { continueAsChild } from '@/lib/prestige/prestigeExecution';
import { FamilyTree } from '@/lib/legacy/familyTree';
import { SCENARIO_TRAIT_EFFECTS } from '@/lib/mindset/characterTraits';

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function child(id: string, extra: Partial<ChildInfo> = {}): ChildInfo {
  return { id, name: 'Milo', type: 'child', relationshipScore: 70, personality: 'Curious', gender: 'male', age: 4, ...extra };
}

function ctx(nextWeeksLived: number): WeekContext {
  return {
    newStats: { health: 80, happiness: 60, energy: 80, fitness: 50, money: 10_000, reputation: 50, gems: 0 } as GameStats,
    notifications: [] as WeekNotification[],
    preRolls: zeroPreRolls({ childIdSuffix: 'k3f9a2' }),
    nextWeeksLived,
  };
}

/** Finds a child id whose seeded roll yields at least one trait (so the assertions bite). */
function idWithGenes(parent: GameState, prefix: string): string {
  for (let i = 0; i < 500; i++) {
    const id = `${prefix}${i}_rel_pat`;
    if (rollChildGenes(parent, id).length > 0) return id;
  }
  throw new Error('no child id rolled a trait in 500 tries');
}

describe('SOC-5: the roll is seeded', () => {
  const life = (lineageId: string, activeTraits: string[] = []) =>
    createTestGameState({ lineageId, generationNumber: 1, activeTraits });

  it('same life + same child id gives the same genes, every time', () => {
    const parent = life('lin-a', ['strong_constitution', 'business_acumen']);
    for (let i = 0; i < 50; i++) {
      const id = `child_${300 + i}_ab12_rel_pat`;
      expect(rollChildGenes(parent, id)).toEqual(rollChildGenes(parent, id));
    }
  });

  it('a different lineage gives a different set of children', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `child_${300 + i}_ab12_rel_pat`);
    const a = ids.map((id) => rollChildGenes(life('lin-a'), id).join(','));
    const b = ids.map((id) => rollChildGenes(life('lin-b'), id).join(','));
    expect(a).not.toEqual(b);
  });

  it('a child never holds two traits of one group, and never a non-rollable trait', () => {
    const parent1 = ['strong_constitution', 'natural_charisma', 'frugal', 'lucky'];
    const parent2 = ['weak_immune_system', 'introverted', 'quick_learner'];
    for (let i = 0; i < 400; i++) {
      const genes = inheritTraits(parent1, parent2, makeGeneRoll(`excl-${i}`));
      const traits = genes.map((id) => getTraitById(id)!);
      traits.forEach((t) => expect(t.rollable).toBe(true));
      const groups = traits.map((t) => t.exclusivityGroup).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }
  });

  it('a trait both parents hold passes far more often than one parent\'s', () => {
    let shared = 0;
    let single = 0;
    for (let i = 0; i < 600; i++) {
      if (inheritTraits(['athletic_genes'], ['athletic_genes'], makeGeneRoll(`s-${i}`)).includes('athletic_genes')) shared++;
      if (inheritTraits(['athletic_genes'], [], makeGeneRoll(`s-${i}`)).includes('athletic_genes')) single++;
    }
    expect(shared).toBeGreaterThan(single);
  });

  it('the co-parent id is read back from the birth-minted child id', () => {
    expect(coParentIdFromChildId('child_340_k3f9a2_rel-1700_abc')).toBe('rel-1700_abc');
    expect(coParentIdFromChildId('kid-old')).toBeUndefined();
  });

  it('lib/legacy/genetics.ts draws no unseeded randomness', () => {
    expect(read('lib/legacy/genetics.ts')).not.toMatch(/Math\s*\.\s*random\s*\(/);
    expect(fs.existsSync(path.join(ROOT, 'lib/legacy/heirGeneration.ts'))).toBe(false);
  });
});

describe('SOC-5: births and the once-only backfill', () => {
  const partner: Relationship = {
    id: 'rel_pat', name: 'Pat', type: 'partner', relationshipScore: 80, personality: 'kind',
    gender: 'female', age: 25, datesCount: 3, isPregnant: true, pregnancyStartWeek: 100,
  };
  const parent = createTestGameState({ lineageId: 'birth-life', generationNumber: 2, activeTraits: ['strong_constitution'] });

  it('a newborn is born with the seeded genes when the birth is handed the parent', () => {
    const result = applyPregnancyProgression(partner, ctx(100 + PREGNANCY_DURATION_WEEKS), parent);
    const newborn = result!.newborn as ChildInfo;
    expect(Array.isArray(newborn.geneticTraits)).toBe(true);
    expect(newborn.geneticTraits).toEqual(rollChildGenes(parent, newborn.id));
  });

  it('without the parent the birth stamps nothing, and the first aging pass gives the SAME genes', () => {
    const result = applyPregnancyProgression(partner, ctx(100 + PREGNANCY_DURATION_WEEKS));
    const newborn = result!.newborn as ChildInfo;
    expect(newborn.geneticTraits).toBeUndefined();
    const aged = applyChildAging(newborn, 200, 'birth-life:2', parent) as ChildInfo;
    expect(aged.geneticTraits).toEqual(rollChildGenes(parent, newborn.id));
  });

  it('stamps an old child once, then never re-rolls it (idempotent across ticks)', () => {
    const id = idWithGenes(parent, 'child_120_zz');
    const first = applyChildAging(child(id), 200, 'birth-life:2', parent) as ChildInfo;
    expect(first.geneticTraits!.length).toBeGreaterThan(0);
    const second = applyChildAging(first, 201, 'birth-life:2', { ...parent, activeTraits: ['weak_immune_system'] }) as ChildInfo;
    expect(second.geneticTraits).toEqual(first.geneticTraits);
    expect(second.geneticTraits).toBe(first.geneticTraits);
  });

  it('a record already on family.children wins, so the two copies never disagree', () => {
    const withFamily = createTestGameState({
      ...parent,
      family: { spouse: undefined, children: [child('child_9_aa_rel_pat', { geneticTraits: ['genius'] })] },
    });
    const aged = applyChildAging(child('child_9_aa_rel_pat'), 200, 'x', withFamily) as ChildInfo;
    expect(aged.geneticTraits).toEqual(['genius']);
  });

  it('callers that pass no parent state stamp nothing (old call shape unchanged)', () => {
    expect((applyChildAging(child('c1'), 10) as ChildInfo).geneticTraits).toBeUndefined();
  });
});

describe('SOC-5: the heir inherits', () => {
  function parentWith(children: ChildInfo[], extra: Partial<GameState> = {}): GameState {
    const base = createTestGameState();
    return createTestGameState({
      weeksLived: 2_300,
      lineageId: 'heir-genes-lineage',
      generationNumber: 1,
      activeTraits: ['fit', 'tough'],
      userProfile: { ...base.userProfile, firstName: 'Jane', lastName: 'Roe', gender: 'female', sex: 'female' },
      date: { ...base.date, year: 2070, age: 62 },
      family: { spouse: undefined, children },
      relationships: [...children],
      ...extra,
    });
  }

  it('the heir\'s genes become activeTraits; the parent\'s scenario traits do not', () => {
    const heirChild = child('child_900_ab_rel_x', { age: 25, geneticTraits: ['business_acumen', 'athletic_genes'] });
    const heir = continueAsChild(parentWith([heirChild]), heirChild.id);
    expect(heir.activeTraits).toEqual(['business_acumen', 'athletic_genes']);
    expect(heir.activeTraits).not.toContain('fit');
  });

  it('starting stats are scaled by the genes (clamped 0-100)', () => {
    const plain = child('child_900_ab_rel_x', { age: 25, geneticTraits: [] });
    const strong = child('child_900_ab_rel_x', { age: 25, geneticTraits: ['strong_constitution'] });
    const a = continueAsChild(parentWith([plain]), plain.id);
    const b = continueAsChild(parentWith([strong]), strong.id);
    expect(b.stats.health).toBeGreaterThan(a.stats.health);
    expect(b.stats.health).toBeLessThanOrEqual(100);
    const scaled = applyGeneticStartingStats({ health: 90, energy: 50 }, ['strong_constitution']);
    expect(scaled).toEqual({ health: 100, energy: 55 });
  });

  it('a child the tick never stamped is rolled at handover from the same inputs', () => {
    const parent = parentWith([]);
    const id = idWithGenes(parent, 'child_700_qq');
    const heirChild = child(id, { age: 25 });
    const heir = continueAsChild(parentWith([heirChild]), heirChild.id);
    expect(heir.activeTraits).toEqual(rollChildGenes(parentWith([heirChild]), id));
  });

  it('the family-tree node records the heir\'s genes, never the parent\'s scenario traits', () => {
    const heirChild = child('child_900_ab_rel_x', { age: 25, geneticTraits: [] });
    const heir = continueAsChild(parentWith([heirChild]), heirChild.id);
    const tree = FamilyTree.fromJSON(heir.familyTreeData);
    const node = tree.getMember(heirChild.id);
    expect(node?.traits).toEqual([]);
  });

  it('grandchildren carried as the heir\'s children keep their genes, or get them', () => {
    const heirChild = child('child_900_ab_rel_x', {
      age: 34,
      geneticTraits: ['athletic_genes'],
      grandchildren: [
        { id: 'gc-1', name: 'Iris', birthWeeksLived: 2_000, geneticTraits: ['genius'] },
        { id: 'gc-2', name: 'Leo', birthWeeksLived: 2_100 },
      ],
    });
    const heir = continueAsChild(parentWith([heirChild]), heirChild.id);
    const kids = heir.family!.children;
    expect(kids).toHaveLength(2);
    expect(kids[0].geneticTraits).toEqual(['genius']);
    expect(Array.isArray(kids[1].geneticTraits)).toBe(true);
    const asRel = heir.relationships.find((r) => r.id === kids[1].id) as ChildInfo;
    expect(asRel.geneticTraits).toEqual(kids[1].geneticTraits);
  });
});

describe('SOC-5: career pay through the one payroll seam', () => {
  it('business_acumen is a 1.15 factor in careerPayMultiplier', () => {
    const base = createTestGameState();
    const heir = createTestGameState({ activeTraits: ['business_acumen'], generationNumber: 2 });
    expect(careerPayMultiplier(heir) / careerPayMultiplier(base)).toBeCloseTo(1.15, 10);
    expect(geneticCareerPay({ activeTraits: ['business_acumen', 'genius'] })).toBeCloseTo(1.725, 10);
  });

  it('no scenario trait a founder can start with is a genetic id', () => {
    expect(geneticTraitsOf(Object.keys(SCENARIO_TRAIT_EFFECTS))).toEqual([]);
  });

  it('a founder is x1: scenario traits and the inert capstone trait carry no pay effect', () => {
    const founder = createTestGameState({ activeTraits: ['fit', 'tough', 'smart', 'strong_constitution'] });
    expect(geneticCareerPay(founder)).toBe(1);
    expect(careerPayMultiplier(founder)).toBe(careerPayMultiplier(createTestGameState()));
  });
});

describe('SOC-5: panel copy is generated from applied effects', () => {
  it('every rollable trait has at least one generated line; non-rollable traits have none', () => {
    for (const t of GENETIC_TRAITS) {
      const lines = describeGeneticTrait(t.id);
      if (t.rollable) expect(lines.length).toBeGreaterThan(0);
      else expect(lines).toEqual([]);
    }
  });

  it('the copy names only wired effects, with exact numbers', () => {
    expect(describeGeneticTrait('strong_constitution')).toEqual(['Starting health +20%', 'Starting energy +10%']);
    expect(describeGeneticTrait('business_acumen')).toEqual(['Job pay +15%']);
    expect(describeGeneticTrait('genius')).toEqual(['Starting happiness -10%', 'Job pay +50%']);
    const all = GENETIC_TRAITS.flatMap((t) => describeGeneticTrait(t.id)).join('\n');
    expect(all).not.toMatch(/learn|illness|saving|luck|Unknown|undefined|—/i);
  });

  it('unknown ids render nothing', () => {
    expect(geneticTraitViews(['tall', 'fit', 'business_acumen']).map((v) => v.id)).toEqual(['business_acumen']);
  });

  it('both panels render the generated views and no hand-written effect claims', () => {
    for (const file of ['components/FamilyTab.tsx', 'components/LegacyOverviewTab.tsx']) {
      const src = read(file);
      expect(src).toMatch(/Genetic Traits/);
      expect(src).toMatch(/geneticTraitViews\(/);
      expect(src).not.toMatch(/\.description\b.*trait|trait\.description/);
    }
  });
});
