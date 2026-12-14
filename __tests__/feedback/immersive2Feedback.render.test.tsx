/**
 * Immersive 2 Stage A, feedback (IM1-02, IM1-04, IM1-08):
 *   - Next Week is silent on press; the week is one beat at the land, and a
 *     vital crossing into critical makes that beat the `warning` and flashes
 *     the ring once;
 *   - a refusal toast shakes the pressed control and flashes the lacking ring;
 *   - a disabled choice row answers a tap with a refusal, not nothing;
 *   - a choice's outcome cue comes from the committed result.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated, Pressable, Text } from 'react-native';
import TopStatsBar, { announceWeekLanded, criticalCrossing } from '@/components/TopStatsBar';
import HudVitalRing from '@/components/hud/HudVitalRing';
import Glow from '@/components/stage/Glow';
import MotionPressable from '@/components/ui/MotionPressable';
import Button from '@/components/ui/Button';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { useToast } from '@/contexts/ToastContext';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { cue } from '@/utils/cue';
import { haptic } from '@/utils/haptics';
import { __resetRefuseForTests } from '@/utils/refuse';
import { __resetRingPreviewForTests, getRingFlash } from '@/utils/ringPreview';
import { useChoiceOutcomeCue } from '@/hooks/useChoiceOutcomeCue';
import { duration } from '@/lib/config/theme';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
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
jest.mock('@/utils/haptics', () => ({
  setHapticsEnabled: jest.fn(),
  haptic: { light: jest.fn(), medium: jest.fn(), heavy: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn(), selection: jest.fn() },
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(cue).mockClear();
  Object.values(haptic).forEach((fn) => (fn as jest.Mock).mockClear());
  mockNextWeek.mockReset();
  __resetRefuseForTests();
  __resetRingPreviewForTests();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const state = (stats: Partial<GameState['stats']>, weeksLived = 10): GameState => {
  const s = createTestGameState({ weeksLived });
  return { ...s, stats: { ...s.stats, ...stats } };
};

describe('Next Week: silent press, one beat at the land (IM1-04)', () => {
  let setState: ReturnType<typeof useSetGameState>;
  function Probe() {
    setState = useSetGameState();
    return <TopStatsBar />;
  }

  it('the press fires no haptic, no sound and no cue', () => {
    let frame: FrameRequestCallback | undefined;
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((cb) => { frame = cb; return 1; });
    jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(() => {});
    mockNextWeek.mockReturnValue(new Promise<void>(() => {}));
    const view = renderWithProviders(<Probe />);
    act(() => setState((prev) => ({ ...prev, weeksLived: 155, lifeStartWeek: 0, pendingEvents: [] })));
    jest.mocked(cue).mockClear();
    const button = view.renderer.root.findAllByType(Pressable).find((n) => n.props.accessibilityLabel === 'Advance to next week')!;
    act(() => {
      button.props.onPressIn?.();
      button.props.onPress();
    });
    act(() => { frame?.(0); });
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
    for (const fn of Object.values(haptic)) expect(fn).not.toHaveBeenCalled();
    view.unmount();
  });

  it('criticalCrossing names only a vital pushed INTO the band this week, the lowest first', () => {
    expect(criticalCrossing(state({ energy: 30 }), state({ energy: 18 }))).toBe('energy');
    expect(criticalCrossing(state({ energy: 15 }), state({ energy: 10 }))).toBeNull();
    expect(criticalCrossing(state({ health: 25, happiness: 25 }), state({ health: 19, happiness: 5 }))).toBe('happiness');
    expect(criticalCrossing(state({ health: 50 }), state({ health: 40 }))).toBeNull();
  });

  it('a land with a crossing fires `warning` (sound off: the week sound is the bridge) and flashes that ring', () => {
    const ref = { current: null as ReturnType<typeof setTimeout> | null };
    announceWeekLanded(state({ health: 30 }, 10), state({ health: 15 }, 11), false, ref);
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(duration.reveal); });
    expect(jest.mocked(cue).mock.calls.map(([e]) => e)).toEqual(['warning']);
    expect(jest.mocked(cue).mock.calls[0][1]).toEqual(expect.objectContaining({ soundEnabled: false }));
    expect(getRingFlash()?.vital).toBe('health');
  });

  it('a plain land is the weekAdvance haptic alone', () => {
    const ref = { current: null as ReturnType<typeof setTimeout> | null };
    announceWeekLanded(state({}, 10), state({}, 11), true, ref);
    expect(jest.mocked(cue).mock.calls.map(([e]) => e)).toEqual(['weekAdvance']);
    expect(getRingFlash()).toBeNull();
  });
});

describe('the ring flash', () => {
  it('a flash sequence renders a glow.critical halo; none renders nothing', () => {
    const props = { progress: new Animated.Value(10), size: 32, strokeWidth: 3, color: '#fff', trackColor: '#000' };
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<HudVitalRing {...props} testID="ring" flashSeq={null} />); });
    expect(r.root.findAll((n) => n.props.testID === 'ring-flash')).toHaveLength(0);
    act(() => r.update(<HudVitalRing {...props} testID="ring" flashSeq={1} />));
    expect(r.root.findAll((n) => n.props.testID === 'ring-flash').length).toBeGreaterThan(0);
    expect(r.root.findAllByType(Glow).map((g) => g.props.intensity)).toEqual(['critical']);
  });
});

describe('refusals answer in the world (IM1-02)', () => {
  it('a refusal toast shakes the control just pressed and flashes the lacking ring', () => {
    let toast!: ReturnType<typeof useToast>;
    function Probe() {
      toast = useToast();
      return <Button label="Work out" onPress={() => toast.showToast('Not enough energy for this activity', 'error')} />;
    }
    const view = renderWithProviders(<Probe />);
    const pressable = view.renderer.root.findAllByType(Pressable).find((n) => n.props.accessibilityLabel === 'Work out')!;
    jest.mocked(Animated.timing).mockClear();
    act(() => {
      pressable.props.onPressIn();
      pressable.props.onPress();
    });
    expect(jest.mocked(cue).mock.calls.some(([e]) => e === 'refuse')).toBe(true);
    expect(getRingFlash()?.vital).toBe('energy');
    const shake = jest.mocked(Animated.timing).mock.calls.filter(([, c]) => c.toValue === 6 || c.toValue === -6);
    expect(shake.length).toBe(4);
    view.unmount();
  });

  it('a toast that is not a refusal shakes nothing', () => {
    let toast!: ReturnType<typeof useToast>;
    function Probe() {
      toast = useToast();
      return null;
    }
    const view = renderWithProviders(<Probe />);
    act(() => toast.showToast('You got the job', 'success'));
    act(() => toast.showToast('Saved', 'info'));
    expect(jest.mocked(cue).mock.calls.some(([e]) => e === 'refuse')).toBe(false);
    view.unmount();
  });

  it('a disabled choice row with onDisabledPress refuses instead of resolving', () => {
    const onPress = jest.fn();
    const onDisabledPress = jest.fn();
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <MotionPressable disabled onPress={onPress} onDisabledPress={onDisabledPress} accessibilityLabel="Pay">
          <Text>Pay</Text>
        </MotionPressable>,
      );
    });
    const p = r.root.findByType(Pressable);
    expect(p.props.disabled).toBe(false);
    expect(p.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    act(() => p.props.onPress());
    expect(onDisabledPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('without onDisabledPress a disabled row stays inert', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<MotionPressable disabled onPress={jest.fn()}><Text>x</Text></MotionPressable>);
    });
    expect(r.root.findByType(Pressable).props.disabled).toBe(true);
  });
});

describe('a choice outcome cue comes from the committed result (IM1-08)', () => {
  function Probe({ s, armKey }: { s: GameState; armKey: { arm?: (k: string, resolved: (s: GameState) => boolean) => void } }) {
    armKey.arm = useChoiceOutcomeCue(s, () => 10000);
    return null;
  }

  it('fires once on the next committed state, and nothing for a refused (unchanged) one', () => {
    const before = state({ money: 1000 });
    const holder: { arm?: (k: string, resolved: (s: GameState) => boolean) => void } = {};
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Probe s={before} armKey={holder} />); });
    act(() => holder.arm!('e1:c1', () => true));
    act(() => r.update(<Probe s={before} armKey={holder} />));
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
    const after = { ...before, stats: { ...before.stats, money: 1500 } };
    act(() => r.update(<Probe s={after} armKey={holder} />));
    expect(jest.mocked(cue).mock.calls).toEqual([
      ['moneyIn', expect.objectContaining({ amount: 500, netWorth: 10000, key: 'choice:e1:c1' })],
    ]);
    const later = { ...after, stats: { ...after.stats, money: 2500 } };
    act(() => r.update(<Probe s={later} armKey={holder} />));
    expect(jest.mocked(cue)).toHaveBeenCalledTimes(1);
  });
});
