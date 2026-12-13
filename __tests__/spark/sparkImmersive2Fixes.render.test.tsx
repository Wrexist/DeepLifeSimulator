/**
 * Immersive 2 Stage A juror fixes, Spark side:
 *   - P1-1: a refused rewind is ONE refusal (one `refuse` cue), though the
 *     screen signals it and the toast that explains it reads as a refusal too;
 *   - P2-4: a plain touch on the card (BEGAN -> FAILED) does not cancel a
 *     swipe that is already flying off, so the like still commits;
 *   - P2-6: sending money to a catfish is a loss (`failure`), not a refusal.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { Animated, Dimensions } from 'react-native';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import SwipeScreen, { __resetSwipeGestureHandlerForTests } from '@/components/mobile/Spark/screens/SwipeScreen';
import PartnerProfileScreen from '@/components/mobile/Spark/screens/PartnerProfileScreen';
import { ToastProvider } from '@/contexts/ToastContext';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';
import { swipeOnProfile, rewindLastSwipe, fallForCatfish } from '@/contexts/game/actions/SparkActions';
import { gameAlert } from '@/utils/gameAlert';
import { cue } from '@/utils/cue';
import { __resetRefuseForTests } from '@/utils/refuse';
import { __resetRingPreviewForTests } from '@/utils/ringPreview';

const GH = { BEGAN: 2, ACTIVE: 4, END: 5, CANCELLED: 3, FAILED: 1 };
jest.mock('react-native-gesture-handler', () => {
  const R = jest.requireActual('react');
  return {
    State: { BEGAN: 2, ACTIVE: 4, END: 5, CANCELLED: 3, FAILED: 1 },
    PanGestureHandler: (props: { children: React.ReactNode }) => R.createElement('PanGestureHandler', props, props.children),
  };
});
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});
jest.mock('@/utils/gameAlert', () => ({ gameAlert: jest.fn() }));
jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => false, default: () => false }));
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: jest.requireActual('@/lib/config/theme').getThemeColors(true), isDark: true, darkMode: true }),
}));
jest.mock('@/contexts/game/actions/SparkActions', () => ({
  swipeOnProfile: jest.fn(() => ({ success: true, matched: false })),
  rewindLastSwipe: jest.fn(() => ({ success: false, message: 'Need 20 gems to rewind' })),
  dismissCatfishSuspicion: jest.fn(),
  unmatch: jest.fn(),
  reportProfile: jest.fn(),
  exposeCatfish: jest.fn(),
  fallForCatfish: jest.fn(),
  REWIND_GEM_COST: 20,
}));
jest.mock('@/lib/dating/sparkLogic', () => ({
  ...jest.requireActual('@/lib/dating/sparkLogic'),
  isCatfish: () => true,
}));
let mockState: GameState;
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState, setGameState: jest.fn(), saveGame: jest.fn() }),
}));

const { width: W } = Dimensions.get('window');
const refuseCalls = () => jest.mocked(cue).mock.calls.filter(([e]) => e === 'refuse');

beforeEach(() => {
  jest.useFakeTimers();
  __resetSwipeGestureHandlerForTests();
  __resetRefuseForTests();
  __resetRingPreviewForTests();
  jest.mocked(cue).mockClear();
  jest.mocked(swipeOnProfile).mockClear();
  jest.mocked(gameAlert).mockClear();
  jest.mocked(fallForCatfish).mockClear();
  jest.mocked(Animated.spring).mockClear();
  mockState = createTestGameState({ weeksLived: 3 });
});
afterEach(() => jest.useRealTimers());

function mountSwipe() {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(
      <ToastProvider>
        <SwipeScreen onMatch={jest.fn()} onOpenBoost={jest.fn()} onOpenPremium={jest.fn()} />
      </ToastProvider>,
    );
  });
  return r;
}

describe('P1-1: one refused rewind, one refusal', () => {
  it('the screen signal and the refusal toast cue `refuse` exactly once', () => {
    const base = createTestGameState({ weeksLived: 3 });
    mockState = {
      ...base,
      sparkApp: {
        ...base.sparkApp!,
        premium: { ...base.sparkApp!.premium, perks: { ...base.sparkApp!.premium?.perks, rewindLastSwipe: true } },
      } as GameState['sparkApp'],
    };
    const r = mountSwipe();
    const rewind = r.root.find((n) => n.props.accessibilityLabel === 'Rewind last swipe' && typeof n.props.onPress === 'function');
    act(() => rewind.props.onPress());
    expect(jest.mocked(rewindLastSwipe)).toHaveBeenCalled();
    expect(refuseCalls()).toHaveLength(1);
    act(() => r.unmount());
  });
});

describe('P2-4: a touch mid-fling does not cancel the swipe', () => {
  const handlerOf = (r: TestRenderer.ReactTestRenderer): ReactTestInstance =>
    r.root.find((n) => (n.type as unknown) === 'PanGestureHandler');

  it('BEGAN -> FAILED during the fling leaves the fling alone; the like commits', () => {
    // Hold every spring in flight until the test finishes it, as on a device.
    const original = jest.mocked(Animated.spring).getMockImplementation();
    const held: ((r: { finished: boolean }) => void)[] = [];
    jest.mocked(Animated.spring).mockImplementation(
      () =>
        ({
          start: (cb?: (r: { finished: boolean }) => void) => { if (cb) held.push(cb); },
          stop: jest.fn(),
          reset: jest.fn(),
        }) as unknown as Animated.CompositeAnimation,
    );
    const r = mountSwipe();
    const handler = handlerOf(r);
    const ev = (state: number, dx = 0, vx = 0) =>
      act(() => handler.props.onHandlerStateChange({ nativeEvent: { state, translationX: dx, translationY: 0, velocityX: vx, velocityY: 0 } }));
    // A real throw past the like line.
    ev(GH.BEGAN);
    ev(GH.ACTIVE, W * 0.2);
    ev(GH.END, W * 0.4, 800);
    const fling = jest.mocked(Animated.spring).mock.calls.length;
    expect(fling).toBeGreaterThan(0);
    expect(held).toHaveLength(1);
    expect(jest.mocked(swipeOnProfile)).not.toHaveBeenCalled();
    // The finger lands on the card while it flies, and lifts without moving.
    ev(GH.BEGAN);
    ev(GH.FAILED);
    // No snap-back spring was started over the fling.
    const after = jest.mocked(Animated.spring).mock.calls.slice(fling);
    expect(after.some(([, c]) => JSON.stringify(c.toValue) === JSON.stringify({ x: 0, y: 0 }))).toBe(false);
    // The fling finishes and the swipe commits.
    act(() => held[0]({ finished: true }));
    act(() => { jest.runOnlyPendingTimers(); });
    expect(jest.mocked(swipeOnProfile)).toHaveBeenCalledTimes(1);
    expect(jest.mocked(swipeOnProfile).mock.calls[0]).toEqual(expect.arrayContaining(['right']));
    act(() => r.unmount());
    if (original) jest.mocked(Animated.spring).mockImplementation(original);
  });

  it('CANCELLED before ACTIVE does nothing; after ACTIVE it snaps back', () => {
    const r = mountSwipe();
    const handler = handlerOf(r);
    const ev = (state: number) =>
      act(() => handler.props.onHandlerStateChange({ nativeEvent: { state, translationX: 0, translationY: 0, velocityX: 0, velocityY: 0 } }));
    ev(GH.BEGAN);
    ev(GH.CANCELLED);
    expect(jest.mocked(Animated.spring)).not.toHaveBeenCalled();
    ev(GH.BEGAN);
    ev(GH.ACTIVE);
    ev(GH.CANCELLED);
    expect(jest.mocked(Animated.spring).mock.calls.some(([, c]) => JSON.stringify(c.toValue) === JSON.stringify({ x: 0, y: 0 }))).toBe(true);
    act(() => r.unmount());
  });
});

describe('P2-6: a catfish scam loss is a failure, not a refusal', () => {
  it('Send money fires `failure` and never `refuse`', () => {
    const base = createTestGameState({ weeksLived: 3 });
    const profile = DATING_PROFILES[0];
    mockState = {
      ...base,
      stats: { ...base.stats, money: 5000 },
      sparkApp: {
        ...base.sparkApp!,
        matches: [{ id: 'm1', profileId: profile.id, matchedWeek: 1 } as NonNullable<GameState['sparkApp']>['matches'][number]],
      } as GameState['sparkApp'],
    };
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<PartnerProfileScreen matchId="m1" onBack={jest.fn()} onClosed={jest.fn()} />);
    });
    const send = r.root.find((n) => n.props.accessibilityLabel === `Send money to ${profile.name}` && typeof n.props.onPress === 'function');
    act(() => send.props.onPress());
    const buttons = jest.mocked(gameAlert).mock.calls[0][2] as { text: string; onPress?: () => void }[];
    jest.mocked(cue).mockClear();
    act(() => buttons.find((b) => b.text === 'Send money')!.onPress!());
    expect(jest.mocked(fallForCatfish)).toHaveBeenCalled();
    const events = jest.mocked(cue).mock.calls.map(([e]) => e);
    expect(events).toContain('failure');
    expect(events).not.toContain('refuse');
    act(() => r.unmount());
  });
});
