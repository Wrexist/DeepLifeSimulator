/**
 * Places to meet people (Immersive 2 Stage D, IM2 W9): which studio-night
 * scene stands for a Spark date venue or the venue somebody was met at.
 *
 * Presentation only and read-only. The keys are the venue ids the save and
 * the dating screens already carry: `SparkDateVenueId` (the date the player
 * just chose, never stored) and `Relationship.metAt.venue` (v51) / the
 * Contacts introduction's `MeetVenue.id`. Nothing is written; an unknown or
 * absent venue has no place, and the screen draws none rather than a guess
 * (a fabricated "where you met" is the v51 rule's worst case).
 *
 * `lib/` may not import component values, so the scenes are named by their
 * `studioNightArt` key; `__tests__/social/datePlaces.test.ts` pins every key
 * against the shipped table and its `window` mask. The window is the one lit
 * part: it lights when the date went well.
 */
import type { SparkDateVenueId } from '@/lib/spark/conversation';

export type DatePlaceArt = 'destinationCafe' | 'destinationLounge' | 'destinationGym' | 'destinationUniversity';

/**
 * Spark date venue -> its place. Coffee is the cafe (the first date); dinner is
 * the lounge (the later, longer evening). "Something reckless" has no room to
 * stand in, so it has no place.
 */
export const SPARK_DATE_PLACE: Readonly<Record<SparkDateVenueId, DatePlaceArt | null>> = {
  coffee: 'destinationCafe',
  dinner: 'destinationLounge',
  adventure: null,
};

/** The place "Ask on a date" opens on, before a venue is picked: the cafe. */
export const ASK_ON_A_DATE_PLACE: DatePlaceArt = 'destinationCafe';

/**
 * Meeting venue (`MEET_VENUES` ids, stored as `metAt.venue`) -> its place.
 * Class is the lecture room, the gym is the gym. Work is the cafe ("saving you
 * a seat at lunch", the coffees the work venue charges), the building is the
 * lounge (a neighbor at home), and the neighborhood is the corner cafe.
 */
export const MEET_VENUE_PLACE: Readonly<Record<string, DatePlaceArt>> = {
  class: 'destinationUniversity',
  gym: 'destinationGym',
  work: 'destinationCafe',
  building: 'destinationLounge',
  street: 'destinationCafe',
};

export function sparkDatePlace(venueId: string | undefined | null): DatePlaceArt | null {
  if (!venueId) return null;
  return (SPARK_DATE_PLACE as Readonly<Record<string, DatePlaceArt | null>>)[venueId] ?? null;
}

export function meetVenuePlace(venueId: string | undefined | null): DatePlaceArt | null {
  if (!venueId) return null;
  return MEET_VENUE_PLACE[venueId] ?? null;
}
