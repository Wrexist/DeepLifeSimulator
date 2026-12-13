/**
 * Immersive 2 Stage A juror fixes, feedback side:
 *   - P1-1: a refused HUD quick action is ONE refusal: one `refuse` cue, one
 *     ring flash, though the HUD signals it and its toast reads as a refusal;
 *   - P2-3: the shake lands only on the control whose press raised the
 *     refusal: a press-in that becomes a scroll never arms, and the arm drops
 *     once the press handler is done;
 *   - P2-5: a choice whose resolver refused (event still pending) plays
 *     nothing, and its arm does not survive to the next unrelated commit;
 *   - P2-6: a failed start-a-life save is a `failure`, not a refusal;
 *   - P2-7: the jail's Serve a Week lands the week with its beat.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated, Pressable, Text } from 'react-native';
import TopStatsBar from '@/components/TopStatsBar';
import MotionPressable from '@/components/ui/MotionPressable';
import Button from '@/components/ui/Button';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { cue } from '@/utils/cue';
import { __resetRefuseForTests, signalRefusal } from '@/utils/refuse';
import * as ringPreview from '@/utils/ringPreview';
import { useChoiceOutcomeCue, CHOICE_OUTCOME_TTL_MS } from '@/hooks/useChoiceOutcomeCue';
import { advanceWeekAndLand } from '@/utils/weekLand';
import { duration } from '@/lib/config/theme';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
jest.mock('@/lib/ads/interstitial', () => ({ maybeShowInterstitialForWeek: jest.fn().mockResolvedValue(false) }));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(cue).mockClear();
  __resetRefuseForTests();
  ringPreview.__resetRingPreviewForTests();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const refuseCalls = () => jest.mocked(cue).mock.calls.filter(([e]) => e === 'refuse');
const shakeSteps = () => jest.mocked(Animated.timing).mock.calls.filter(([, c]) => c.toValue === 6 || c.toValue === -6);

describe('P1-1: one refused HUD quick action, one refusal', () => {
  let setState: ReturnType<typeof useSetGameState>;
  function Probe() {
    setState = useSetGameState();
    return <TopStatsBar />;
  }

  it('Socialize while too tired cues `refuse` once and flashes the energy ring once', () => {
    const flash = jest.spyOn(ringPreview, 'flashRing');
    const view = renderWithProviders(<Probe />);
    act(() =>
      setState((prev) => ({
        ...prev,
        jailWeeks: 0,
        stats: { ...prev.stats, energy: 3 },
        settings: { ...prev.settings, quickActionWeeks: {} },
      })),
    );
    const ring = view.renderer.root
      .findAllByType(Pressable)
      .find((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Happiness'))!;
    act(() => ring.props.onLongPress());
    const social = view.renderer.root.findAllByType(Pressable).find((n) => n.props.accessibilityLabel === 'Socialize')!;
    jest.mocked(cue).mockClear();
    flash.mockClear();
    act(() => social.props.onPress());
    expect(refuseCalls()).toHaveLength(1);
    expect(flash.mock.calls).toEqual([['energy']]);
    view.unmount();
  });

  it('a direct signal and its toast inside the window are one refusal; a later one is new', () => {
    signalRefusal({ lacking: 'energy', message: 'Too tired to work out right now.', key: 'quick:x', now: 1000 });
    signalRefusal({ message: 'Too tired to work out right now.', key: 'Too tired to work out right now.', now: 1001 });
    expect(refuseCalls()).toHaveLength(1);
    signalRefusal({ message: 'Too tired to work out right now.', now: 5000 });
    expect(refuseCalls()).toHaveLength(2);
  });
});

describe('P2-3: the shake lands on the right control', () => {
  it('a press-in that ends as a scroll (no onPress) never arms the card', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<MotionPressable onPress={jest.fn()}><Text>card</Text></MotionPressable>);
    });
    const p = r.root.findByType(Pressable);
    jest.mocked(Animated.timing).mockClear();
    act(() => {
      p.props.onPressIn?.({});
      p.props.onPressOut?.({});
    });
    act(() => { signalRefusal({ message: 'Not enough energy' }); });
    expect(shakeSteps()).toHaveLength(0);
    act(() => r.unmount());
  });

  it('a refusal raised inside the press shakes the control; one raised after it does not', async () => {
    const pressed: { refuse?: boolean } = {};
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <Button label="Go" onPress={() => { if (pressed.refuse) signalRefusal({ message: 'Not enough money' }); }} />,
      );
    });
    const p = r.root.findAllByType(Pressable).find((n) => n.props.accessibilityLabel === 'Go')!;
    jest.mocked(Animated.timing).mockClear();
    pressed.refuse = true;
    act(() => p.props.onPress());
    expect(shakeSteps()).toHaveLength(4);

    // A press that succeeds, then an unrelated refusal a moment later.
    jest.mocked(Animated.timing).mockClear();
    pressed.refuse = false;
    act(() => p.props.onPress());
    await act(async () => { await Promise.resolve(); });
    jest.setSystemTime(Date.now() + 1000);
    act(() => { signalRefusal({ message: 'Not enough energy' }); });
    expect(shakeSteps()).toHaveLength(0);
    act(() => r.unmount());
  });
});

describe('P2-5: a refused choice leaves no armed cue behind', () => {
  type Arm = (k: string, resolved: (s: GameState) => boolean) => void;
  function Probe({ s, holder }: { s: GameState; holder: { arm?: Arm } }) {
    holder.arm = useChoiceOutcomeCue(s, () => 10000);
    return null;
  }
  const base = (): GameState => {
    const s = createTestGameState({ weeksLived: 10 });
    return { ...s, stats: { ...s.stats, money: 1000 }, pendingEvents: [{ id: 'e1' } as GameState['pendingEvents'][number]] };
  };
  const stillPending = (id: string) => (s: GameState) => !(s.pendingEvents ?? []).some((e) => e?.id === id);

  it('the next commit with the event still pending plays nothing and expires the arm', () => {
    const s0 = base();
    const holder: { arm?: Arm } = {};
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Probe s={s0} holder={holder} />); });
    act(() => holder.arm!('e1:c1', stillPending('e1')));
    // An unrelated commit (the event is still there: the resolver refused).
    const s1 = { ...s0, stats: { ...s0.stats, money: 1600 } };
    act(() => r.update(<Probe s={s1} holder={holder} />));
    // Later the event does leave, by some other path: still nothing.
    const s2 = { ...s1, pendingEvents: [], stats: { ...s1.stats, money: 3000 } };
    act(() => r.update(<Probe s={s2} holder={holder} />));
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('an arm older than the TTL plays nothing', () => {
    const s0 = base();
    const holder: { arm?: Arm } = {};
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Probe s={s0} holder={holder} />); });
    act(() => holder.arm!('e1:c1', stillPending('e1')));
    jest.setSystemTime(Date.now() + CHOICE_OUTCOME_TTL_MS + 1);
    act(() => r.update(<Probe s={{ ...s0, pendingEvents: [], stats: { ...s0.stats, money: 1600 } }} holder={holder} />));
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('the commit that resolves the event plays its outcome once', () => {
    const s0 = base();
    const holder: { arm?: Arm } = {};
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Probe s={s0} holder={holder} />); });
    act(() => holder.arm!('e1:c1', stillPending('e1')));
    act(() => r.update(<Probe s={{ ...s0, pendingEvents: [], stats: { ...s0.stats, money: 1600 } }} holder={holder} />));
    expect(jest.mocked(cue).mock.calls.map(([e]) => e)).toEqual(['moneyIn']);
    act(() => r.unmount());
  });
});

describe('P2-6: a failed start-a-life save is a failure cue', () => {
  it('the save-failure branch cues `failure` and does not signal a refusal', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/features/onboarding/useStartLife.ts'), 'utf8');
    const branch = src.slice(src.indexOf('if (!result.success) {'), src.indexOf('cue(\'landmark\')'));
    expect(branch).toContain("cue('failure'");
    expect(branch).not.toContain('signalRefusal');
  });
});

describe('P2-7: Serve a Week lands the week', () => {
  const at = (weeksLived: number): GameState => createTestGameState({ weeksLived });

  it('a committed week lands with the week beat after the reveal', async () => {
    let current = at(10);
    const landRef: { current: ReturnType<typeof setTimeout> | null } = { current: null };
    const nextWeek = jest.fn(async () => { current = at(11); });
    let landed = false;
    await act(async () => { landed = await advanceWeekAndLand(nextWeek, () => current, false, landRef); });
    expect(landed).toBe(true);
    expect(jest.mocked(cue)).not.toHaveBeenCalledWith('weekAdvance', expect.anything());
    act(() => { jest.advanceTimersByTime(duration.reveal); });
    expect(jest.mocked(cue).mock.calls.filter(([e]) => e === 'weekAdvance')).toHaveLength(1);
  });

  it('a rejected tick lands nothing', async () => {
    const current = at(10);
    const landRef: { current: ReturnType<typeof setTimeout> | null } = { current: null };
    let landed = true;
    await act(async () => { landed = await advanceWeekAndLand(jest.fn(async () => {}), () => current, true, landRef); });
    expect(landed).toBe(false);
    expect(jest.mocked(cue)).not.toHaveBeenCalled();
  });

  it('JailScreen serves the week through advanceWeekAndLand', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../components/jail/JailScreen.tsx'), 'utf8');
    expect(src).toMatch(/advanceWeekAndLand\(nextWeek, getGameState, reducedMotion, landRef\)/);
  });
});
