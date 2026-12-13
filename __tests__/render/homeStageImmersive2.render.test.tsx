/**
 * HomeStage, Immersive 2 Stage B: the household on the plinth (IM2 W3,
 * IM3-08), the lit parts as buttons (IM1-01), the cold pulse on the region
 * it names (IM3-02) and the net worth count with its skip (IM3-07).
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import HomeStage, { HOUSEHOLD_SCALE, LIGHT_HUE, VEHICLE_SIZE } from '@/components/home/HomeStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { duration, nextWeek as nextWeekMotion } from '@/lib/config/motion';
import { createVehicleFromTemplate, getVehicleTemplate } from '@/lib/vehicles/vehicles';
import { SEASON_WORDS, seasonStripId } from '@/lib/home/homeScene';
import { __resetWeekPulseForTests, emitWeekPulse } from '@/utils/weekPulse';
import type { GameStore } from '@/contexts/game/useGameSelector';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { WithGameStore } from './helpers/fakeGameStore';
import { createTestGameState, type TestGameStateOverrides } from '../helpers/createTestGameState';

jest.mock('@/components/avatar/CharacterAvatar', () => {
  const Stub = () => null;
  return { __esModule: true, default: Stub };
});
jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

const reducedMock = useReducedMotion as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;

/** A store whose state the test can replace (subscribers are told). */
function liveStore(initial: GameState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const store: GameStore = {
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
  return {
    store,
    set(next: GameState) {
      state = next;
      act(() => listeners.forEach((l) => l()));
    },
  };
}

function render(state: GameState, props: React.ComponentProps<typeof HomeStage> = {}) {
  const live = liveStore(state);
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(
      <WithGameStore store={live.store}>
        <HomeStage {...props} />
      </WithGameStore>,
    );
  });
  return { r: r!, live };
}

const hosts = (r: ReactTestRenderer, id: string): ReactTestInstance[] =>
  r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const pressable = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];

function rel(id: string, type: Relationship['type'], name = id): Relationship {
  return { id, name, type, relationshipScore: 70, personality: 'kind', gender: 'female', age: 30 };
}
function child(id: string, age: number): ChildInfo {
  return { id, name: id, type: 'child', relationshipScore: 80, personality: 'kind', gender: 'male', age };
}
const sedan = () => createVehicleFromTemplate(getVehicleTemplate('economy_sedan')!, 0);

const room = (over: TestGameStateOverrides = {}) =>
  createTestGameState({ realEstate: [], rental: { tierId: 'rented-studio', startedWeek: 104 }, relationships: [], vehicles: [], ...over });

