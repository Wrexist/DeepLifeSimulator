/**
 * The Next Week reaction on the HUD (immersive Stage 5, SYSTEM 3.8, S1 §4
 * "Next Week target"):
 *   - press: a 2 pt progress sweep along the button's border, never a spinner loop;
 *   - commit: ONE week pulse with `weekReaction(before, committed)`, and only
 *     for a really committed week (not a rejected or no-op tick);
 *   - land: `cue('weekAdvance')` once, `duration.reveal` after the commit
 *     (immediately under Reduce Motion), haptic only (the week sound is
 *     GameAudioBridge's);
 *   - input is never blocked by the reaction: a second tap starts the next week.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Animated, TouchableOpacity } from 'react-native';
import TopStatsBar from '@/components/TopStatsBar';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { duration, easing } from '@/lib/config/theme';
import { cue } from '@/utils/cue';
import { __resetWeekPulseForTests, subscribeWeekPulse, type WeekPulse } from '@/utils/weekPulse';

let mockReducedMotion = false;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReducedMotion }));
const mockNextWeek = jest.fn();
jest.mock('@/contexts/GameContext', () => {
  const actual = jest.requireActual('@/contexts/GameContext');
  return { ...actual, useGameActions: () => ({ ...actual.useGameActions(), nextWeek: mockNextWeek }) };
});
jest.mock('@/lib/ads/interstitial', () => ({ maybeShowInterstitialForWeek: jest.fn().mockResolvedValue(false) }));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

let setState: ReturnType<typeof useSetGameState>;
function Probe() {
  setState = useSetGameState();
  return <TopStatsBar />;
}

let pulses: WeekPulse[] = [];
beforeEach(() => {
  mockReducedMotion = false;
  jest.useFakeTimers();
  mockNextWeek.mockReset();
  jest.mocked(cue).mockClear();
  __resetWeekPulseForTests();
  pulses = [];
  subscribeWeekPulse((p) => pulses.push(p));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function setup() {
  let frame: FrameRequestCallback | undefined;
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => { frame = callback; return 7; });
  jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(() => {});
  const view = renderWithProviders(<Probe />);
  act(() => setState((prev) => ({ ...prev, weeksLived: 155, lifeStartWeek: 0, pendingEvents: [], overdueBalance: 0 })));
  const button = () => view.renderer.root.findAllByType(TouchableOpacity)
    .find((node) => /^(Advance to next week|Advancing to next week)$/.test(node.props.accessibilityLabel))!;
  const sweep = () => view.renderer.root.findAllByProps({ testID: 'next-week-sweep' });
  return { ...view, button, sweep, runFrame: () => act(() => { frame!(0); }) };
}

/** A pending tick whose commit the test controls. */
function pendingTick() {
  let finish!: () => void;
  mockNextWeek.mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
  return () => finish();
}

const weekAdvanceCalls = () => jest.mocked(cue).mock.calls.filter(([event]) => event === 'weekAdvance');

