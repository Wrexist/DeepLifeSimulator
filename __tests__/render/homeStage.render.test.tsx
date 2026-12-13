/**
 * HomeStage (Stage 5, S1 Home target zone 1): the scene per housing tier,
 * the lights in words, the two taps, the Next Week pulse (once, never a
 * loop), the crossfade on a move, and Reduce Motion.
 *
 * react-native is the repo's string-tag mock: `Animated.*` are jest.fns whose
 * `start(cb)` completes synchronously, so the pulse's own end is driven by
 * fake timers (the pulse holds its region for `duration.reveal`).
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import HomeStage, { LIGHT_HUE, PULSE_PART } from '@/components/home/HomeStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { netWorth } from '@/lib/progress/achievements';
import { RESIDENTIAL_CATALOG } from '@/lib/realEstate/catalog';
import { BOND } from '@/lib/social/closeness';
import { duration } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  __resetWeekPulseForTests,
  emitWeekPulse,
  isHomeStageVisible,
  type WeekReaction,
} from '@/utils/weekPulse';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { WithGameStore } from './helpers/fakeGameStore';
import { createTestGameState, type TestGameStateOverrides } from '../helpers/createTestGameState';

// The avatar's own blink/breath motion is not under test here; a stub keeps
// its Animated calls out of the pulse assertions.
jest.mock('@/components/avatar/CharacterAvatar', () => {
  const Stub = () => null;
  return { __esModule: true, default: Stub };
});

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});

const reducedMock = useReducedMotion as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;
const sequenceMock = Animated.sequence as unknown as jest.Mock;
const loopMock = Animated.loop as unknown as jest.Mock;

/** Timing calls other than HeroStage's idle drift (ambientCycle), which runs while focused. */
const stageTimings = () =>
  timingMock.mock.calls.filter((c) => c[1]?.duration !== duration.ambientCycle);
/** Sequences whose steps run on `duration.reveal` (the breath), not the drift's ambient halves. */
const breathSequences = () => {
  const configOf = new Map<unknown, { duration?: number }>();
  timingMock.mock.calls.forEach((c, i) => configOf.set(timingMock.mock.results[i]?.value, c[1]));
  return sequenceMock.mock.calls.filter((c) =>
    Array.isArray(c[0]) && c[0].every((step: unknown) => configOf.get(step)?.duration === duration.reveal));
};

function storeOf(state: GameState): GameStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
}

const renting = (tierId: string, over: TestGameStateOverrides = {}) =>
  createTestGameState({ realEstate: [], rental: { tierId, startedWeek: 104 }, ...over });
const homeless = () => createTestGameState({ realEstate: [], rental: undefined });
const owning = (index: number) =>
  createTestGameState({
    rental: undefined,
    realEstate: [{ ...RESIDENTIAL_CATALOG[index], owned: true, currentResidence: true }],
  });

function ui(state: GameState, props: React.ComponentProps<typeof HomeStage> = {}) {
  return (
    <WithGameStore store={storeOf(state)}>
      <HomeStage {...props} />
    </WithGameStore>
  );
}

function render(state: GameState, props: React.ComponentProps<typeof HomeStage> = {}): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui(state, props));
  });
  if (!r) throw new Error('render failed');
  return r;
}

function byId(r: ReactTestRenderer, id: string): ReactTestInstance {
  const hits = r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
  if (hits.length === 0) throw new Error(`no host node ${id}`);
  return hits[0];
}
function maybeId(r: ReactTestRenderer, id: string): ReactTestInstance | undefined {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
}
/** The pressable (or plain view) carrying a testID, composite or host. */
function pressTarget(r: ReactTestRenderer, id: string): ReactTestInstance {
  const hit = r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
  if (!hit) throw new Error(`no pressable ${id}`);
  return hit;
}

const sceneBase = (r: ReactTestRenderer) => byId(r, 'home-stage-scene-mask-base').props.source;
const sceneLabel = (r: ReactTestRenderer): string =>
  r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Lights:'))[0]
    ?.props.accessibilityLabel;

function pulse(reaction: WeekReaction) {
  act(() => {
    emitWeekPulse(reaction);
  });
}