beforeEach(() => {
  __resetWeekPulseForTests();
  reducedMock.mockReturnValue(false);
  timingMock.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the household on the plinth', () => {
  it('an empty household is today\'s look: the single plinth, nobody else, no car', () => {
    const { r } = render(room());
    expect(hosts(r, 'home-stage-plinth-wide')).toHaveLength(0);
    expect(hosts(r, 'home-stage-household')).toHaveLength(0);
    expect(hosts(r, 'home-stage-vehicle')).toHaveLength(0);
    expect(r.root.findAll((n) => n.props.source === studioNightArt.plinth.base).length).toBeGreaterThan(0);
  });

  it('a spouse, three children and a car: the wide plinth, partner and two children behind, +1, the car in words', () => {
    const car = sedan();
    const state = room({
      relationships: [rel('s', 'spouse', 'Sam')],
      family: { ...createTestGameState().family, children: [child('a', 8), child('b', 4), child('c', 1)] },
      vehicles: [car],
      activeVehicleId: car.id,
    });
    const { r } = render(state);
    expect(hosts(r, 'home-stage-plinth-wide')[0].props.source).toBe(studioNightArt.plinthWide.base);
    expect(hosts(r, 'home-stage-household-partner')).toHaveLength(1);
    expect(hosts(r, 'home-stage-household-child-a')).toHaveLength(1);
    expect(hosts(r, 'home-stage-household-child-b')).toHaveLength(1);
    expect(hosts(r, 'home-stage-household-child-c')).toHaveLength(0);
    const more = hosts(r, 'home-stage-household-more')[0];
    expect(more.props.children).toBe('+1');
    expect(hosts(r, 'home-stage-vehicle-base')[0].props.source).toBe(studioNightArt.carSedan.base);
    const label = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Lights:'))[0]
      .props.accessibilityLabel as string;
    expect(label).toContain('With you: Sam, your spouse; a, 8; b, 4; and 1 more child.');
    expect(label).toContain(`Your car: ${car.name}.`);
  });

  it('household figures are smaller than the player and stand behind (drawn before the player)', () => {
    const { r } = render(room({ relationships: [rel('p', 'partner')] }));
    const partner = hosts(r, 'home-stage-household-partner')[0];
    const size = [partner.props.style].flat(3).reduce((a, s) => ({ ...a, ...(s || {}) }), {} as { width: number });
    const player = r.root.findAll((n) => n.props.seed !== undefined && n.props.alive === true)[0];
    expect(size.width).toBeLessThan(player.props.size);
  });

  it('a car alone keeps the single plinth; the car is said in words', () => {
    const car = sedan();
    const { r } = render(room({ vehicles: [car], activeVehicleId: car.id }));
    expect(hosts(r, 'home-stage-plinth-wide')).toHaveLength(0);
    const label = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Lights:'))[0]
      .props.accessibilityLabel as string;
    expect(label).toContain(`Your car: ${car.name}.`);
    expect(hosts(r, 'home-stage-vehicle-base')[0].props.source).toBe(studioNightArt.carSedan.base);
  });

  it('the car is drawn beside the plinth, lit because it is yours, and static', () => {
    const car = sedan();
    const props = { onOpenDetails: () => {}, onOpenNetWorth: () => {} };
    // Static: the car adds no animation (the stage's own idle drift is the same with or without it).
    render(room(), props);
    const withoutCar = timingMock.mock.calls.length;
    timingMock.mockClear();
    const { r } = render(room({ vehicles: [car], activeVehicleId: car.id }), props);
    expect(timingMock.mock.calls.length).toBe(withoutCar);
    const lit = hosts(r, 'home-stage-vehicle-lamp-lit')[0];
    expect(lit.props.source).toBe(studioNightArt.carSedan.masks.lamp);
    expect(lit.props.tintColor).toBe(LIGHT_HUE.lamp);
    // Decorative (its words are in the scene label), and not part of the details button or the net worth caption.
    expect(hosts(r, 'home-stage-vehicle')[0].props.importantForAccessibility).toBe('no-hide-descendants');
    const inside = (id: string) => pressable(r, id).findAll((n) => n.props.testID === 'home-stage-vehicle');
    expect(inside('home-stage-avatar')).toHaveLength(0);
    expect(inside('home-stage-networth')).toHaveLength(0);
  });

  it('the car is smaller than the people', () => {
    const car = sedan();
    const { r } = render(room({ relationships: [rel('p', 'partner')], vehicles: [car], activeVehicleId: car.id }));
    const player = r.root.findAll((n) => n.props.seed !== undefined && n.props.alive === true)[0];
    // The drawn sedan is 42% of its box high (the bake's alpha bounds).
    expect(VEHICLE_SIZE * 0.42).toBeLessThan(player.props.size * HOUSEHOLD_SCALE);
    expect(VEHICLE_SIZE * 0.78).toBeLessThan(player.props.size * 1.25);
  });

  it('a motorcycle draws the generic motorbike, not the sedan', () => {
    const bike = { ...sedan(), id: 'bike_x', name: 'Street bike', type: 'motorcycle' as const };
    const { r } = render(room({ vehicles: [bike], activeVehicleId: 'bike_x' }));
    expect(hosts(r, 'home-stage-vehicle-base')[0].props.source).toBe(studioNightArt.motorbike.base);
    expect(hosts(r, 'home-stage-vehicle-lamp-lit')[0].props.source).toBe(studioNightArt.motorbike.masks.lamp);
  });

  it('Reduce Motion changes nothing: the same static, lit car', () => {
    reducedMock.mockReturnValue(true);
    const car = sedan();
    const { r } = render(room({ vehicles: [car], activeVehicleId: car.id }));
    expect(hosts(r, 'home-stage-vehicle-lamp-lit')).toHaveLength(1);
    expect(timingMock).not.toHaveBeenCalled();
  });

  it('a plane is not drawn on the drive', () => {
    const plane = { ...sedan(), id: 'jet', type: 'plane' as const };
    const { r } = render(room({ vehicles: [plane], activeVehicleId: 'jet' }));
    expect(hosts(r, 'home-stage-vehicle')).toHaveLength(0);
  });
});

describe('the season strip', () => {
  it.each([0, 13, 26, 39])('weeksLived %i: the calendar season\'s strip, static, said in words', (weeksLived) => {
    const { r } = render(room({ weeksLived }));
    const id = seasonStripId(weeksLived);
    const strip = hosts(r, 'home-stage-season')[0];
    expect(strip.props.source).toBe(studioNightArt[id].base);
    expect(strip.props.accessible).toBe(false);
    const label = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Lights:'))[0]
      .props.accessibilityLabel as string;
    expect(label).toContain(`Season: ${SEASON_WORDS[id]}.`);
  });

  it('draws no animation of its own', () => {
    timingMock.mockClear();
    render(room({ weeksLived: 0 }));
    const stripTimings = timingMock.mock.calls.filter((c) => c[1]?.duration !== duration.ambientCycle);
    expect(stripTimings).toHaveLength(0);
  });
});

