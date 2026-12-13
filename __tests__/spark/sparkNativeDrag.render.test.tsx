/**
 * Spark swipe on the native driver, with a tick at the commit line
 * (Immersive 2, IM1-09):
 *   - with react-native-gesture-handler available, the top card sits in a
 *     PanGestureHandler whose translation drives `pan` through an
 *     Animated.event on the native driver;
 *   - crossing the like / pass / super line fires `cue('select')` once per
 *     crossing (and again on crossing back), never per move;
 *   - release past the line flies the card off on the native driver; short of
 *     it, it snaps back natively;
 *   - the tap buttons stay the accessible path.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { Animated, Dimensions } from 'react-native';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import SwipeScreen, { __resetSwipeGestureHandlerForTests, swipeZone } from '@/components/mobile/Spark/screens/SwipeScreen';
import { cue } from '@/utils/cue';

const mockState_ = { END: 5, CANCELLED: 3, FAILED: 1 };
jest.mock('react-native-gesture-handler', () => {
  const R = jest.requireActual('react');
  return {
    State: { END: 5, CANCELLED: 3, FAILED: 1 },
    PanGestureHandler: (props: { children: React.ReactNode }) => R.createElement('PanGestureHandler', props, props.children),
  };
});
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});
jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => false, default: () => false }));
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: jest.requireActual('@/lib/config/theme').getThemeColors(true), isDark: true, darkMode: true }),
}));
jest.mock('@/contexts/ToastContext', () => ({ useToast: () => ({ showInfo: jest.fn() }) }));
jest.mock('@/contexts/game/actions/SparkActions', () => ({
  swipeOnProfile: jest.fn(() => ({ success: true, matched: false })),
  rewindLastSwipe: jest.fn(() => ({ success: true })),
  dismissCatfishSuspicion: jest.fn(),
  REWIND_GEM_COST: 20,
}));
let mockState: GameState;
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState, setGameState: jest.fn(), saveGame: jest.fn() }),
}));

const { width: W, height: H } = Dimensions.get('window');

function mount() {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<SwipeScreen onMatch={jest.fn()} onOpenBoost={jest.fn()} onOpenPremium={jest.fn()} />);
  });
  return r;
}
const handlerOf = (r: TestRenderer.ReactTestRenderer): ReactTestInstance =>
  r.root.find((n) => (n.type as unknown) === 'PanGestureHandler');
const selectCalls = () => jest.mocked(cue).mock.calls.filter(([e]) => e === 'select');

beforeEach(() => {
  __resetSwipeGestureHandlerForTests();
  jest.mocked(cue).mockClear();
  jest.mocked(Animated.event).mockClear?.();
  jest.mocked(Animated.spring).mockClear();
  mockState = createTestGameState({ weeksLived: 3 });
});

describe('swipeZone', () => {
  it('reads the like, pass and super lines; super only while one is left', () => {
    expect(swipeZone(0, 0, true)).toBe('none');
    expect(swipeZone(W * 0.3, 0, true)).toBe('like');
    expect(swipeZone(-W * 0.3, 0, true)).toBe('pass');
    expect(swipeZone(0, -H * 0.2, true)).toBe('super');
    expect(swipeZone(0, -H * 0.2, false)).toBe('none');
  });
});

describe('the native drag', () => {
  it('wraps the top card in a PanGestureHandler fed by a native-driver Animated.event', () => {
    const r = mount();
    const handler = handlerOf(r);
    expect(handler.findAll((n) => n.props.testID === 'spark-deck-top')).not.toHaveLength(0);
    const nativeEvent = jest.mocked(Animated.event).mock.calls.find(([mapping]) =>
      JSON.stringify(mapping).includes('translationX'));
    expect(nativeEvent?.[1]).toEqual(expect.objectContaining({ useNativeDriver: true }));
    // The PanResponder fallback is not attached in this path.
    expect(handler.findAll((n) => typeof n.props.onResponderMove === 'function' || typeof n.props.onMoveShouldSetResponder === 'function')).toHaveLength(0);
  });

  it('ticks once per line crossing, and again on crossing back', () => {
    mount();
    const config = jest.mocked(Animated.event).mock.calls.find(([mapping]) => JSON.stringify(mapping).includes('translationX'))![1] as unknown as {
      listener: (e: { nativeEvent: { translationX: number; translationY: number } }) => void;
    };
    const move = (x: number, y = 0) => act(() => config.listener({ nativeEvent: { translationX: x, translationY: y } }));
    move(10);
    move(W * 0.1);
    expect(selectCalls()).toHaveLength(0);
    move(W * 0.3);
    move(W * 0.4);
    expect(selectCalls()).toHaveLength(1);
    move(W * 0.1);
    expect(selectCalls()).toHaveLength(2);
    move(-W * 0.3);
    expect(selectCalls()).toHaveLength(3);
  });

  it('release past the line flies off natively; short of it snaps back natively', () => {
    const r = mount();
    const handler = handlerOf(r);
    act(() => handler.props.onHandlerStateChange({ nativeEvent: { state: mockState_.END, translationX: 10, translationY: 0, velocityX: 0, velocityY: 0 } }));
    act(() => handler.props.onHandlerStateChange({ nativeEvent: { state: mockState_.END, translationX: W * 0.4, translationY: 0, velocityX: 800, velocityY: 0 } }));
    const springs = jest.mocked(Animated.spring).mock.calls;
    expect(springs.length).toBeGreaterThanOrEqual(2);
    for (const [, c] of springs) expect(c.useNativeDriver).toBe(true);
    expect(springs.some(([, c]) => JSON.stringify(c.toValue) === JSON.stringify({ x: 0, y: 0 }))).toBe(true);
    expect(springs.some(([, c]) => (c.toValue as { x: number }).x > W)).toBe(true);
  });

  it('keeps Pass / Like / Super-like as tap buttons', () => {
    const r = mount();
    for (const label of ['Pass', 'Like', 'Super-like']) {
      expect(r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
    }
  });
});
