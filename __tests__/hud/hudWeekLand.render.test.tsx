/**
 * The HUD half of the Next Week land (immersive Stage 5, SYSTEM 3.8 steps 2-4)
 * and press-to-preview (S1 N5):
 *   - vitals rings ease over duration.reveal on easing.emphasized, jump under
 *     Reduce Motion;
 *   - `useRingPreview` lights the named rings with a glow.active halo, no loop;
 *   - HUD cash counts (NumberHero, duration.celebrate) when a WEEK moved it by
 *     >= 1% of cash; otherwise the pop; Reduce Motion jumps;
 *   - WeekChangeToast rides glass.toast, enters on duration.fast /
 *     easing.standard, stays quiet while the Home stage is visible, and its
 *     payday cue fires either way.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import TopStatsBar, { cashChangeCounts } from '@/components/TopStatsBar';
import WeekChangeToast from '@/components/feedback/WeekChangeToast';
import Glow from '@/components/stage/Glow';
import NumberHero from '@/components/ui/NumberHero';
import AnimatedMoney from '@/components/ui/AnimatedMoney';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { duration, easing, glass } from '@/lib/config/theme';
import { cue } from '@/utils/cue';
import { __resetRingPreviewForTests, setRingPreview } from '@/utils/ringPreview';
import { __resetWeekPulseForTests, setHomeStageVisible } from '@/utils/weekPulse';

let mockReducedMotion = false;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

let setState: ReturnType<typeof useSetGameState>;
function HudProbe() {
  setState = useSetGameState();
  return <TopStatsBar />;
}
function ToastProbe() {
  setState = useSetGameState();
  return <WeekChangeToast />;
}

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(cue).mockClear();
  __resetRingPreviewForTests();
  __resetWeekPulseForTests();
});
afterEach(() => {
  jest.useRealTimers();
});

type MockValue = { setValue: jest.Mock; stopAnimation: jest.Mock };
const ringValue = (view: ReturnType<typeof renderWithProviders>, key: string): MockValue =>
  view.renderer.root.findByProps({ testID: `hud-ring-${key}` }).props.progress as MockValue;

describe('vitals rings', () => {
  it('ease old -> new over duration.reveal on easing.emphasized (JS-driven, the sanctioned case)', () => {
    const view = renderWithProviders(<HudProbe />);
    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, happiness: 70 } })));
    const progress = ringValue(view, 'happiness');
    jest.mocked(Animated.timing).mockClear();
    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, happiness: 52 } })));
    const call = jest.mocked(Animated.timing).mock.calls.find(([v, c]) => v === (progress as unknown) && c.toValue === 52);
    expect(call).toBeDefined();
    expect(call![1]).toEqual(expect.objectContaining({ duration: duration.reveal, easing: easing.emphasized, useNativeDriver: false }));
    view.unmount();
  });

  it('jump under Reduce Motion', () => {
    mockReducedMotion = true;
    const view = renderWithProviders(<HudProbe />);
    const progress = ringValue(view, 'health');
    jest.mocked(Animated.timing).mockClear();
    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, health: 12 } })));
    expect(jest.mocked(Animated.timing).mock.calls.some(([v]) => v === (progress as unknown))).toBe(false);
    expect(progress.setValue).toHaveBeenCalledWith(12);
    view.unmount();
  });
});

describe('press-to-preview lights the named rings', () => {
  const previewed = (view: ReturnType<typeof renderWithProviders>) =>
    view.renderer.root.findAllByType(Glow).map((g) => g.props.testID as string).sort();

  it('lights exactly the rings named, as a static glow.active halo, and clears', () => {
    const view = renderWithProviders(<HudProbe />);
    expect(previewed(view)).toEqual([]);
    act(() => setRingPreview(['health', 'energy']));
    expect(previewed(view)).toEqual(['hud-ring-energy-preview', 'hud-ring-health-preview']);
    for (const g of view.renderer.root.findAllByType(Glow)) {
      expect(g.props.intensity).toBe('active');
      expect(g.props.animated ?? 'none').toBe('none');
    }
    expect(view.renderer.root.findByProps({ testID: 'hud-ring-health' }).props.previewed).toBe(true);
    expect(view.renderer.root.findByProps({ testID: 'hud-ring-happiness' }).props.previewed).toBe(false);
    act(() => setRingPreview(null));
    expect(previewed(view)).toEqual([]);
    view.unmount();
  });
});

describe('HUD cash', () => {
  it('counts only at >= 1% of the cash it moved from', () => {
    expect(cashChangeCounts(1000, 1010)).toBe(true);
    expect(cashChangeCounts(1000, 990)).toBe(true);
    expect(cashChangeCounts(1000, 1009)).toBe(false);
    expect(cashChangeCounts(0, 50)).toBe(true);
    expect(cashChangeCounts(1000, 1000.5)).toBe(false);
  });

  const counter = (view: ReturnType<typeof renderWithProviders>) => view.renderer.root.findAllByType(NumberHero);

  it('a week that moved cash by >= 1% counts up over duration.celebrate from the old figure, then settles', () => {
    jest.useFakeTimers();
    const view = renderWithProviders(<HudProbe />);
    act(() => setState((prev) => ({ ...prev, weeksLived: 10, stats: { ...prev.stats, money: 1000 } })));
    expect(counter(view)).toHaveLength(0);
    act(() => setState((prev) => ({ ...prev, weeksLived: 11, stats: { ...prev.stats, money: 1500 } })));
    const count = counter(view);
    expect(count).toHaveLength(1);
    expect(count[0].props).toEqual(expect.objectContaining({
      value: 1500, from: 1000, countUp: true, countDuration: duration.celebrate,
    }));
    // The real figure underneath does not ALSO pop for the counted change.
    expect(view.renderer.root.findByType(AnimatedMoney).props.emphasizeChange).toBe(false);
    act(() => jest.advanceTimersByTime(duration.celebrate));
    expect(counter(view)).toHaveLength(0);
    view.unmount();
  });

  it('a small week change keeps the pop (no count)', () => {
    const view = renderWithProviders(<HudProbe />);
    act(() => setState((prev) => ({ ...prev, weeksLived: 10, stats: { ...prev.stats, money: 100000 } })));
    act(() => setState((prev) => ({ ...prev, weeksLived: 11, stats: { ...prev.stats, money: 100500 } })));
    expect(counter(view)).toHaveLength(0);
    view.unmount();
  });

  it('an action between weeks (a purchase) never counts: money reads true at once', () => {
    const view = renderWithProviders(<HudProbe />);
    act(() => setState((prev) => ({ ...prev, weeksLived: 10, stats: { ...prev.stats, money: 1000 } })));
    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, money: 200 } })));
    expect(counter(view)).toHaveLength(0);
    view.unmount();
  });

  it('Reduce Motion: the figure jumps', () => {
    mockReducedMotion = true;
    const view = renderWithProviders(<HudProbe />);
    act(() => setState((prev) => ({ ...prev, weeksLived: 10, stats: { ...prev.stats, money: 1000 } })));
    act(() => setState((prev) => ({ ...prev, weeksLived: 11, stats: { ...prev.stats, money: 5000 } })));
    expect(counter(view)).toHaveLength(0);
    view.unmount();
  });
});

describe('WeekChangeToast', () => {
  const toast = (view: ReturnType<typeof renderWithProviders>) =>
    view.renderer.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Week advanced'));

  function advanceWithPay(view: ReturnType<typeof renderWithProviders>) {
    act(() => setState((prev) => ({ ...prev, weeksLived: 20, stats: { ...prev.stats, money: 1000 } })));
    jest.mocked(Animated.timing).mockClear();
    act(() => setState((prev) => ({ ...prev, weeksLived: 21, stats: { ...prev.stats, money: 1400 } })));
    return view;
  }

  it('off Home: shows on glass.toast and enters over duration.fast on easing.standard', () => {
    const view = advanceWithPay(renderWithProviders(<ToastProbe />));
    const shown = toast(view);
    expect(shown.length).toBeGreaterThan(0);
    const flat = Object.assign({}, ...([] as object[]).concat(...[shown[0].props.style].flat(2).filter(Boolean)));
    expect(flat.backgroundColor).toBe(glass.toast);
    const enter = jest.mocked(Animated.timing).mock.calls.find(([, c]) => c.toValue === 1 && c.useNativeDriver === true);
    expect(enter![1]).toEqual(expect.objectContaining({ duration: duration.fast, easing: easing.standard }));
    expect(jest.mocked(cue).mock.calls.filter(([e]) => e === 'moneyIn')).toHaveLength(1);
    view.unmount();
  });

  it('on Home: the toast stays quiet, but the payday cue still fires', () => {
    setHomeStageVisible(true);
    const view = advanceWithPay(renderWithProviders(<ToastProbe />));
    expect(toast(view)).toHaveLength(0);
    const money = jest.mocked(cue).mock.calls.filter(([e]) => e === 'moneyIn');
    expect(money).toHaveLength(1);
    expect(money[0][1]).toEqual(expect.objectContaining({ amount: 400, recurring: true }));
    view.unmount();
  });

  it('on Home: no toast, but a screen reader still hears the week land (review S1)', () => {
    // jest.setup's react-native mock has no AccessibilityInfo; provide one.
    const rn = require('react-native') as { AccessibilityInfo?: unknown };
    const saved = rn.AccessibilityInfo;
    const announce = jest.fn();
    rn.AccessibilityInfo = { announceForAccessibility: announce };
    setHomeStageVisible(true);
    const view = advanceWithPay(renderWithProviders(<ToastProbe />));
    expect(toast(view)).toHaveLength(0);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(String(announce.mock.calls[0][0])).toMatch(/\$400|400/);
    view.unmount();
    rn.AccessibilityInfo = saved;
  });
});
