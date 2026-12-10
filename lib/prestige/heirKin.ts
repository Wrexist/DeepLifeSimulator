import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { grandchildrenOf } from '@/lib/parenting/grandchildren';
import { NEWBORN_BOND } from '@/lib/parenting/parentingLogic';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { geneticTraitsOf, rollChildGenes } from '@/lib/legacy/genetics';

/**
 * Relationship types that can have conceived a child (the birth writer accepts
 * partner/spouse). There is no `ex` relationship type: a breakup removes the
 * record, so a co-parent who left before the death cannot be carried.
 */
const CO_PARENT_TYPES = new Set<Relationship['type']>(['spouse', 'partner']);

/**
 * The heir's other parent: the person the deceased had the heir WITH
 * (LATE-6 / SOC-6b).
 *
 * The heir's family used to be built from the spouse alone, so the most common
 * family in play - a partner the player never married - got a stranger "Mom" or
 * "Dad" from `initialGameState`, and a remarried parent's new spouse stood in
 * for the heir's real, living mother or father.
 *
 * 1. The birth writer (`applyPregnancyProgression`) ends every child id with
 *    `_<parent relationship id>`, so the co-parent is found exactly among the
 *    spouse and partner records.
 * 2. An older child id with no such suffix falls back to the spouse, then the
 *    partner (the only two a birth could come from).
 * 3. Nobody found: `undefined`, and the caller seats the generic seed.
 */
export function findHeirCoParent(oldState: GameState, heir: Pick<ChildInfo, 'id'>): Relationship | undefined {
  const candidates: Relationship[] = [];
  const seen = new Set<string>();
  const add = (r: Relationship | undefined | null) => {
    if (!r || typeof r.id !== 'string' || seen.has(r.id) || !CO_PARENT_TYPES.has(r.type)) return;
    seen.add(r.id);
    candidates.push(r);
  };
  add(oldState.family?.spouse);
  for (const r of oldState.relationships || []) add(r);

  const heirId = typeof heir.id === 'string' ? heir.id : '';
  const byBirthId = candidates.find((r) => r.id.length > 0 && heirId.endsWith(`_${r.id}`));
  if (byBirthId) return byBirthId;
  return candidates.find((r) => r.type === 'spouse') ?? candidates.find((r) => r.type === 'partner');
}

const PERSONALITIES = ['Playful', 'Curious', 'Energetic', 'Sweet', 'Adventurous'];
/** The female names in the grandchild name pool (`lib/parenting/grandchildren.ts`); the rest are male. */
const FEMALE_GRANDCHILD_NAMES = new Set(['Ada', 'Iris', 'Nora', 'Wren', 'Juno', 'Maeve', 'Elowen', 'Thea']);

function stableIndex(key: string, size: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return size > 0 ? h % size : 0;
}

export interface HeirChildren {
  children: ChildInfo[];
  /** The same people as `child` relationship records (same ids), as every birth writes both. */
  relationships: Relationship[];
}

/**
 * The heir's own children (LATE-5).
 *
 * While the parent lived, the heir's births were recorded as lightweight
 * `grandchildren` on the heir's child record, and the senior events named them.
 * The handover then started the heir with `children: []`, so a 34-year-old with
 * two kids became childless the moment those kids became the player's family.
 *
 * Each grandchild record becomes a real child of the heir: a `family.children`
 * entry plus the matching `child` relationship, with a fresh id, the same name
 * and traits, and an age taken from the birth week on the deceased's counter.
 * `birthWeeksLived` is restated on the HEIR's counter (`heirWeeksLived`), which
 * is where every reader of it now looks. Pure and deterministic.
 *
 * Genes (SOC-5): a grandchild carries the traits recorded at its birth. One
 * recorded before any were (an older save) is rolled here with the heir as its
 * parent, the exact call the heir's first aging pass would make, so the result
 * does not depend on which runs first.
 */
export function buildHeirChildren(
  oldState: GameState,
  heir: ChildInfo,
  yearsPassed: number,
  heirWeeksLived: number,
  generation: number,
): HeirChildren {
  const children: ChildInfo[] = [];
  const parentNow = typeof oldState.weeksLived === 'number' && Number.isFinite(oldState.weeksLived) ? oldState.weeksLived : 0;
  const extraWeeks = Number.isFinite(yearsPassed) ? Math.max(0, Math.floor(yearsPassed)) * WEEKS_PER_YEAR : 0;
  const heirNow = Number.isFinite(heirWeeksLived) ? heirWeeksLived : 0;
  const heirLife = {
    activeTraits: geneticTraitsOf(heir.geneticTraits),
    lineageId: oldState.lineageId,
    generationNumber: generation,
  };

  for (const gc of grandchildrenOf(heir)) {
    if (!gc || typeof gc.name !== 'string' || gc.name.length === 0) continue;
    const born = typeof gc.birthWeeksLived === 'number' && Number.isFinite(gc.birthWeeksLived) ? gc.birthWeeksLived : parentNow;
    const ageWeeks = Math.max(0, parentNow - born) + extraWeeks;
    const key = `${heir.id}:${gc.id}`;
    const id = `heir-g${generation}-child-${gc.id}`;
    children.push({
      id,
      name: gc.name,
      type: 'child',
      relationshipScore: NEWBORN_BOND,
      personality: PERSONALITIES[stableIndex(key, PERSONALITIES.length)],
      gender: FEMALE_GRANDCHILD_NAMES.has(gc.name) ? 'female' : 'male',
      age: Math.floor(ageWeeks / WEEKS_PER_YEAR),
      datesCount: 0,
      birthWeeksLived: Math.max(0, heirNow - ageWeeks),
      geneticTraits: Array.isArray(gc.geneticTraits) ? [...gc.geneticTraits] : rollChildGenes(heirLife, id),
    });
  }

  return {
    children,
    relationships: children.map((c) => ({ ...c, ...(c.geneticTraits ? { geneticTraits: [...c.geneticTraits] } : {}) })),
  };
}
