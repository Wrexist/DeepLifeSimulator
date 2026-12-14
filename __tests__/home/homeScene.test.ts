/**
 * resolveHomeScene (Stage 5, S1 Home target zone 1): which bake shows the
 * life, and which lights are on. Pure, over createTestGameState.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import {
  HOME_SCENE_PARTS,
  describeLights,
  homeIdentityLine,
  ownedSceneByPrice,
  resolveHomeScene,
  type HomeSceneId,
  rentalSceneId,
  ownedSceneId,
} from '@/lib/home/homeScene';
import { RENTAL_TIERS, computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { RESIDENTIAL_CATALOG, COMMERCIAL_CATALOG } from '@/lib/realEstate/catalog';
import { BOND } from '@/lib/social/closeness';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { Career, Education, GameState, RealEstate, Relationship } from '@/contexts/game/types';

const homeless = (over: Parameters<typeof createTestGameState>[0] = {}) =>
  createTestGameState({ realEstate: [], rental: undefined, ...over });

const renting = (tierId: string, over: Parameters<typeof createTestGameState>[0] = {}) =>
  createTestGameState({ realEstate: [], rental: { tierId, startedWeek: 104 }, ...over });

function owning(entry: RealEstate, over: Parameters<typeof createTestGameState>[0] = {}): GameState {
  return createTestGameState({
    rental: undefined,
    realEstate: [{ ...entry, owned: true, currentResidence: true }],
    ...over,
  });
}

function rel(score: number, type: Relationship['type'] = 'friend'): Relationship {
  return { id: `r-${type}-${score}`, name: 'Sam', type, relationshipScore: score, personality: 'kind', gender: 'female', age: 30 };
}

function employed(state: GameState): GameState {
  const base = state.careers[0];
  const career: Career = { ...base, accepted: true, level: 0 };
  return { ...state, careers: [career, ...state.careers.slice(1)], currentJob: career.id };
}

function studying(state: GameState, over: Partial<Education> = {}): GameState {
  const edu: Education = {
    id: 'test-course', name: 'Test Course', description: '', cost: 0, duration: 10, completed: false,
    weeksRemaining: 5, ...over,
  };
  return { ...state, educations: [edu] };
}

describe('scene choice', () => {
  it('homeless is the city, however rich (cash never invents a home)', () => {
    const scene = resolveHomeScene(homeless({ stats: { money: 5_000_000 } }));
    expect(scene).toMatchObject({ sceneId: 'city', kind: 'city', tenure: 'Your world', rent: 0 });
  });

  const RENTAL_EXPECTED: Record<string, HomeSceneId> = {
    'shared-room': 'roomShared',
    bedsit: 'roomBedsit',
    'rented-studio': 'room',
    'rented-apartment': 'home',
    'rented-house': 'houseSuburban',
    'rented-penthouse': 'housePenthouse',
  };

  it('maps every rental tier the game has', () => {
    expect(RENTAL_TIERS.map((t) => t.id).sort()).toEqual(Object.keys(RENTAL_EXPECTED).sort());
  });

  it.each(RENTAL_TIERS)('rental $id -> its scene, its name and the canonical rent', (tier) => {
    const state = renting(tier.id);
    expect(resolveHomeScene(state)).toMatchObject({
      sceneId: RENTAL_EXPECTED[tier.id],
      title: tier.name,
      tenure: 'Rented home',
      rent: computeHousingWellbeing(state).rent,
    });
  });

  const OWNED_EXPECTED: Record<string, HomeSceneId> = {
    'studio-apt': 'houseStudio',
    'city-apt': 'houseCondo',
    duplex: 'houseTownhouse',
    'sub-house': 'houseSuburban',
    'lux-condo': 'houseCondo',
    townhouse: 'houseTownhouse',
    mansion: 'houseMansion',
    penthouse: 'housePenthouse',
  };

  it('maps every residential catalogue id', () => {
    expect(RESIDENTIAL_CATALOG.map((c) => c.id).sort()).toEqual(Object.keys(OWNED_EXPECTED).sort());
  });

  it.each(RESIDENTIAL_CATALOG)('owned $id -> its exterior bake', (entry) => {
    expect(resolveHomeScene(owning(entry))).toMatchObject({
      sceneId: OWNED_EXPECTED[entry.id],
      kind: 'home',
      title: entry.name,
      tenure: 'Owned home',
      rent: 0,
    });
  });

  it.each([
    [8_000_000, 'housePenthouse'],
    [2_000_000, 'housePenthouse'],
    [1_999_999, 'houseTownhouse'],
    [1_000_000, 'houseTownhouse'],
    [300_000, 'houseSuburban'],
    [299_999, 'houseStudio'],
    [0, 'houseStudio'],
  ] as const)('an unknown owned id at $%d goes by price -> %s', (price, expected) => {
    expect(ownedSceneByPrice(price)).toBe(expected);
    const entry: RealEstate = { ...RESIDENTIAL_CATALOG[0], id: 'legacy-home-x', name: 'Old Place', price };
    expect(resolveHomeScene(owning(entry)).sceneId).toBe(expected);
  });

  it('an investment property is not a home: the tenancy still decides, until move-in', () => {
    const state = renting('shared-room');
    state.realEstate = [{ ...COMMERCIAL_CATALOG[0], owned: true, currentResidence: false }, { ...RESIDENTIAL_CATALOG[7], owned: true, currentResidence: false }];
    expect(resolveHomeScene(state)).toMatchObject({ sceneId: 'roomShared', title: 'Shared Room' });
    state.realEstate[1].currentResidence = true;
    expect(resolveHomeScene(state)).toMatchObject({ sceneId: 'housePenthouse', tenure: 'Owned home' });
  });

  it('an unknown tenancy id degrades to the street', () => {
    expect(resolveHomeScene(renting('removed-tier')).sceneId).toBe('city');
  });

  it('every scene id is a studioNightArt asset and every named part is one of its masks', () => {
    for (const [id, regions] of Object.entries(HOME_SCENE_PARTS)) {
      const art = studioNightArt[id as HomeSceneId];
      expect(art).toBeDefined();
      for (const part of Object.values(regions)) {
        expect(Object.keys(art.masks)).toContain(part);
      }
    }
  });

  it('rooms and houses show window/screen/lamp, the living room swaps the lamp for its candle, the city only a window', () => {
    // Houses carry all three since Immersive 2 Stage B (IM2 W2): owning a
    // home no longer turns off the job and bond lights.
    for (const id of ['room', 'roomShared', 'roomBedsit', 'houseStudio', 'houseCondo', 'houseTownhouse', 'houseSuburban', 'housePenthouse', 'houseMansion'] as const) {
      expect(HOME_SCENE_PARTS[id]).toEqual({ window: 'window', screen: 'screen', lamp: 'lamp' });
    }
    expect(HOME_SCENE_PARTS.home).toEqual({ window: 'window', lamp: 'candle' });
    expect(HOME_SCENE_PARTS.city).toEqual({ window: 'window' });
  });
});

describe('lights', () => {
  it('a fresh renter: window on, desk off, lamp off (parents start below close)', () => {
    const scene = resolveHomeScene(renting('shared-room'));
    expect(scene.lights).toEqual({ window: true, screen: false, lamp: false });
    expect(scene.lightsLabel).toBe('Lights: window on, desk off, lamp off');
  });

  it('homeless: the window is off (those windows are other people\'s)', () => {
    expect(resolveHomeScene(homeless()).lights.window).toBe(false);
    expect(resolveHomeScene(homeless()).accessibilityLabel).toContain('window off');
  });

  it('arrears turn the window off, for a renter and for an owner', () => {
    expect(resolveHomeScene(renting('bedsit', { overdueBalance: 120 })).lights.window).toBe(false);
    expect(resolveHomeScene(owning(RESIDENTIAL_CATALOG[3], { overdueBalance: 1 })).lights.window).toBe(false);
    expect(resolveHomeScene(owning(RESIDENTIAL_CATALOG[3], { overdueBalance: 0 })).lights.window).toBe(true);
  });

  it('a missed rent week (eviction clock running) turns the window off', () => {
    const state = renting('bedsit');
    state.rental = { tierId: 'bedsit', startedWeek: 104, missedWeeks: 2 };
    expect(resolveHomeScene(state).lights.window).toBe(false);
  });

  it('screen: on for an accepted job, on for an active course, off for a paused or finished one', () => {
    const base = renting('shared-room');
    expect(resolveHomeScene(employed(base)).lights.screen).toBe(true);
    expect(resolveHomeScene(studying(base)).lights.screen).toBe(true);
    expect(resolveHomeScene(studying(base, { paused: true })).lights.screen).toBe(false);
    expect(resolveHomeScene(studying(base, { completed: true, weeksRemaining: 0 })).lights.screen).toBe(false);
    // A job id that was never accepted is not a job.
    expect(resolveHomeScene({ ...base, currentJob: base.careers[0].id }).lights.screen).toBe(false);
  });

  it('lamp: on at close and above, off below it, and a child alone does not light it', () => {
    const base = renting('shared-room');
    expect(resolveHomeScene({ ...base, relationships: [rel(BOND.close)] }).lights.lamp).toBe(true);
    expect(resolveHomeScene({ ...base, relationships: [rel(BOND.close - 1)] }).lights.lamp).toBe(false);
    expect(resolveHomeScene({ ...base, relationships: [rel(100, 'child')] }).lights.lamp).toBe(false);
    expect(resolveHomeScene({ ...base, relationships: [rel(BOND.trusted, 'parent')] }).lights.lamp).toBe(true);
  });

  it('a full life has three lights, and the label says each in words', () => {
    const state = employed(renting('shared-room', { relationships: [rel(BOND.close, 'spouse')] }));
    const scene = resolveHomeScene(state);
    expect(scene.lights).toEqual({ window: true, screen: true, lamp: true });
    expect(scene.accessibilityLabel).toBe('Shared Room, rented home. Lights: window on, desk on, lamp on');
  });

  it('a scene that cannot show a light still describes it', () => {
    // The rented apartment draws the living room, which has no screen.
    const state = employed(renting('rented-apartment'));
    const scene = resolveHomeScene(state);
    expect(scene.parts).toEqual({ window: 'window', lamp: 'candle' });
    expect(scene.accessibilityLabel).toContain('desk on');
  });

  it('describeLights is all three regions in a fixed order', () => {
    expect(describeLights({ window: false, screen: true, lamp: false })).toBe('Lights: window off, desk on, lamp off');
  });
});

describe('identity line', () => {
  it('fresh life: name, age, Unemployed, Single', () => {
    const state = createTestGameState({ date: { age: 20.6 } });
    state.userProfile = { ...state.userProfile, firstName: 'Ana', lastName: 'Lind' };
    expect(homeIdentityLine(state)).toBe('Ana Lind · Age 20 · Unemployed · Single');
  });

  it('job title from the current rung; spouse beats an earlier partner; engaged partner', () => {
    const state = employed(createTestGameState({ date: { age: 30 } }));
    const career = state.careers[0];
    state.relationships = [rel(70, 'partner'), rel(70, 'spouse')];
    expect(homeIdentityLine(state)).toContain(`· ${career.levels[0].name} · Married`);
    state.relationships = [{ ...rel(70, 'partner'), engagementWeek: 200 }];
    expect(homeIdentityLine(state)).toContain('· Engaged');
    state.relationships = [rel(70, 'partner')];
    expect(homeIdentityLine(state)).toContain('· In Relationship');
  });

  it('a stale level index degrades to Unemployed instead of throwing', () => {
    const state = employed(createTestGameState());
    state.careers[0] = { ...state.careers[0], level: 999 };
    expect(homeIdentityLine(state)).toContain('Unemployed');
  });
});

describe('Stage 6 shared scene lookups (Market reuses Home scenes)', () => {
  it('rentalSceneId / ownedSceneId agree with resolveHomeScene', () => {
    expect(rentalSceneId('rented-apartment')).toBe('home');
    expect(rentalSceneId('no-such-tier')).toBe('room');
    expect(ownedSceneId('penthouse')).toBe('housePenthouse');
    expect(ownedSceneId('unknown-id', 50_000)).toBe(ownedSceneByPrice(50_000));
  });
});
