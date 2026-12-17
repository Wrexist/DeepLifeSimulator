/** IM4-02: the stamp book and the boarding pass read saved travel data only. */
import { DESTINATIONS } from '@/lib/travel/destinations';
import { boardingPassFor, passportStamps } from '@/lib/travel/passportBook';
import { createTestGameState } from '../helpers/createTestGameState';

const travelWith = (over: Record<string, unknown>) => ({
  ...createTestGameState().travel,
  visitedDestinations: [],
  travelHistory: [],
  ...over,
});

describe('passportStamps', () => {
  it('has one stamp per destination, none inked for a life that never travelled', () => {
    const stamps = passportStamps(travelWith({}));
    expect(stamps).toHaveLength(DESTINATIONS.length);
    expect(stamps.every((s) => !s.stamped && s.firstWeek === undefined && s.trips === 0)).toBe(true);
  });

  it('inks a visited place with its first and latest departure week', () => {
    const stamps = passportStamps(travelWith({
      visitedDestinations: ['paris'],
      travelHistory: [
        { destinationId: 'paris', week: 120, year: 2025 },
        { destinationId: 'tokyo', week: 130, year: 2025 },
        { destinationId: 'paris', week: 150, year: 2026 },
      ],
    }));
    const paris = stamps.find((s) => s.id === 'paris')!;
    expect(paris).toMatchObject({ stamped: true, firstWeek: 120, lastWeek: 150, trips: 2 });
    // Booked but never returned from: not a stamp (visited is written on return).
    expect(stamps.find((s) => s.id === 'tokyo')!.stamped).toBe(false);
  });

  it('a visit with no surviving history row gets no date (never a guessed one)', () => {
    const paris = passportStamps(travelWith({ visitedDestinations: ['paris'] })).find((s) => s.id === 'paris')!;
    expect(paris.stamped).toBe(true);
    expect(paris.firstWeek).toBeUndefined();
  });

  it('the trip in progress is not counted as a finished trip', () => {
    const paris = passportStamps(travelWith({
      visitedDestinations: ['paris'],
      travelHistory: [
        { destinationId: 'paris', week: 100, year: 2025 },
        { destinationId: 'paris', week: 200, year: 2027 },
      ],
      currentTrip: { destinationId: 'paris', startWeek: 200, returnWeek: 201 },
    })).find((s) => s.id === 'paris')!;
    expect(paris).toMatchObject({ firstWeek: 100, lastWeek: 100, trips: 1 });
  });

  it('survives a missing or malformed travel slice', () => {
    expect(passportStamps(undefined)).toHaveLength(DESTINATIONS.length);
    expect(boardingPassFor(null)).toBeNull();
  });
});

describe('boardingPassFor', () => {
  it('is the trip in progress when there is one', () => {
    expect(boardingPassFor(travelWith({
      currentTrip: { destinationId: 'rome', startWeek: 40, returnWeek: 42 },
      travelHistory: [{ destinationId: 'rome', week: 40, year: 2025 }],
    }))).toEqual({ kind: 'current', destinationId: 'rome', departedWeek: 40, returnWeek: 42 });
  });

  it('is the latest finished trip otherwise, and null for a life that never left', () => {
    expect(boardingPassFor(travelWith({}))).toBeNull();
    expect(boardingPassFor(travelWith({
      travelHistory: [
        { destinationId: 'rome', week: 40, year: 2025 },
        { destinationId: 'bali', week: 90, year: 2026 },
        { destinationId: 'paris', week: 60, year: 2025 },
      ],
    }))).toEqual({ kind: 'last', destinationId: 'bali', departedWeek: 90 });
  });
});
