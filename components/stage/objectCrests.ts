/**
 * Which shipped studio-night object stands for an ambition, a weekly
 * challenge or a live event (Immersive 2 W6).
 *
 * These cards used to draw an emoji as their crest. The game already ships a
 * lit object for each subject, so the crest is now that object: a crown for
 * politics, a stroller for a dynasty, a suitcase for travel. No new art.
 *
 * Every key is typed against `studioNightArt`, so a renamed or removed bake
 * fails the type check, and every lookup has a fallback, so a new id still
 * draws an object rather than nothing.
 *
 * Live event definitions can arrive from remote content. Their `emoji` field
 * is IGNORED here: the object is picked from the compiled-in objective
 * registry ids the definition references (`lib/liveops/objectives.ts`), so
 * remote content stays data and can never put text-as-art on the card
 * (`docs/LIVEOPS.md`).
 */
import type { studioNightArt } from './studioNightArt';

export type StudioNightObjectKey = keyof typeof studioNightArt;

// ---------------------------------------------------------------------------
// Ambitions
// ---------------------------------------------------------------------------

export const AMBITION_OBJECT: Readonly<Record<string, StudioNightObjectKey>> = {
  business_empire: 'briefcase',
  global_celebrity: 'ringLight',
  raise_dynasty: 'stroller',
  rule_politics: 'crown',
  master_craft: 'diploma',
  amass_fortune: 'safe',
  life_of_crime: 'duffel',
  true_love: 'frame',
};

export const DEFAULT_AMBITION_OBJECT: StudioNightObjectKey = 'crown';

export function ambitionObject(id: string | null | undefined): StudioNightObjectKey {
  return (id && AMBITION_OBJECT[id]) || DEFAULT_AMBITION_OBJECT;
}

// ---------------------------------------------------------------------------
// Weekly challenges
// ---------------------------------------------------------------------------

export const CHALLENGE_OBJECT: Readonly<Record<string, StudioNightObjectKey>> = {
  wc_monopoly: 'keys',
  wc_scholar: 'diploma',
  wc_fitness_guru: 'kettlebell',
  wc_social_butterfly: 'phone',
  wc_tycoon: 'briefcase',
  wc_balanced_life: 'gem',
  wc_investor: 'coinStack',
  wc_family_values: 'frame',
  wc_survivor: 'hourglass',
  wc_influencer: 'ringLight',
  wc_pet_lover: 'workPetCare',
  wc_globe_trotter: 'suitcase',
};

export const DEFAULT_CHALLENGE_OBJECT: StudioNightObjectKey = 'crown';

export function challengeObject(id: string | null | undefined): StudioNightObjectKey {
  return (id && CHALLENGE_OBJECT[id]) || DEFAULT_CHALLENGE_OBJECT;
}

// ---------------------------------------------------------------------------
// Live events
// ---------------------------------------------------------------------------

/**
 * Objective registry id -> object, in priority order: the first objective in
 * this list that an event uses decides its crest. The specific asks (a
 * property, a company, a child) come before the generic ones (cash, time
 * played), so "own a home, stay alive 8 weeks" shows the keys, not the clock.
 */
export const LIVE_OBJECTIVE_OBJECT: readonly (readonly [string, StudioNightObjectKey])[] = [
  ['properties_owned', 'keys'],
  ['companies_owned', 'briefcase'],
  ['educations_completed', 'diploma'],
  ['children', 'stroller'],
  ['is_married', 'frame'],
  ['luxury_items_owned', 'gem'],
  ['achievements_unlocked', 'crown'],
  ['net_worth', 'safe'],
  ['highest_salary', 'idBadge'],
  ['weeks_worked', 'briefcase'],
  ['lifetime_earned', 'coinStack'],
  ['cash_on_hand', 'wallet'],
  ['reputation', 'crown'],
  ['health', 'kettlebell'],
  ['happiness', 'giftBox'],
  ['weeks_this_life', 'hourglass'],
];

/** An event whose objectives name nothing known: a time-boxed thing, an hourglass. */
export const DEFAULT_LIVE_EVENT_OBJECT: StudioNightObjectKey = 'hourglass';

export function liveEventObject(
  definition: { objectives?: readonly { objectiveId?: string }[] } | null | undefined,
): StudioNightObjectKey {
  const ids = new Set(
    (Array.isArray(definition?.objectives) ? definition.objectives : [])
      .map((o) => (o && typeof o.objectiveId === 'string' ? o.objectiveId : ''))
      .filter(Boolean),
  );
  for (const [objectiveId, art] of LIVE_OBJECTIVE_OBJECT) {
    if (ids.has(objectiveId)) return art;
  }
  return DEFAULT_LIVE_EVENT_OBJECT;
}
