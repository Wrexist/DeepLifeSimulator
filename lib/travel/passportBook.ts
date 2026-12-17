/**
 * The passport stamp book and the boarding pass, read from saved travel data
 * (IM4-02). Pure and read-only: nothing here writes state or grants anything.
 *
 * A stamp is a destination the life has come back from
 * (`travel.visitedDestinations`, written by `returnFromTrip`). Its date is the
 * departure week of its first and latest trip in `travel.travelHistory`
 * (written at booking, absolute `weeksLived`). History keeps the last 100
 * trips, so a very old first visit can have no record left: that stamp shows
 * no date rather than a guessed one.
 */
import type { TravelState } from '@/contexts/game/types';
import { DESTINATIONS } from '@/lib/travel/destinations';

export interface PassportStamp {
  id: string;
  name: string;
  country: string;
  stamped: boolean;
  /** Departure week (absolute) of the earliest recorded trip, when known. */
  firstWeek?: number;
  /** Departure week (absolute) of the latest finished trip, when known. */
  lastWeek?: number;
  /** Finished trips on record. */
  trips: number;
}

type TravelSlice = Pick<TravelState, 'visitedDestinations' | 'travelHistory' | 'currentTrip'> | undefined | null;

const finiteWeek = (w: unknown): w is number => typeof w === 'number' && Number.isFinite(w) && w >= 0;

/**
 * History entries for trips that have finished: everything except the entry
 * the trip in progress wrote when it was booked.
 */
function finishedTrips(travel: TravelSlice) {
  const history = Array.isArray(travel?.travelHistory) ? travel!.travelHistory : [];
  const current = travel?.currentTrip;
  return history.filter(
    (h) =>
      h &&
      typeof h.destinationId === 'string' &&
      finiteWeek(h.week) &&
      !(current && h.destinationId === current.destinationId && h.week === current.startWeek),
  );
}

/** One stamp per destination, in catalogue order; stamped ones carry dates. */
export function passportStamps(travel: TravelSlice): PassportStamp[] {
  const visited = new Set(Array.isArray(travel?.visitedDestinations) ? travel!.visitedDestinations : []);
  const trips = finishedTrips(travel);
  return DESTINATIONS.map((dest) => {
    const mine = trips.filter((t) => t.destinationId === dest.id).map((t) => t.week);
    const stamped = visited.has(dest.id);
    return {
      id: dest.id,
      name: dest.name,
      country: dest.country,
      stamped,
      firstWeek: stamped && mine.length > 0 ? Math.min(...mine) : undefined,
      lastWeek: stamped && mine.length > 0 ? Math.max(...mine) : undefined,
      trips: stamped ? mine.length : 0,
    };
  });
}

export interface BoardingPassData {
  kind: 'current' | 'last';
  destinationId: string;
  /** Absolute departure week. */
  departedWeek: number;
  /** Absolute return week, known only for the trip in progress. */
  returnWeek?: number;
}

/**
 * The trip the pass shows: the one in progress, otherwise the most recent
 * finished trip. Null when the life has never travelled. The game has no
 * booked-but-not-departed trip, so there is no "next" trip to show.
 */
export function boardingPassFor(travel: TravelSlice): BoardingPassData | null {
  const current = travel?.currentTrip;
  if (current && typeof current.destinationId === 'string') {
    return {
      kind: 'current',
      destinationId: current.destinationId,
      departedWeek: finiteWeek(current.startWeek) ? current.startWeek : 0,
      returnWeek: finiteWeek(current.returnWeek) ? current.returnWeek : undefined,
    };
  }
  const trips = finishedTrips(travel);
  if (trips.length === 0) return null;
  // Latest departure; on a tie the later entry (history is append-only).
  let last = trips[0];
  for (const t of trips) if (t.week >= last.week) last = t;
  return { kind: 'last', destinationId: last.destinationId, departedWeek: last.week };
}
