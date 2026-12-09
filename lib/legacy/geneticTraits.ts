/**
 * The genetic trait catalogue (SOC-5).
 *
 * One table, read by one module (`./genetics`). `effects` holds ONLY what the
 * game applies, and the copy on every screen is generated from it
 * (`describeGeneticTrait`), the same rule as the Mindset table (CLAUDE.md §4.9):
 *
 *   - `startingStats`: multipliers on an HEIR's starting stats, applied once at
 *     the handover (`lib/prestige/prestigeExecution.ts`). A founder never gets them.
 *   - `careerPay`: a factor in `careerPayMultiplier` (`lib/careers/weeklySalary.ts`),
 *     the single payroll seam.
 *
 * Effects a trait was authored with but nothing applies yet (skill learning
 * rates, a bond bonus, spending and luck hooks) live in `plannedEffects`: never
 * read, never described. A trait whose every effect is planned is
 * `rollable: false`, so no child is born holding a promise the game does not
 * keep. Wire a seam, move the number into `effects`, add a generator line in
 * `describeGeneticTrait`, then make it rollable.
 */

export type TraitType = 'physical' | 'mental' | 'social' | 'economic' | 'special';
export type TraitPolarity = 'positive' | 'negative' | 'neutral';

/** The starting stats a genetic trait can scale. */
export type GeneticStat = 'health' | 'happiness' | 'energy' | 'fitness' | 'reputation';

export interface GeneticEffects {
  /** Multipliers on an heir's starting stats (1.2 = +20%). Clamped 0-100 after. */
  startingStats?: Partial<Record<GeneticStat, number>>;
  /** Multiplier on weekly career pay, through `careerPayMultiplier`. */
  careerPay?: number;
}

export interface PlannedGeneticEffects {
  skillLearningRates?: Record<string, number>;
  relationshipBonus?: number;
  specialEffect?: string;
}

export interface GeneticTrait {
  id: string;
  name: string;
  type: TraitType;
  polarity: TraitPolarity;
  /** 0-1: chance to appear in a random genome, or as a mutation. */
  probability: number;
  /** 0-1: chance to pass on from one parent; higher wins a group conflict. */
  dominance: number;
  /** Traits in the same group are never held together. */
  exclusivityGroup?: string;
  /** False when nothing in `effects` is applied yet: never rolled or inherited. */
  rollable: boolean;
  effects: GeneticEffects;
  plannedEffects?: PlannedGeneticEffects;
}

export const GENETIC_TRAITS: readonly GeneticTrait[] = [
  // PHYSICAL
  {
    id: 'strong_constitution',
    name: 'Strong Constitution',
    type: 'physical',
    polarity: 'positive',
    probability: 0.3,
    dominance: 0.6,
    exclusivityGroup: 'constitution',
    rollable: true,
    effects: { startingStats: { health: 1.2, energy: 1.1 } },
  },
  {
    id: 'weak_immune_system',
    name: 'Weak Immune System',
    type: 'physical',
    polarity: 'negative',
    probability: 0.2,
    dominance: 0.4,
    exclusivityGroup: 'constitution',
    rollable: true,
    effects: { startingStats: { health: 0.8, energy: 0.9 } },
  },
  {
    id: 'athletic_genes',
    name: 'Athletic Genes',
    type: 'physical',
    polarity: 'positive',
    probability: 0.25,
    dominance: 0.5,
    rollable: true,
    effects: { startingStats: { fitness: 1.3 } },
    plannedEffects: { skillLearningRates: { sports: 1.5 } },
  },

  // MENTAL
  {
    id: 'quick_learner',
    name: 'Quick Learner',
    type: 'mental',
    polarity: 'positive',
    probability: 0.2,
    dominance: 0.5,
    exclusivityGroup: 'learning',
    rollable: false,
    effects: {},
    plannedEffects: { skillLearningRates: { all: 1.2 } },
  },
  {
    id: 'slow_learner',
    name: 'Slow Learner',
    type: 'mental',
    polarity: 'negative',
    probability: 0.15,
    dominance: 0.4,
    exclusivityGroup: 'learning',
    rollable: false,
    effects: {},
    plannedEffects: { skillLearningRates: { all: 0.8 } },
  },
  {
    id: 'creative_spark',
    name: 'Creative Spark',
    type: 'mental',
    polarity: 'positive',
    probability: 0.2,
    dominance: 0.5,
    rollable: true,
    effects: { startingStats: { happiness: 1.1 } },
    plannedEffects: { skillLearningRates: { music: 1.3, writing: 1.3, painting: 1.3 } },
  },

  // SOCIAL
  {
    id: 'natural_charisma',
    name: 'Natural Charisma',
    type: 'social',
    polarity: 'positive',
    probability: 0.2,
    dominance: 0.6,
    exclusivityGroup: 'social',
    rollable: true,
    effects: { startingStats: { reputation: 1.2 } },
    plannedEffects: { relationshipBonus: 1.2 },
  },
  {
    id: 'introverted',
    name: 'Introverted',
    type: 'social',
    polarity: 'neutral',
    probability: 0.3,
    dominance: 0.5,
    exclusivityGroup: 'social',
    rollable: true,
    effects: { startingStats: { energy: 0.9 } },
    plannedEffects: { relationshipBonus: 0.9 },
  },

  // ECONOMIC
  {
    id: 'business_acumen',
    name: 'Business Acumen',
    type: 'economic',
    polarity: 'positive',
    probability: 0.15,
    dominance: 0.5,
    rollable: true,
    effects: { careerPay: 1.15 },
    plannedEffects: { skillLearningRates: { business: 1.4 } },
  },
  {
    id: 'frugal',
    name: 'Frugal',
    type: 'economic',
    polarity: 'positive',
    probability: 0.25,
    dominance: 0.5,
    exclusivityGroup: 'spending',
    rollable: false,
    effects: {},
    plannedEffects: { specialEffect: 'reduced_expenses' },
  },
  {
    id: 'spendthrift',
    name: 'Spendthrift',
    type: 'economic',
    polarity: 'negative',
    probability: 0.2,
    dominance: 0.4,
    exclusivityGroup: 'spending',
    rollable: false,
    effects: {},
    plannedEffects: { specialEffect: 'increased_expenses' },
  },

  // SPECIAL
  {
    id: 'genius',
    name: 'Genius',
    type: 'special',
    polarity: 'positive',
    probability: 0.01, // very rare
    dominance: 0.1, // recessive
    rollable: true,
    effects: { startingStats: { happiness: 0.9 }, careerPay: 1.5 },
    plannedEffects: { skillLearningRates: { all: 2.0 } },
  },
  {
    id: 'lucky',
    name: 'Born Lucky',
    type: 'special',
    polarity: 'positive',
    probability: 0.05,
    dominance: 0.3,
    rollable: false,
    effects: {},
    plannedEffects: { specialEffect: 'event_luck_bonus' },
  },
];

const BY_ID: ReadonlyMap<string, GeneticTrait> = new Map(GENETIC_TRAITS.map((t) => [t.id, t]));

export function getTraitById(id: unknown): GeneticTrait | undefined {
  return typeof id === 'string' ? BY_ID.get(id) : undefined;
}

/** The traits a genome can hold today, in catalogue order. */
export const ROLLABLE_GENETIC_TRAITS: readonly GeneticTrait[] = GENETIC_TRAITS.filter((t) => t.rollable);
