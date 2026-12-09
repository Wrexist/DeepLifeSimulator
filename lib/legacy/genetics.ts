/**
 * Genetics (SOC-5): who is born with which traits, and what a trait does.
 *
 * Every function here is PURE and every draw is SEEDED (CLAUDE.md §4.3): a
 * child's genes are a function of the parent's LIFE (`lifeSalt`), the parent's
 * own genes and the child's id, so a replay, a reload or a StrictMode
 * double-invoke always produces the same child. There is no unseeded draw in
 * this file and there must never be one - births and the once-only backfill
 * run on the weekly tick.
 *
 * Where it runs:
 *   - birth:      `applyPregnancyProgression` stamps `geneticTraits` on the newborn
 *                 when the caller hands it the parent state;
 *   - backfill:   `applyChildAging` stamps any child that has none, once. It calls
 *                 the same `rollChildGenes` with the same inputs, so a child
 *                 stamped late gets exactly the genes it would have been born with;
 *   - handover:   `createChildGameState` writes the heir's genes into
 *                 `activeTraits` and applies their starting-stat multipliers;
 *   - payroll:    `careerPayMultiplier` multiplies by `geneticCareerPay`.
 *
 * A founder (a first life, or a prestige reset) holds no genetic trait in
 * `activeTraits`, so none of the effects above touch it. When a parent holds no
 * genes, "carried" genes derived from their life salt stand in as the
 * inheritance INPUT only: they are never applied to the parent.
 */

import { getTraitById, GENETIC_TRAITS, ROLLABLE_GENETIC_TRAITS } from './geneticTraits';
import type { GeneticStat, GeneticTrait } from './geneticTraits';
import { fnv1a32, lifeSalt, mulberry32 } from '@/utils/seededRoll';

/** A deterministic [0,1) draw keyed by a string. */
export type GeneRoll = (key: string) => number;

/** The slice of a life genetics reads. A GameState satisfies it. */
export interface GeneticParent {
  activeTraits?: unknown;
  lineageId?: string;
  generationNumber?: number;
}

/** Chance a trait BOTH parents hold is passed on. */
const SHARED_TRAIT_CHANCE = 0.8;
/** Chance of one spontaneous trait per child. */
const MUTATION_CHANCE = 0.05;
/** How many traits a random (co-parent or carried) genome tries to hold. */
const RANDOM_GENOME_SIZE = 2;

/** A seeded draw stream rooted at `seed`. */
export function makeGeneRoll(seed: string): GeneRoll {
  return (key: string) => mulberry32(fnv1a32(`${seed}|${key}`))();
}

/**
 * The genetic ids in a trait list, in order, deduped, unknown ids dropped and
 * at most one per exclusivity group (first wins). Scenario traits (`fit`,
 * `tough`, ...) share `activeTraits` and are never genetic ids.
 */
export function geneticTraitsOf(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  const groups = new Set<string>();
  for (const id of ids) {
    const trait = getTraitById(id);
    if (!trait || out.includes(trait.id)) continue;
    if (trait.exclusivityGroup) {
      if (groups.has(trait.exclusivityGroup)) continue;
      groups.add(trait.exclusivityGroup);
    }
    out.push(trait.id);
  }
  return out;
}

/** A random genome: up to `count` rollable traits, no two from one group. */
export function generateRandomTraits(roll: GeneRoll, count: number = RANDOM_GENOME_SIZE): string[] {
  const pool = ROLLABLE_GENETIC_TRAITS;
  const traits: string[] = [];
  const groups = new Set<string>();
  if (pool.length === 0) return traits;
  for (let i = 0; i < count * 3 && traits.length < count; i++) {
    const trait = pool[Math.floor(roll(`pick:${i}`) * pool.length) % pool.length];
    if (traits.includes(trait.id)) continue;
    if (trait.exclusivityGroup && groups.has(trait.exclusivityGroup)) continue;
    if (roll(`keep:${i}`) < trait.probability) {
      traits.push(trait.id);
      if (trait.exclusivityGroup) groups.add(trait.exclusivityGroup);
    }
  }
  return traits;
}

/**
 * What a child inherits from two parents' genomes.
 *
 * - A trait both parents hold passes at 80%; one parent's at its `dominance`.
 * - Parents holding DIFFERENT traits of one group: the more dominant contends
 *   (a tie is a coin flip), so a child never holds both.
 * - One spontaneous mutation at 5%, from the rollable pool, never into a group
 *   already taken.
 * Only rollable traits are ever passed on.
 */
export function inheritTraits(parent1: unknown, parent2: unknown, roll: GeneRoll): string[] {
  const p1 = geneticTraitsOf(parent1).filter((id) => getTraitById(id)?.rollable);
  const p2 = geneticTraitsOf(parent2).filter((id) => getTraitById(id)?.rollable);
  const candidates = [...new Set([...p1, ...p2])]
    .map((id) => getTraitById(id))
    .filter((t): t is GeneticTrait => !!t);

  const inherited: string[] = [];
  const groups = new Set<string>();
  const chanceFor = (t: GeneticTrait) =>
    p1.includes(t.id) && p2.includes(t.id) ? SHARED_TRAIT_CHANCE : t.dominance;

  for (const trait of candidates) {
    const group = trait.exclusivityGroup;
    if (group) {
      if (groups.has(group)) continue;
      groups.add(group);
      const rivals = candidates.filter((t) => t.exclusivityGroup === group);
      let contender = rivals[0];
      for (const rival of rivals.slice(1)) {
        if (rival.dominance > contender.dominance) contender = rival;
        else if (rival.dominance === contender.dominance && roll(`tie:${group}:${rival.id}`) < 0.5) contender = rival;
      }
      if (roll(`inherit:${contender.id}`) < chanceFor(contender)) inherited.push(contender.id);
      continue;
    }
    if (roll(`inherit:${trait.id}`) < chanceFor(trait)) inherited.push(trait.id);
  }

  const pool = ROLLABLE_GENETIC_TRAITS;
  if (pool.length > 0 && roll('mutation') < MUTATION_CHANCE) {
    const trait = pool[Math.floor(roll('mutation:pick') * pool.length) % pool.length];
    const free = !trait.exclusivityGroup || !groups.has(trait.exclusivityGroup);
    if (!inherited.includes(trait.id) && free && roll('mutation:keep') < trait.probability) {
      inherited.push(trait.id);
    }
  }
  return inherited;
}