beforeEach(() => {
  __resetWeekPulseForTests();
  reducedMock.mockReturnValue(false);
  timingMock.mockClear();
  sequenceMock.mockClear();
  loopMock.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('scene per tier', () => {
  it.each([
    ['shared-room', 'room'],
    ['bedsit', 'room'],
    ['rented-studio', 'room'],
    ['rented-apartment', 'home'],
    ['rented-house', 'houseSuburban'],
    ['rented-penthouse', 'housePenthouse'],
  ] as const)('rental %s shows the %s bake', (tier, scene) => {
    const r = render(renting(tier));
    expect(sceneBase(r)).toBe(studioNightArt[scene].base);
    r.unmount();
  });

  it('owned residences show their exterior', () => {
    const r = render(owning(6));
    expect(sceneBase(r)).toBe(studioNightArt.houseMansion.base);
    r.unmount();
  });

  it('homeless shows the city with its window dark', () => {
    const r = render(homeless());
    expect(sceneBase(r)).toBe(studioNightArt.city.base);
    expect(byId(r, 'home-stage-scene-mask-window-lit').props.source).toBe(studioNightArt.city.masks.window);
    expect(sceneLabel(r)).toContain('window off');
    r.unmount();
  });
});

describe('lights', () => {
  it('each part carries its own hue (window warm, screen brand, lamp warm)', () => {
    const state = renting('shared-room');
    state.relationships = [{ ...state.relationships[0], relationshipScore: BOND.close }];
    const r = render(state);
    expect(byId(r, 'home-stage-scene-mask-window-lit').props.tintColor).toBe(LIGHT_HUE.window);
    expect(byId(r, 'home-stage-scene-mask-screen-lit').props.tintColor).toBe(LIGHT_HUE.screen);
    expect(byId(r, 'home-stage-scene-mask-lamp-lit').props.tintColor).toBe(LIGHT_HUE.lamp);
    r.unmount();
  });

  it('the living room lights its candle for the lamp region', () => {
    const state = renting('rented-apartment');
    state.relationships = [{ ...state.relationships[0], relationshipScore: BOND.close }];
    const r = render(state);
    expect(byId(r, 'home-stage-scene-mask-candle-lit').props.source).toBe(studioNightArt.home.masks.candle);
    expect(maybeId(r, 'home-stage-scene-mask-screen')).toBeUndefined();
    r.unmount();
  });

  it('the label states every light in words, including one the scene cannot draw', () => {
    // The rented apartment's living room has no screen to draw (owned houses
    // gained one in Immersive 2 Stage B, IM2 W2).
    const r = render(renting('rented-apartment'));
    expect(sceneLabel(r)).toContain('rented home. Lights: window on, desk off, lamp off');
    expect(maybeId(r, 'home-stage-scene-mask-screen')).toBeUndefined();
    r.unmount();
  });
});

describe('caption and taps', () => {
  it('shows the canonical net worth and the identity line', () => {
    const state = renting('shared-room', { stats: { money: 4321 } });
    state.userProfile = { ...state.userProfile, firstName: 'Ana', lastName: 'Lind' };
    const r = render(state, { onOpenNetWorth: () => {} });
    const json = JSON.stringify(r.toJSON());
    expect(json).toContain(formatMoney(netWorth(state)));
    expect(json).toContain('Ana Lind · Age');
    expect(json).toContain('Net worth');
    r.unmount();
  });

  it('shows last week\'s cash change as the delta when the week has a result', () => {
    const state = renting('shared-room');
    state.weekResult = { ...(state.weekResult ?? {}), netChange: 30 } as GameState['weekResult'];
    const r = render(state, { onOpenNetWorth: () => {} });
    expect(JSON.stringify(r.toJSON())).toContain('cash this week');
    expect(pressTarget(r, 'home-stage-networth').props.accessibilityLabel).toContain('cash this week +$30');
    r.unmount();
  });

  it('avatar tap opens details; net worth tap opens the breakdown', () => {
    const onOpenDetails = jest.fn();
    const onOpenNetWorth = jest.fn();
    const r = render(renting('shared-room'), { onOpenDetails, onOpenNetWorth });
    act(() => pressTarget(r, 'home-stage-avatar').props.onPress());
    expect(onOpenDetails).toHaveBeenCalledTimes(1);
    expect(onOpenNetWorth).not.toHaveBeenCalled();
    act(() => pressTarget(r, 'home-stage-networth').props.onPress());
    expect(onOpenNetWorth).toHaveBeenCalledTimes(1);
    r.unmount();
  });

  it('without callbacks the avatar and number are not buttons', () => {
    const r = render(renting('shared-room'));
    expect(byId(r, 'home-stage')).toBeDefined();
    expect(r.root.findAll((n) => n.props.testID === 'home-stage-avatar' && typeof n.props.onPress === 'function')).toHaveLength(0);
    r.unmount();
  });

  it('marks the Home stage visible while mounted (the week toast stays quiet)', () => {
    const r = render(renting('shared-room'));
    expect(isHomeStageVisible()).toBe(true);
    act(() => r.unmount());
    expect(isHomeStageVisible()).toBe(false);
  });
});

describe('week pulse', () => {
  const revealsTo = (to: number) =>
    stageTimings().filter((c) => c[1]?.toValue === to && c[1]?.duration === (to === 1 ? duration.reveal : duration.fast));

  it('lights the named region once, for one reveal, and never loops', () => {
    jest.useFakeTimers();
    const r = render(renting('shared-room'));
    const loopsBefore = loopMock.mock.calls.length;
    expect(byId(r, `home-stage-scene-mask-${PULSE_PART}-lit`).props.tintColor).toBe(LIGHT_HUE.window);
    timingMock.mockClear();

    pulse({ region: 'screen', tone: 'warm' });
    expect(byId(r, `home-stage-scene-mask-${PULSE_PART}-lit`).props.source).toBe(studioNightArt.room.masks.screen);
    expect(revealsTo(1)).toHaveLength(1);
    expect(revealsTo(1)[0][1].useNativeDriver).toBe(true);

    act(() => {
      jest.advanceTimersByTime(duration.reveal);
    });
    expect(revealsTo(0)).toHaveLength(1);

    timingMock.mockClear();
    act(() => {
      jest.advanceTimersByTime(duration.ambientCycle * 4);
    });
    expect(stageTimings()).toHaveLength(0);
    expect(loopMock.mock.calls.length).toBe(loopsBefore);
    r.unmount();
  });

  it('a cold week dims the window for one pulse, then the state decides again', () => {
    jest.useFakeTimers();
    const r = render(renting('shared-room'));
    timingMock.mockClear();
    pulse({ region: 'window', tone: 'cold' });
    expect(revealsTo(0)).toHaveLength(1); // window off
    act(() => {
      jest.advanceTimersByTime(duration.reveal);
    });
    expect(revealsTo(1)).toHaveLength(1); // window back (home still fine)
    r.unmount();
  });

  it('a scene without the region gets one glow breath (quiet -> ambient -> quiet), not a loop', () => {
    // The city (no home) has no lamp to draw; houses gained one in IM2 W2.
    const r = render(homeless());
    const loopsBefore = loopMock.mock.calls.length;
    timingMock.mockClear();
    pulse({ region: 'lamp', tone: 'warm' });
    expect(breathSequences()).toHaveLength(1);
    const steps = stageTimings().map((c) => c[1]);
    expect(steps).toEqual([
      expect.objectContaining({ toValue: 1, duration: duration.reveal, useNativeDriver: true }),
      expect.objectContaining({ toValue: 0, duration: duration.reveal, useNativeDriver: true }),
    ]);
    expect(loopMock.mock.calls.length).toBe(loopsBefore);
    r.unmount();
  });

  it('a quiet week (no region) does nothing', () => {
    const r = render(renting('shared-room'));
    timingMock.mockClear();
    pulse({ region: null, tone: 'warm' });
    expect(stageTimings()).toHaveLength(0);
    expect(breathSequences()).toHaveLength(0);
    r.unmount();
  });

  it('a pulse fired before mount is not replayed', () => {
    emitWeekPulse({ region: 'screen', tone: 'warm' });
    timingMock.mockClear();
    const r = render(renting('shared-room'));
    expect(stageTimings()).toHaveLength(0);
    r.unmount();
  });
});

describe('scene change and Reduce Motion', () => {
  it('moving house crossfades the old bake out over one reveal', () => {
    const r = render(renting('shared-room'));
    timingMock.mockClear();
    act(() => r.update(ui(owning(7))));
    expect(sceneBase(r)).toBe(studioNightArt.housePenthouse.base);
    const fade = timingMock.mock.calls.find((c) => c[1]?.toValue === 0 && c[1]?.duration === duration.reveal);
    expect(fade).toBeDefined();
    expect(fade?.[1].useNativeDriver).toBe(true);
    r.unmount();
  });

  it('Reduce Motion: static (no drift loop, no pulse, no crossfade)', () => {
    reducedMock.mockReturnValue(true);
    jest.useFakeTimers();
    const r = render(renting('shared-room'));
    expect(loopMock).not.toHaveBeenCalled();
    timingMock.mockClear();
    pulse({ region: 'screen', tone: 'warm' });
    pulse({ region: 'lamp', tone: 'warm' });
    expect(timingMock).not.toHaveBeenCalled();
    expect(sequenceMock).not.toHaveBeenCalled();
    act(() => r.update(ui(owning(7))));
    expect(maybeId(r, 'home-stage-leaving')).toBeUndefined();
    expect(timingMock).not.toHaveBeenCalled();
    r.unmount();
  });
});

describe('equipped Legacy Pass cosmetics (review S3)', () => {
  it('the frame rings the avatar in its colour and the theme tints a glow behind it', () => {
    const r = render(renting('bedsit', { equippedCosmetics: { frame: 'legacy_frame_test', theme: 'legacy_theme_test' } } as TestGameStateOverrides));
    const frame = byId(r, 'home-stage-avatar-frame');
    const flat = Object.assign({}, ...([frame.props.style] as unknown[]).flat(3).filter(Boolean) as object[]);
    expect(flat).toEqual(expect.objectContaining({ borderWidth: 2, borderColor: '#F59E0B' }));
    const theme = r.root.findAll((n) => n.props.testID === 'home-stage-avatar-theme' && n.props.hue !== undefined);
    expect(theme[0]?.props.hue).toBe('#6366F1');
  });

  it('nothing equipped draws no frame and no theme glow', () => {
    const r = render(renting('bedsit'));
    expect(maybeId(r, 'home-stage-avatar-frame')).toBeUndefined();
    expect(maybeId(r, 'home-stage-avatar-theme')).toBeUndefined();
  });
});
