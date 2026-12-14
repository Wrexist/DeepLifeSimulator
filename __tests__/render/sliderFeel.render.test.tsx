/**
 * IM1-05 and IM1-06: the two amount sliders.
 *
 *   - IM1-05: the Bank deposit / withdraw slider (`AccountTransferPanel`) no
 *     longer claims every touch. It follows AmountSlider's APP-7 rules: a move
 *     counts only once it is clearly horizontal past a 4 px slop, a tap selects
 *     on release, and a vertical scroll that started on the track leaves the
 *     amount alone.
 *   - IM1-06: detents at 0 / 25 / 50 / 75 / Max tick once per crossing through
 *     `cue('select')`, the thumb grows while held (native driver; none under
 *     Reduce Motion), and the AmountSlider steppers repeat while held.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import AccountTransferPanel from '@/components/banking/AccountTransferPanel';
import AmountSlider from '@/components/ui/AmountSlider';
import { cue } from '@/utils/cue';
import { crossesDetent, nextHoldInterval, HOLD_REPEAT_DELAY_MS, HOLD_REPEAT_MIN_MS, THUMB_HELD_SCALE } from '@/utils/sliderFeel';

jest.mock('@/utils/cue', () => ({ cue: jest.fn(() => ({})) }));
let mockReduce = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduce,
  default: () => mockReduce,
}));
Object.assign(jest.requireMock('react-native'), { PanResponder: { create: (handlers: object) => ({ panHandlers: handlers }) } });

const cueMock = cue as jest.Mock;
const timing = Animated.timing as unknown as jest.Mock;

beforeEach(() => {
  mockReduce = false;
  cueMock.mockClear();
  timing.mockClear();
});

describe('crossesDetent', () => {
  it('ticks when a move passes over or lands on a stop, not when it leaves one or jitters', () => {
    expect(crossesDetent(0.2, 0.3)).toBe(true); // over 25%
    expect(crossesDetent(0.3, 0.5)).toBe(true); // lands on 50%
    expect(crossesDetent(0.5, 0.52)).toBe(false); // leaves 50%
    expect(crossesDetent(0.3, 0.3)).toBe(false);
    expect(crossesDetent(0.9, 1)).toBe(true); // Max
    expect(crossesDetent(0.1, 0)).toBe(true); // back to 0
    expect(crossesDetent(0.3, 0.4)).toBe(false);
    expect(crossesDetent(NaN, 0.5)).toBe(false);
  });
  it('the hold interval accelerates to a cap', () => {
    let ms = 160;
    for (let i = 0; i < 20; i++) ms = nextHoldInterval(ms);
    expect(ms).toBe(HOLD_REPEAT_MIN_MS);
    expect(nextHoldInterval(160)).toBeLessThan(160);
  });
});

function mountPanel(submit = jest.fn()) {
  let t!: TestRenderer.ReactTestRenderer;
  act(() => {
    t = TestRenderer.create(<AccountTransferPanel cashAvailable={1000} accountBalance={0} tint="#4488ff" darkMode onSubmit={submit} />);
  });
  const track = () => t.root.findAll((n) => n.props.accessibilityRole === 'adjustable' && typeof n.props.onPanResponderMove === 'function')[0];
  act(() => track().props.onLayout({ nativeEvent: { layout: { width: 222 } } }));
  const amountText = () => t.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Amount $'))[0].props.accessibilityLabel;
  return { t, track, amountText };
}

describe('IM1-05: the Bank transfer slider does not steal a vertical scroll', () => {
  it('a mostly vertical move leaves the amount alone and gives the responder up', () => {
    const { t, track, amountText } = mountPanel();
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 111 } }));
    // The grant alone no longer moves the value (it used to, at once).
    expect(amountText()).toBe('Amount $0');
    expect(track().props.onMoveShouldSetPanResponder({}, { dx: 3, dy: 60 })).toBe(false);
    act(() => track().props.onPanResponderMove({}, { dx: 3, dy: 60 }));
    expect(amountText()).toBe('Amount $0');
    expect(track().props.onPanResponderTerminationRequest()).toBe(true);
    act(() => track().props.onPanResponderRelease({}, { dx: 3, dy: 60 }));
    expect(amountText()).toBe('Amount $0');
    act(() => t.unmount());
  });

  it('a horizontal drag moves the amount and holds the responder; a tap selects on release', () => {
    const { t, track, amountText } = mountPanel();
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 11 } }));
    act(() => track().props.onPanResponderMove({}, { dx: 200, dy: 2 }));
    expect(amountText()).toBe('Amount $1,000');
    expect(track().props.onPanResponderTerminationRequest()).toBe(false);
    act(() => track().props.onPanResponderRelease({}, { dx: 200, dy: 2 }));
    // Tap at the middle of the travel.
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 111 } }));
    expect(amountText()).toBe('Amount $1,000');
    act(() => track().props.onPanResponderRelease({}, { dx: 0, dy: 0 }));
    expect(amountText()).toBe('Amount $500');
    act(() => t.unmount());
  });
});

describe('IM1-06: detents and the held thumb', () => {
  it('the Bank slider ticks once per detent crossed and grows the thumb on the native driver', () => {
    const { t, track } = mountPanel();
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 11 } }));
    act(() => track().props.onPanResponderMove({}, { dx: 10, dy: 0 })); // 5%: no stop crossed
    expect(cueMock).not.toHaveBeenCalled();
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: THUMB_HELD_SCALE, useNativeDriver: true }));
    act(() => track().props.onPanResponderMove({}, { dx: 60, dy: 0 })); // 30%: over 25%
    expect(cueMock).toHaveBeenCalledTimes(1);
    expect(cueMock).toHaveBeenLastCalledWith('select', expect.objectContaining({ key: 'bank-transfer:detent' }));
    act(() => track().props.onPanResponderMove({}, { dx: 64, dy: 0 })); // 32%: nothing new
    expect(cueMock).toHaveBeenCalledTimes(1);
    act(() => track().props.onPanResponderRelease({}, { dx: 64, dy: 0 }));
    expect(timing).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, useNativeDriver: true }));
    act(() => t.unmount());
  });

  it('Reduce Motion: the thumb does not grow, the detent tick stays', () => {
    mockReduce = true;
    const { t, track } = mountPanel();
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 11 } }));
    act(() => track().props.onPanResponderMove({}, { dx: 110, dy: 0 })); // 55%: over 25 and 50
    expect(timing).not.toHaveBeenCalled();
    expect(cueMock).toHaveBeenCalled();
    act(() => t.unmount());
  });

  it('AmountSlider ticks on a drag across 50% but not on a chip tap', () => {
    const change = jest.fn();
    let t!: TestRenderer.ReactTestRenderer;
    act(() => { t = TestRenderer.create(<AmountSlider value="0" onChangeText={change} maxAmount={100} accessibilityLabel="Amount" />); });
    const track = () => t.root.findAll((n) => n.props.accessibilityRole === 'adjustable' && n.props.onLayout)[0];
    act(() => track().props.onLayout({ nativeEvent: { layout: { width: 222 } } }));
    act(() => t.root.findAll((n) => n.props.accessibilityLabel === 'Amount: 50%' && typeof n.props.onPress === 'function')[0].props.onPress());
    expect(cueMock).not.toHaveBeenCalled();
    act(() => track().props.onPanResponderGrant({ nativeEvent: { locationX: 11 } }));
    act(() => track().props.onPanResponderMove({}, { dx: 120, dy: 0 })); // 60%
    expect(cueMock).toHaveBeenCalledWith('select', expect.objectContaining({ key: 'amount-slider:detent' }));
    act(() => t.unmount());
  });
});

describe('IM1-06: steppers repeat while held', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function mountSlider() {
    const state = { value: '50' };
    const change = jest.fn((v: string) => { state.value = v; });
    let t!: TestRenderer.ReactTestRenderer;
    const render = () => <AmountSlider value={state.value} onChangeText={(v) => { change(v); }} maxAmount={100} accessibilityLabel="Amount" />;
    act(() => { t = TestRenderer.create(render()); });
    const plus = () => t.root.findAll((n) => n.props.accessibilityLabel === 'Increase Amount' && typeof n.props.onPressIn === 'function')[0];
    return { t, change, plus, rerender: () => act(() => t.update(render())) };
  }

  it('a tap steps once', () => {
    const { t, change, plus } = mountSlider();
    act(() => plus().props.onPressIn());
    act(() => plus().props.onPressOut());
    act(() => plus().props.onPress());
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenLastCalledWith('51');
    act(() => t.unmount());
  });

  it('a hold repeats, faster over time, and the release adds no extra step', () => {
    const { t, change, plus } = mountSlider();
    act(() => plus().props.onPressIn());
    act(() => { jest.advanceTimersByTime(HOLD_REPEAT_DELAY_MS - 1); });
    expect(change).toHaveBeenCalledTimes(0);
    act(() => { jest.advanceTimersByTime(1); });
    expect(change).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(1000); });
    const afterOneSecond = change.mock.calls.length;
    // 160, 128, 102, 82, 80, 80 ... : more than 1000/160 repeats in a second.
    expect(afterOneSecond).toBeGreaterThan(1 + Math.floor(1000 / 160));
    act(() => plus().props.onPressOut());
    act(() => plus().props.onPress());
    act(() => { jest.advanceTimersByTime(1000); });
    expect(change.mock.calls.length).toBe(afterOneSecond);
    act(() => t.unmount());
  });

  it('the slider keeps its increment / decrement actions for screen readers', () => {
    const { t, change } = mountSlider();
    const track = t.root.findAll((n) => n.props.accessibilityRole === 'adjustable' && n.props.onLayout)[0];
    expect(track.props.accessibilityActions).toEqual([{ name: 'increment' }, { name: 'decrement' }]);
    act(() => track.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(change).toHaveBeenLastCalledWith('49');
    act(() => t.unmount());
  });
});