/**
 * The genome a parent passes on: the genetic traits they hold, or, when they
 * hold none, genes carried from their line (seeded on their life salt). The
 * carried genes are inheritance input only and never apply to the parent.
 */
export function parentGenesFor(parent: GeneticParent): string[] {
  const held = geneticTraitsOf(parent.activeTraits);
  if (held.length > 0) return held;
  return generateRandomTraits(makeGeneRoll(`genes:carried|${lifeSalt(parent)}`));
}

/**
 * The co-parent's relationship id, recovered from a birth-minted child id
 * (`child_<week>_<suffix>_<relId>`, `applyPregnancyProgression`). Relationship
 * ids may contain `_` and `-`, so everything after the third separator is the id.
 */
export function coParentIdFromChildId(childId: string): string | undefined {
  const match = /^child_\d+_[a-z0-9]*_(.+)$/.exec(childId);
  return match ? match[1] : undefined;
}

/**
 * A child's genes. Same parent life + same child id = same genes, at birth or
 * when backfilled weeks later. The co-parent's genome is derived from their
 * relationship id, so siblings by the same partner share a co-parent.
 */
export function rollChildGenes(parent: GeneticParent, childId: string): string[] {
  const salt = lifeSalt(parent);
  const coParentKey = coParentIdFromChildId(childId) ?? 'unknown';
  const coParentGenes = generateRandomTraits(makeGeneRoll(`genes:coparent|${salt}|${coParentKey}`));
  return inheritTraits(parentGenesFor(parent), coParentGenes, makeGeneRoll(`genes:child|${salt}|${childId}`));
}

/** The genetic traits a LIFE holds (written at heir handover only). */
export function heldGeneticTraits(state: { activeTraits?: unknown } | null | undefined): string[] {
  return geneticTraitsOf(state?.activeTraits);
}

/**
 * An heir's starting stats with their genes applied: each multiplier on its
 * stat, rounded and clamped 0-100. Other keys (money, gems) are untouched.
 * Returns the same object when no trait scales a stat.
 */
export function applyGeneticStartingStats<S extends Partial<Record<GeneticStat, number>>>(stats: S, traitIds: unknown): S {
  let out: S = stats;
  for (const id of geneticTraitsOf(traitIds)) {
    const mods = getTraitById(id)?.effects.startingStats;
    if (!mods) continue;
    for (const [stat, factor] of Object.entries(mods) as [GeneticStat, number | undefined][]) {
      const base = out[stat];
      if (typeof base !== 'number' || !Number.isFinite(base) || typeof factor !== 'number' || !Number.isFinite(factor)) continue;
      if (out === stats) out = { ...stats };
      out = { ...out, [stat]: Math.max(0, Math.min(100, Math.round(base * factor))) };
    }
  }
  return out;
}

/**
 * The career-pay factor of the genes a life holds (`business_acumen` 1.15,
 * `genius` 1.5). 1 for a founder, who holds none. Never non-finite or <= 0.
 */
export function geneticCareerPay(state: { activeTraits?: unknown } | null | undefined): number {
  let mult = 1;
  for (const id of heldGeneticTraits(state)) {
    const pay = getTraitById(id)?.effects.careerPay;
    if (typeof pay === 'number' && Number.isFinite(pay) && pay > 0) mult *= pay;
  }
  return Number.isFinite(mult) && mult > 0 ? mult : 1;
}

const STAT_LABEL: Record<GeneticStat, string> = {
  health: 'health',
  happiness: 'happiness',
  energy: 'energy',
  fitness: 'fitness',
  reputation: 'reputation',
};

const signedPercent = (factor: number): string => {
  const pct = Math.round((factor - 1) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
};

/**
 * The player-facing lines for one trait, GENERATED from the effects the game
 * applies (the Mindset rule, CLAUDE.md §4.9). Planned effects are never named.
 */
export function describeGeneticTrait(id: string): string[] {
  const trait = getTraitById(id);
  if (!trait) return [];
  const lines: string[] = [];
  for (const [stat, factor] of Object.entries(trait.effects.startingStats ?? {}) as [GeneticStat, number | undefined][]) {
    if (typeof factor === 'number' && factor !== 1) lines.push(`Starting ${STAT_LABEL[stat]} ${signedPercent(factor)}`);
  }
  const pay = trait.effects.careerPay;
  if (typeof pay === 'number' && pay !== 1) lines.push(`Job pay ${signedPercent(pay)}`);
  return lines;
}

export interface GeneticTraitView {
  id: string;
  name: string;
  polarity: GeneticTrait['polarity'];
  lines: string[];
}

/** What a panel shows for a list of trait ids: known traits only, copy generated. */
export function geneticTraitViews(ids: unknown): GeneticTraitView[] {
  return geneticTraitsOf(ids).map((id) => {
    const trait = getTraitById(id) as GeneticTrait;
    return { id, name: trait.name, polarity: trait.polarity, lines: describeGeneticTrait(id) };
  });
}

export { GENETIC_TRAITS, getTraitById };
