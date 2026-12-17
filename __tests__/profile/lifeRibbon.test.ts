/** IM4-08: the life ribbon reads saved fields only, newest first, nothing invented. */
import { buildLifeRibbon } from '@/lib/profile/lifeRibbon';
import { TRAVEL_HISTORY_CAP, TRAVEL_HISTORY_COMPLETE_BELOW } from '@/lib/travel/historyCap';
import { createTestGameState } from '../helpers/createTestGameState';
import type { ChildInfo, GameState, RealEstate, Relationship } from '@/contexts/game/types';

const person = (id: string, name: string, extra: Partial<Relationship> = {}): Relationship => ({
  id, name, type: 'friend', relationshipScore: 50, personality: 'kind', gender: 'female', age: 30, ...extra,
});
const child = (id: string, name: string, birthWeeksLived: number): ChildInfo => ({
  ...person(id, name), type: 'child', age: 0, birthWeeksLived,
});
const home = (id: string, name: string, owned: boolean, purchasedWeek: number): RealEstate => ({
  id, name, price: 100_000, weeklyHappiness: 0, weeklyEnergy: 0, owned, interior: [], upgradeLevel: 0, purchasedWeek,
});

const life = (over: Partial<GameState>) => createTestGameState({ weeksLived: 400, lifeStartWeek: 100, journal: [], eventLog: [], ...over });

describe('buildLifeRibbon', () => {
  it('collects jobs, people met, marriage, births, homes and first trips, newest first', () => {
    const base = createTestGameState();
    const state = life({
      lifetimeStatistics: {
        ...base.lifetimeStatistics!,
        careerHistory: [{ job: 'Engineer', title: 'Engineer', startWeek: 120, endWeek: 200, weeks: 80, earnings: 0 }],
      },
      relationships: [
        person('r1', 'Alex Rivera', { metAt: { venue: 'gym', label: 'Met at the gym', week: 30 } }),
        person('r2', 'No Origin'),
      ],
      family: { ...base.family, children: [child('c1', 'Mia', 300)] },
      realEstate: [home('h1', 'Starter Condo', true, 250), home('h2', 'Not Mine', false, 260)],
      travel: {
        passportOwned: false,
        businessOpportunities: {},
        ...base.travel,
        visitedDestinations: ['paris'],
        travelHistory: [
          { destinationId: 'paris', week: 220, year: 2026 },
          { destinationId: 'paris', week: 280, year: 2027 },
        ],
      },
    });
    const { items } = buildLifeRibbon(state);
    const ids = items.map((i) => i.id);
    expect(ids).toEqual([
      'tl:birth:c1', // 300
      'home:h1', // 250
      'trip:paris', // 220, the first trip; the second is not a milestone
      'tl:career-end:0', // 200
      'met:r1', // lifeStartWeek 100 + metAt.week 30
      'tl:career-start:0', // 120
    ]);
    // Strictly newest first.
    for (let i = 1; i < items.length; i++) expect(items[i - 1].week).toBeGreaterThanOrEqual(items[i].week);
    const met = items.find((i) => i.id === 'met:r1')!;
    expect(met).toMatchObject({ kind: 'met', week: 130, title: 'Met Alex Rivera', detail: 'Met at the gym' });
    expect(items.find((i) => i.id === 'trip:paris')).toMatchObject({ week: 220, title: 'First trip to Paris' });
    // No origin, no row; a home not owned, no row.
    expect(ids).not.toContain('met:r2');
    expect(ids).not.toContain('home:h2');
  });

  it('calls a trip the first only while the capped history provably reaches it (juror P2-4)', () => {
    const base = createTestGameState();
    const withTrips = (n: number) =>
      life({
        travel: {
          visitedDestinations: [],
          passportOwned: false,
          businessOpportunities: {},
          ...base.travel,
          travelHistory: Array.from({ length: n }, (_, i) => ({ destinationId: i % 2 ? 'paris' : 'tokyo', week: 150 + i, year: 2025 })),
        },
      });
    const title = (n: number) => buildLifeRibbon(withTrips(n)).items.find((i) => i.id === 'trip:paris')?.title;
    expect(title(10)).toBe('First trip to Paris');
    expect(title(TRAVEL_HISTORY_COMPLETE_BELOW - 1)).toBe('First trip to Paris');
    // A history this long may have been cut; its oldest kept trip is just a trip.
    expect(title(TRAVEL_HISTORY_COMPLETE_BELOW)).toBe('Trip to Paris');
    expect(title(TRAVEL_HISTORY_CAP)).toBe('Trip to Paris');
  });

  it('lists completed degrees apart, because the save has no week for them', () => {
    const edu = (id: string, name: string, completed: boolean) => ({ id, name, description: '', cost: 0, duration: 10, completed });
    const state = life({ educations: [edu('bus', 'Business Degree', true), edu('mba', 'MBA', false)] });
    const ribbon = buildLifeRibbon(state);
    expect(ribbon.undated).toEqual([{ id: 'degree:bus', kind: 'degree', title: 'Business Degree' }]);
    expect(ribbon.items.some((i) => i.kind === 'degree')).toBe(false);
  });

  it('is empty for a fresh life and survives a malformed source', () => {
    expect(buildLifeRibbon(life({ educations: [] })).items).toEqual([]);
    expect(buildLifeRibbon(null)).toEqual({ items: [], undated: [] });
    // A malformed record (no name, a non-finite week) loses its row only.
    const broken = life({
      realEstate: [home('h1', '', true, 250), home('h2', 'Odd', true, Number.NaN)],
      relationships: [person('r1', 'Sam', { metAt: { venue: 'gym', label: 'Gym', week: Number.NaN } })],
    });
    expect(() => buildLifeRibbon(broken)).not.toThrow();
    expect(buildLifeRibbon(broken).items).toEqual([]);
  });
});
