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

/**
 * Meeting venue (`MEET_VENUES` ids, stored as `metAt.venue`) -> its place.
 * Only the venues whose place IS the room: class is the lecture room, the gym
 * is the gym. Work, the building and the street have no shipped room that is
 * where those people actually met, and a stand-in (a cafe for the office, a
 * lounge for the stairwell) would tell the player they met somebody somewhere
 * they did not (the v51 rule), so those venues have no place and the screen
 * draws none.
 */
export const MEET_VENUE_PLACE: Readonly<Record<string, DatePlaceArt>> = {
  class: 'destinationUniversity',
  gym: 'destinationGym',
};

export function sparkDatePlace(venueId: string | undefined | null): DatePlaceArt | null {
  if (!venueId) return null;
  return (SPARK_DATE_PLACE as Readonly<Record<string, DatePlaceArt | null>>)[venueId] ?? null;
}

export function meetVenuePlace(venueId: string | undefined | null): DatePlaceArt | null {
  if (!venueId) return null;
  return MEET_VENUE_PLACE[venueId] ?? null;
}
