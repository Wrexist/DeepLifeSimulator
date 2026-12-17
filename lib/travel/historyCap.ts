/**
 * How much trip history a life keeps, and when the oldest kept trip is
 * provably the first.
 *
 * `travel.travelHistory` is capped at write time (`TravelActions`, the last
 * `TRAVEL_HISTORY_CAP` trips) and again by the save prune
 * (`utils/saveQueue.ts` `pruneSaveData`: `cap(100)`, halved to 50 on the
 * over-size retry). Once a cut has happened the oldest kept entry is not the
 * first trip any more, and nothing records that a cut happened. A cut only
 * ever leaves at least `TRAVEL_HISTORY_COMPLETE_BELOW` entries, so a history
 * shorter than that has never been cut and still starts at the first trip.
 * `__tests__/travel/travelHistoryCap.test.ts` pins both numbers against the
 * prune.
 */

/** Trips kept at write time. */
export const TRAVEL_HISTORY_CAP = 100;

/** The smallest length any cut leaves (the prune's halved cap). */
export const TRAVEL_HISTORY_COMPLETE_BELOW = 50;

/** True when the kept history provably begins at the life's first trip. */
export function travelHistoryIsComplete(length: number): boolean {
  return Number.isFinite(length) && length < TRAVEL_HISTORY_COMPLETE_BELOW;
}
