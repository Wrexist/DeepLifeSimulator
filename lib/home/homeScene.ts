/**
 * Home's life stage: which baked scene shows the life, and which of its lights
 * are on (immersive Stage 5, S1 "Home target", zone 1).
 *
 * Presentation only. Every input is an existing, read-only field; nothing here
 * writes state or adds a rule the game does not already apply. Cash and
 * investment properties must never invent a home: only a residence the player
 * LIVES in (`currentResidence`) or a tenancy they signed changes the scene.
 *
 * The scene ids are the keys of `studioNightArt` (components/stage). `lib/`
 * may not import component values, so the per-scene mask parts are written
 * here as names and `__tests__/home/homeScene.test.ts` pins every one of them
 * against the shipped art table.
 */
import type { GameState } from '@/contexts/game/types';
import type { WeekGlowRegion } from '@/utils/weekPulse';
import { computeHousingWellbeing, getRentalTier } from '@/lib/realEstate/rentals';
import { currentCareerOf } from '@/lib/careers/promotionState';
import { countStressfulEducations } from '@/lib/education/educationStress';
import { closeCircle } from '@/lib/social/closeness';
import { getCurrentSeason, type Season } from '@/lib/events/seasonalEvents';

export type HomeSceneKind = 'city' | 'room' | 'home';

/** The `studioNightArt` keys a Home stage can show. */
export type HomeSceneId =
  | 'city'
  | 'room'
  | 'roomShared'
  | 'roomBedsit'
  | 'home'
  | 'houseStudio'
  | 'houseCondo'
  | 'houseTownhouse'
  | 'houseSuburban'
  | 'housePenthouse'
  | 'houseMansion';

/**
 * Which baked mask part shows each logical light, per scene. A region a
 * scene cannot show is absent: it is still described in words.
 *   room, roomShared, roomBedsit   window / screen (laptop) / lamp (desk lamp)
 *   home            window / candle (stands in for the lamp)
 *   houses          window / screen (a study window) / lamp (a living-room
 *                   window). Since Immersive 2 Stage B (IM2 W2): before it a
 *                   house had a window part only, so owning a home turned off
 *                   the job and bond lights.
 *   city            window only (the street is never the player's home)
 */
export const HOME_SCENE_PARTS: Record<HomeSceneId, Partial<Record<WeekGlowRegion, string>>> = {
  city: { window: 'window' },
  room: { window: 'window', screen: 'screen', lamp: 'lamp' },
  roomShared: { window: 'window', screen: 'screen', lamp: 'lamp' },
  roomBedsit: { window: 'window', screen: 'screen', lamp: 'lamp' },
  home: { window: 'window', lamp: 'candle' },
  houseStudio: { window: 'window', screen: 'screen', lamp: 'lamp' },
  houseCondo: { window: 'window', screen: 'screen', lamp: 'lamp' },
  houseTownhouse: { window: 'window', screen: 'screen', lamp: 'lamp' },
  houseSuburban: { window: 'window', screen: 'screen', lamp: 'lamp' },
  housePenthouse: { window: 'window', screen: 'screen', lamp: 'lamp' },
  houseMansion: { window: 'window', screen: 'screen', lamp: 'lamp' },
};

/**
 * Tenancy -> scene. Unknown tiers never reach this (they resolve as homeless).
 * The three cheapest tiers each have their own room (IM2 W7): two beds and a
 * shared desk, a bed beside a kitchenette, and the starter studio.
 */
const RENTAL_SCENE: Record<string, HomeSceneId> = {
  'shared-room': 'roomShared',
  bedsit: 'roomBedsit',
  'rented-studio': 'room',
  'rented-apartment': 'home',
  'rented-house': 'houseSuburban',
  'rented-penthouse': 'housePenthouse',
};

/** Owned residence, by `RESIDENTIAL_CATALOG` id (lib/realEstate/catalog.ts) -> scene. */
const OWNED_SCENE: Record<string, HomeSceneId> = {
  'studio-apt': 'houseStudio',
  'city-apt': 'houseCondo',
  duplex: 'houseTownhouse',
  'sub-house': 'houseSuburban',
  'lux-condo': 'houseCondo',
  townhouse: 'houseTownhouse',
  mansion: 'houseMansion',
  penthouse: 'housePenthouse',
};

/** An owned residence the catalogue does not know (a legacy or seeded id), by price. */
export function ownedSceneByPrice(price: number | undefined): HomeSceneId {
  const p = typeof price === 'number' && Number.isFinite(price) ? price : 0;
  if (p >= 2_000_000) return 'housePenthouse';
  if (p >= 1_000_000) return 'houseTownhouse';
  if (p >= 300_000) return 'houseSuburban';
  return 'houseStudio';
}

/**
 * The scene a housing tier shows, so Market's housing ladder draws exactly the
 * home the player will see on the Home stage (Stage 6, S2 L2: "one asset set,
 * two screens"). Rentals by tier id, owned homes by catalogue id with the
 * same price fallback resolveHomeScene uses.
 */
export function rentalSceneId(tierId: string): HomeSceneId {
  return RENTAL_SCENE[tierId] ?? 'room';
}

export function ownedSceneId(propertyId: string, price?: number): HomeSceneId {
  return OWNED_SCENE[propertyId] ?? ownedSceneByPrice(price);
}

/** The studio-night strip keys for Home's seasonal ground strip (IM2 W15). */
export type SeasonStripId = 'seasonWinter' | 'seasonSpring' | 'seasonSummer' | 'seasonAutumn';