describe('the lit parts are buttons', () => {
  function layout(r: ReactTestRenderer) {
    const box = hosts(r, 'home-stage-hotspots')[0];
    act(() => box.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 220 } } }));
  }

  it('without a handler the scene keeps its label and has no hotspots', () => {
    const { r } = render(room());
    expect(hosts(r, 'home-stage-hotspots')).toHaveLength(0);
  });

  it('window, screen and lamp open housing, work and family', () => {
    const onOpenHotspot = jest.fn();
    const { r } = render(room(), { onOpenHotspot });
    layout(r);
    act(() => pressable(r, 'home-stage-hotspots-window').props.onPress());
    act(() => pressable(r, 'home-stage-hotspots-screen').props.onPress());
    act(() => pressable(r, 'home-stage-hotspots-lamp').props.onPress());
    expect(onOpenHotspot.mock.calls.map((c) => c[0].label)).toEqual(['Open housing', 'Open work', 'Open family']);
  });

  it('the scene element moves onto the hotspot layer with one action per part', () => {
    const { r } = render(room(), { onOpenHotspot: jest.fn() });
    const scene = hosts(r, 'home-stage-hotspots-scene')[0];
    expect(scene.props.accessibilityLabel).toContain('Lights:');
    expect(scene.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(['Open housing', 'Open work', 'Open family']);
    const labelled = r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Lights:'));
    expect(labelled).toHaveLength(1);
  });

  it('the avatar stays on top of the hotspots (drawn after them)', () => {
    const { r } = render(room(), { onOpenHotspot: jest.fn(), onOpenDetails: jest.fn() });
    const all = r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string').map((n) => n.props.testID as string);
    expect(all.indexOf('home-stage-hotspots')).toBeLessThan(all.indexOf('home-stage-avatar'));
  });
});

describe('the cold pulse dims the region it names', () => {
  it('a lost job dims the screen for one pulse, not the window', () => {
    jest.useFakeTimers();
    const career = { ...createTestGameState().careers[0], accepted: true };
    const { r } = render(room({ careers: [career], currentJob: career.id }));
    timingMock.mockClear();
    act(() => {
      emitWeekPulse({ region: 'screen', tone: 'cold' });
    });
    const offs = timingMock.mock.calls.filter((c) => c[1]?.toValue === 0 && c[1]?.duration === duration.fast);
    expect(offs).toHaveLength(1);
    const screenLayer = hosts(r, 'home-stage-scene-mask-screen')[0];
    expect(screenLayer).toBeDefined();
    r.unmount();
  });
});

describe('net worth counts when a week moves it', () => {
  const numberHero = (r: ReactTestRenderer) =>
    r.root.findAll((n) => n.props.label === 'Net worth' && typeof n.props.value === 'number')[0];

  it('a week that moved it 1% or more counts from the old figure; a tap lands it and still opens the breakdown', () => {
    const base = room({ weeksLived: 200, stats: { ...createTestGameState().stats, money: 10_000 } });
    const onOpenNetWorth = jest.fn();
    const { r, live } = render(base, { onOpenNetWorth });
    const before = numberHero(r).props.value as number;
    live.set({ ...base, weeksLived: 201, stats: { ...base.stats, money: base.stats.money + 5_000 } });
    const hero = numberHero(r);
    expect(hero.props.countUp).toBe(true);
    expect(hero.props.from).toBe(before);
    expect(hero.props.countDuration).toBe(nextWeekMotion.cash.duration);
    act(() => pressable(r, 'home-stage-networth').props.onPress());
    expect(numberHero(r).props.countUp).toBe(false);
    expect(onOpenNetWorth).toHaveBeenCalledTimes(1);
  });

  it('the count ends by itself', () => {
    jest.useFakeTimers();
    const base = room({ weeksLived: 200, stats: { ...createTestGameState().stats, money: 10_000 } });
    const { r, live } = render(base);
    live.set({ ...base, weeksLived: 201, stats: { ...base.stats, money: 20_000 } });
    expect(numberHero(r).props.countUp).toBe(true);
    act(() => {
      jest.advanceTimersByTime(nextWeekMotion.cash.duration);
    });
    expect(numberHero(r).props.countUp).toBe(false);
  });

  it('a change outside a week landing (a purchase) snaps', () => {
    const base = room({ weeksLived: 200, stats: { ...createTestGameState().stats, money: 10_000 } });
    const { r, live } = render(base);
    live.set({ ...base, stats: { ...base.stats, money: 20_000 } });
    expect(numberHero(r).props.countUp).toBe(false);
  });

  it('Reduce Motion: no count', () => {
    reducedMock.mockReturnValue(true);
    const base = room({ weeksLived: 200, stats: { ...createTestGameState().stats, money: 10_000 } });
    const { r, live } = render(base);
    live.set({ ...base, weeksLived: 201, stats: { ...base.stats, money: 20_000 } });
    expect(numberHero(r).props.countUp).toBe(false);
  });
});