describe('press: a progress sweep, not a spinner', () => {
  it('starts no loop and runs ONE native sweep only while the tick runs', async () => {
    const finish = pendingTick();
    const view = setup();
    const loop = jest.spyOn(Animated, 'loop');
    loop.mockClear();
    jest.mocked(Animated.timing).mockClear();
    expect(view.sweep()).toHaveLength(0);

    act(() => view.button().props.onPress());
    expect(view.button().props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(view.sweep()).toHaveLength(1);
    const sweepCall = jest.mocked(Animated.timing).mock.calls.find(([, c]) => c.duration === duration.celebrate && c.toValue === 1);
    expect(sweepCall).toBeDefined();
    expect(sweepCall![1].useNativeDriver).toBe(true);
    expect(sweepCall![1].easing).toBe(easing.standard);

    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
    await act(async () => { finish(); });
    expect(view.sweep()).toHaveLength(0);
    expect(view.button().props.accessibilityState).toEqual({ disabled: false, busy: false });
    expect(loop).not.toHaveBeenCalled();
    view.unmount();
  });

  it('under Reduce Motion the outline appears whole at once (no timing) and stays busy', () => {
    mockReducedMotion = true;
    pendingTick();
    const view = setup();
    jest.mocked(Animated.timing).mockClear();
    act(() => view.button().props.onPress());
    expect(view.sweep()).toHaveLength(1);
    expect(view.button().props.accessibilityState.busy).toBe(true);
    expect(jest.mocked(Animated.timing).mock.calls.some(([, c]) => c.duration === duration.celebrate)).toBe(false);
    view.unmount();
  });
});

describe('commit: one week pulse, computed from committed state', () => {
  it('emits exactly one pulse with the reaction weekReaction picks (arrears opened -> cold window)', async () => {
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156, overdueBalance: 80 })));
    await act(async () => { finish(); });
    expect(pulses).toHaveLength(1);
    expect(pulses[0].reaction).toEqual({ region: 'window', tone: 'cold' });
    view.unmount();
  });

  it('a quiet committed week still pulses, with no region', async () => {
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
    await act(async () => { finish(); });
    expect(pulses.map((p) => p.reaction)).toEqual([{ region: null, tone: 'warm' }]);
    view.unmount();
  });

  it('a no-op tick (week did not advance) emits nothing and fires no land cue', async () => {
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    await act(async () => { finish(); });
    act(() => jest.advanceTimersByTime(duration.reveal * 3));
    expect(pulses).toHaveLength(0);
    expect(weekAdvanceCalls()).toHaveLength(0);
    view.unmount();
  });

  it('a rejected tick emits nothing and fires no land cue', async () => {
    mockNextWeek.mockRejectedValueOnce(new Error('Tick unavailable'));
    const view = setup();
    act(() => view.button().props.onPress());
    await act(async () => { view.runFrame(); });
    act(() => jest.advanceTimersByTime(duration.reveal * 3));
    expect(pulses).toHaveLength(0);
    expect(weekAdvanceCalls()).toHaveLength(0);
    view.unmount();
  });
});

describe('land: cue(weekAdvance) once, when the numbers land', () => {
  it('fires once, duration.reveal after the commit, haptic only (no second week sound)', async () => {
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
    await act(async () => { finish(); });
    expect(weekAdvanceCalls()).toHaveLength(0);
    act(() => jest.advanceTimersByTime(duration.reveal - 1));
    expect(weekAdvanceCalls()).toHaveLength(0);
    act(() => jest.advanceTimersByTime(1));
    expect(weekAdvanceCalls()).toHaveLength(1);
    expect(weekAdvanceCalls()[0][1]).toEqual(expect.objectContaining({ soundEnabled: false }));
    act(() => jest.advanceTimersByTime(duration.reveal * 3));
    expect(weekAdvanceCalls()).toHaveLength(1);
    // The press itself fires no weekAdvance and no press cue.
    expect(jest.mocked(cue).mock.calls.every(([event]) => event === 'weekAdvance')).toBe(true);
    view.unmount();
  });

  it('under Reduce Motion the land is immediate', async () => {
    mockReducedMotion = true;
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
    await act(async () => { finish(); });
    expect(weekAdvanceCalls()).toHaveLength(1);
    view.unmount();
  });

  it('a land pending at unmount never fires', async () => {
    const finish = pendingTick();
    const view = setup();
    act(() => view.button().props.onPress());
    view.runFrame();
    act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
    await act(async () => { finish(); });
    view.unmount();
    act(() => jest.advanceTimersByTime(duration.reveal * 2));
    expect(weekAdvanceCalls()).toHaveLength(0);
  });
});

it('a second tap during the reaction just starts the next week', async () => {
  const finishFirst = pendingTick();
  const view = setup();
  act(() => view.button().props.onPress());
  view.runFrame();
  act(() => setState((prev) => ({ ...prev, weeksLived: 156 })));
  await act(async () => { finishFirst(); });
  // Still inside the reaction (the land has not fired yet).
  expect(weekAdvanceCalls()).toHaveLength(0);
  const finishSecond = pendingTick();
  act(() => view.button().props.onPress());
  view.runFrame();
  expect(mockNextWeek).toHaveBeenCalledTimes(2);
  act(() => setState((prev) => ({ ...prev, weeksLived: 157 })));
  await act(async () => { finishSecond(); });
  act(() => jest.advanceTimersByTime(duration.reveal));
  // The first week's land was cancelled by the new tap; the second landed once.
  expect(weekAdvanceCalls()).toHaveLength(1);
  expect(pulses).toHaveLength(2);
  view.unmount();
});