const SEASON_STRIP: Record<Season, SeasonStripId> = {
  winter: 'seasonWinter',
  spring: 'seasonSpring',
  summer: 'seasonSummer',
  fall: 'seasonAutumn',
};

/** The words for the strip, for an accessibility label. */
export const SEASON_WORDS: Record<SeasonStripId, string> = {
  seasonWinter: 'winter',
  seasonSpring: 'spring',
  seasonSummer: 'summer',
  seasonAutumn: 'autumn',
};

/**
 * Home's static seasonal ground strip: the season the calendar shows
 * (`getCurrentSeason`, the same month table the season events read), so it is
 * state, not decoration. Presentation only; no animation.
 */
export function seasonStripId(weeksLived: number | undefined): SeasonStripId {
  const season = getCurrentSeason(typeof weeksLived === 'number' ? weeksLived : 0).season;
  return SEASON_STRIP[season] ?? 'seasonWinter';
}

/** The three lights, each one a system: home is fine, work or study, a close bond. */
export interface HomeLights {
  window: boolean;
  screen: boolean;
  lamp: boolean;
}

/** The words for each region in the accessibility label (state is never colour-only). */
export const LIGHT_WORDS: Record<WeekGlowRegion, string> = {
  window: 'window',
  screen: 'desk',
  lamp: 'lamp',
};

const REGION_ORDER: readonly WeekGlowRegion[] = ['window', 'screen', 'lamp'];

/** "Lights: window on, desk off, lamp on" - all three regions, shown or not. */
export function describeLights(lights: HomeLights): string {
  return `Lights: ${REGION_ORDER.map((r) => `${LIGHT_WORDS[r]} ${lights[r] ? 'on' : 'off'}`).join(', ')}`;
}

/** Presentation only. Cash and investment properties must never invent a home. */
export function resolveHomeScene(state: GameState) {
  const housing = computeHousingWellbeing(state);
  const residence = housing.owned
    ? state.realEstate?.find(p => p?.owned && p.currentResidence === true)
    : undefined;
  const rental = !housing.owned ? getRentalTier(state.rental?.tierId) : undefined;

  const sceneId: HomeSceneId = housing.homeless
    ? 'city'
    : residence
      ? OWNED_SCENE[residence.id] ?? ownedSceneByPrice(residence.price)
      : RENTAL_SCENE[rental?.id ?? ''] ?? 'room';

  const kind: HomeSceneKind = housing.homeless ? 'city'
    : residence || (rental && ['rented-apartment', 'rented-house', 'rented-penthouse'].includes(rental.id))
      ? 'home' : 'room';

  const overdue = typeof state.overdueBalance === 'number' && Number.isFinite(state.overdueBalance)
    ? state.overdueBalance
    : 0;
  const missedRent = !housing.owned && (state.rental?.missedWeeks ?? 0) > 0;
  const lights: HomeLights = {
    // Home and rent are fine. Never on for the street: those windows are other people's.
    window: !housing.homeless && overdue <= 0 && !missedRent,
    // A job or a course under way (the same "enrolled, not paused, not finished" count the tick uses).
    screen: !!currentCareerOf(state) || countStressfulEducations(state.educations) > 0,
    // Somebody at "close" or above (lib/social/closeness, children excluded there).
    lamp: closeCircle(state).length > 0,
  };

  const title = residence?.name || rental?.name || 'A city of possibilities';
  const tenure = housing.homeless ? 'Your world' : housing.owned ? 'Owned home' : 'Rented home';
  const lightsLabel = describeLights(lights);

  return {
    kind,
    sceneId,
    title,
    subtitle: housing.homeless ? 'No home yet. Every life starts somewhere.'
      : housing.owned ? 'Your own place. A chapter you built.'
        : 'A place to come back to.',
    tenure,
    rent: housing.rent,
    lights,
    /** Logical region -> the scene's mask part, only for regions this scene can show. */
    parts: HOME_SCENE_PARTS[sceneId],
    lightsLabel,
    accessibilityLabel: `${title}, ${tenure.toLowerCase()}. ${lightsLabel}`,
  };
}

export type HomeScene = ReturnType<typeof resolveHomeScene>;

/**
 * "Alex Doe · Age 20 · Unemployed · Single": the identity line under the
 * stage's number. The same words IdentityCard's strip uses (its helpers are
 * private to the component), with the job read through `currentCareerOf` so
 * the line and the desk light can never disagree.
 */
export function homeIdentityLine(
  state: Pick<GameState, 'userProfile' | 'date' | 'careers' | 'currentJob' | 'relationships'>,
): string {
  const profile = state.userProfile;
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || '';
  const age = Math.floor(state.date?.age ?? 18);
  const career = currentCareerOf(state);
  const rung = career && Array.isArray(career.levels) ? career.levels[career.level] : undefined;
  const job = rung?.name ?? 'Unemployed';
  const rels = state.relationships ?? [];
  // Prefer the spouse: a partner earlier in the array must not mask a spouse.
  const partner = rels.find(r => r?.type === 'spouse') ?? rels.find(r => r?.type === 'partner');
  const status = partner
    ? partner.type === 'spouse'
      ? 'Married'
      : partner.engagementWeek != null
        ? 'Engaged'
        : 'In Relationship'
    : 'Single';
  return [name, `Age ${age}`, job, status].filter(Boolean).join(' · ');
}
