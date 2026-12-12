/**
 * The onboarding catalogue's art map (S1 O4 / O6, immersive Stage 9).
 *
 * Every life path, challenge and perk names ONE studio-night object, plus the
 * glow part that lights when the option is chosen (a life path or challenge)
 * or earned (a perk). It used to be `lib/config/entryArtwork.ts`, which mapped
 * ids to the grey Blender `scenes/entry-*` props and shared them (one office
 * still for three life paths), with the cartoon `assets/images/Scenarios`
 * paintings as fallbacks. It lives on the components side now because the art
 * table it reads (`components/stage/studioNightArt.ts`) does: `lib/` may not
 * import values from `components/`.
 *
 * Rules:
 *   - life paths never share an object (the player picks a life by its
 *     picture, so two identical pictures make two lives indistinguishable);
 *   - challenges may share a FAMILY with a life path or another challenge;
 *   - perks are unique among perks;
 *   - Mindsets have no object at all: a Mindset is a light on the player's
 *     own avatar (`MindsetStage`), not a prop.
 *
 * `__tests__/onboarding/entryArt.test.ts` fails when a catalogue id has no
 * entry, so a new scenario without art cannot ship silently.
 */
import type { ImageSourcePropType } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';

export type StudioNightKey = keyof typeof studioNightArt;

export interface EntryArtSpec {
  /** The studio-night object. */
  object: StudioNightKey;
  /** The mask part that lights. Default: the object's first part, if any. */
  glow?: string;
}

export interface EntryArt {
  object: StudioNightKey;
  base: ImageSourcePropType;
  /** The part that lights on select / earn, or null for an object with no mask. */
  glow: { part: string; source: ImageSourcePropType } | null;
}

/** Fifteen life paths, fifteen different objects. */
export const LIFE_PATH_ART: Readonly<Record<string, EntryArtSpec>> = {
  food_courier: { object: 'deliveryBag' },
  corporate_intern: { object: 'idBadge' },
  tech_prodigy: { object: 'laptop' },
  aspiring_entrepreneur: { object: 'shopShutter' },
  fitness_enthusiast: { object: 'kettlebell' },
  highschool_dropout: { object: 'backpack' },
  street_hustler: { object: 'cashPhone' },
  influencer_wannabe: { object: 'ringLight' },
  trust_fund_baby: { object: 'safe' },
  immigrant_story: { object: 'suitcase' },
  second_chance: { object: 'keyTag' },
  single_parent_life: { object: 'stroller' },
  medical_student: { object: 'stethoscope' },
  military_recruit: { object: 'duffel' },
  real_estate_hustler: { object: 'rentSign' },
};

/**
 * Challenges. There is no studio-night plant yet, so Balanced Life takes the
 * picture frame (its goal is five real relationships) and Late Bloomer the
 * hourglass (time, the family Speedrun also uses).
 */
export const CHALLENGE_ART: Readonly<Record<string, EntryArtSpec>> = {
  rags_to_riches: { object: 'coin' },
  debt_escape: { object: 'wallet', glow: 'chip' },
  lottery_winner: { object: 'dice' },
  academic_excellence: { object: 'bookStack' },
  social_butterfly: { object: 'phone' },
  entrepreneur: { object: 'shopShutter' },
  family_focused: { object: 'plinthWide' },
  single_parent: { object: 'stroller' },
  criminal_empire: { object: 'safe' },
  political_dynasty: { object: 'diploma' },
  tech_mogul: { object: 'serverRack' },
  real_estate_tycoon: { object: 'houseMansion' },
  speedrun: { object: 'hourglass' },
  balanced_life: { object: 'frame' },
  minimalist: { object: 'lamp' },
  late_bloomer: { object: 'hourglass' },
  fame_seeker: { object: 'ringLight' },
  athletes_journey: { object: 'kettlebell' },
  creative_legend: { object: 'headphones' },
  redemption_arc: { object: 'keyTag' },
  health_recovery: { object: 'pillBottle' },
  world_traveler: { object: 'suitcase' },
  survival_expert: { object: 'backpack' },
};

/**
 * Perks, one object each. No studio-night pill, cold wallet or plant exists
 * yet: Longevity takes the pill bottle, Blockchain Believer the crypto coin
 * (Crypto's own glyph) and Inner Peace the headphones.
 */
export const PERK_ART: Readonly<Record<string, EntryArtSpec>> = {
  astute_planner: { object: 'desk', glow: 'lamp' },
  legacy_builder: { object: 'keys' },
  iron_will: { object: 'kettlebell' },
  social_butterfly: { object: 'phone' },
  fast_learner: { object: 'bookStack' },
  financial_guru: { object: 'coinStack' },
  lucky_charm: { object: 'dice' },
  longevity: { object: 'pillBottle' },
  optimist: { object: 'lamp' },
  trust_fund: { object: 'safe' },
  family_first: { object: 'stroller' },
  crime_boss: { object: 'cashPhone' },
  escape_master: { object: 'keyTag' },
  legacy_guardian: { object: 'diploma' },
  innovator: { object: 'laptop' },
  landlord: { object: 'rentSign' },
  blockchain_believer: { object: 'coin' },
  collector_spirit: { object: 'giftBox' },
  star_quality: { object: 'crown' },
  inner_peace: { object: 'headphones' },
};

/** Shown only if an id somehow has no entry (the coverage test forbids it). */
const FALLBACK: EntryArtSpec = { object: 'briefcase' };

export function resolveEntryArt(spec: EntryArtSpec): EntryArt {
  const asset = studioNightArt[spec.object];
  // Every asset's mask record is keyed by its own part names; read it as a
  // plain string map so one resolver serves the whole table.
  const masks: Readonly<Record<string, ImageSourcePropType>> = asset.masks;
  const part = spec.glow ?? Object.keys(masks)[0];
  const source = part ? masks[part] : undefined;
  return {
    object: spec.object,
    base: asset.base,
    glow: part && source ? { part, source } : null,
  };
}

export const lifePathArt = (id: string): EntryArt => resolveEntryArt(LIFE_PATH_ART[id] ?? FALLBACK);
export const challengeArt = (id: string): EntryArt => resolveEntryArt(CHALLENGE_ART[id] ?? FALLBACK);
export const perkArt = (id: string): EntryArt => resolveEntryArt(PERK_ART[id] ?? FALLBACK);
