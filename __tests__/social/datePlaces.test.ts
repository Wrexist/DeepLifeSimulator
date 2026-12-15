/**
 * IM2 W9: the date and meeting places are shipped scenes with a window mask,
 * and every venue the dating screens hold resolves to a place or, by design,
 * to none. Read-only: nothing here touches the save.
 */
import { studioNightArt } from '@/components/stage/studioNightArt';
import {
  MEET_VENUE_PLACE,
  SPARK_DATE_PLACE,
  meetVenuePlace,
  sparkDatePlace,
} from '@/lib/social/datePlaces';
import { MEET_VENUES } from '@/lib/social/meetPeople';
import { SPARK_DATE_VENUES } from '@/lib/spark/conversation';

describe('date places', () => {
  it('every place is a registered scene with a window mask', () => {
    const places = [...Object.values(MEET_VENUE_PLACE), ...Object.values(SPARK_DATE_PLACE)].filter(
      (p): p is NonNullable<typeof p> => !!p,
    );
    for (const p of places) {
      expect(studioNightArt[p].base).toBeDefined();
      expect(studioNightArt[p].masks.window).toBeDefined();
    }
  });

  it('every Spark date venue is mapped (coffee = cafe, dinner = lounge, reckless = none)', () => {
    for (const v of SPARK_DATE_VENUES) expect(v.id in SPARK_DATE_PLACE).toBe(true);
    expect(sparkDatePlace('coffee')).toBe('destinationCafe');
    expect(sparkDatePlace('dinner')).toBe('destinationLounge');
    expect(sparkDatePlace('adventure')).toBeNull();
    expect(sparkDatePlace(undefined)).toBeNull();
    expect(sparkDatePlace('unknown')).toBeNull();
  });

  it('only a venue whose place IS the room has one; everything else has none (no fabricated memory)', () => {
    expect(meetVenuePlace('gym')).toBe('destinationGym');
    expect(meetVenuePlace('class')).toBe('destinationUniversity');
    // Work, the building and the street have no shipped room that is where
    // those people met: a cafe or a lounge there would invent the meeting.
    for (const v of MEET_VENUES) {
      if (v.id === 'gym' || v.id === 'class') continue;
      expect(meetVenuePlace(v.id)).toBeNull();
    }
    expect(Object.keys(MEET_VENUE_PLACE).sort()).toEqual(['class', 'gym']);
    expect(meetVenuePlace(undefined)).toBeNull();
    expect(meetVenuePlace('spark')).toBeNull();
  });
});
