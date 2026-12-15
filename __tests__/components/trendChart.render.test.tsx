/**
 * TrendChart (components/ui/TrendChart.tsx): the 2-point rule, the scrub, the
 * accessibility alternative, and Reduce Motion.
 */
/* eslint-disable import/first -- jest.mock goes above the imports, matching the other render suites. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated } from 'react-native';

let mockReduced = true;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduced,
  default: () => mockReduced,
}));
const mockCue = jest.fn();
jest.mock('@/hooks/useCue', () => ({ __esModule: true, useCue: () => mockCue, default: () => mockCue }));

import TrendChart, { TREND_CHART_EMPTY_TEXT, nearestIndex } from '@/components/ui/TrendChart';

type Node = TestRenderer.ReactTestInstance;
const POINTS = [
  { week: 100, value: 1_000 },
  { week: 101, value: 1_500 },
  { week: 102, value: 900 },
  { week: 103, value: 2_000 },
  { week: 104, value: 1_800 },
];

function render(el: React.ReactElement) {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r;
}
const byId = (root: Node, id: string) => root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const textOf = (n: Node) => [n.props.children].flat().join('');
const polylines = (root: Node) => root.findAll((n) => (n.type as unknown) === 'Polyline');

describe('TrendChart', () => {
  beforeEach(() => {
    mockReduced = true;
    mockCue.mockClear();
  });

  it.each([[[]], [[{ week: 1, value: 5 }]]])('draws no line under 2 points (%j) and says why', (pts) => {
    const r = render(<TrendChart points={pts} label="Net worth" height={60} width={200} />);
    expect(polylines(r.root)).toHaveLength(0);
    expect(textOf(byId(r.root, 'trend-chart-empty')[0])).toBe(TREND_CHART_EMPTY_TEXT);
  });

  it('renders nothing at all with emptyText null', () => {
    const r = render(<TrendChart points={[]} label="x" height={60} width={200} emptyText={null} />);
    expect(r.toJSON()).toBeNull();
  });

  it('drops non-finite points before counting', () => {
    const r = render(
      <TrendChart points={[{ week: 1, value: 5 }, { week: 2, value: Number.NaN }]} label="x" height={60} width={200} />,
    );
    expect(polylines(r.root)).toHaveLength(0);
  });

  it('draws one line with 2+ points and labels the latest value in full', () => {
    const r = render(<TrendChart points={POINTS} label="Net worth" height={60} width={200} formatValue={(v) => `$${v.toLocaleString('en-US')}`} />);
    expect(polylines(r.root)).toHaveLength(1);
    const value = byId(r.root, 'trend-chart-value')[0];
    expect(textOf(value)).toBe('$1,800');
    // Numbers never truncate.
    expect(value.props.numberOfLines).toBeUndefined();
  });

  it('scrub: a horizontal drag shows the week and value at the finger; release returns to now', () => {
    const onScrub = jest.fn();
    const r = render(
      <TrendChart points={POINTS} label="Net worth" height={60} width={200} scrub lifeStartWeek={100} formatValue={(v) => `$${v}`} onScrub={onScrub} />,
    );
    const plot = byId(r.root, 'trend-chart-plot')[0];
    expect(plot.props.accessibilityRole).toBe('adjustable');
    // jest.setup mocks PanResponder.create as identity, so the plot carries
    // the responder config itself: drive a real drag through it.
    const move = (dx: number, dy = 0) => act(() => plot.props.onPanResponderMove({}, { dx, dy }));
    act(() => plot.props.onPanResponderGrant({ nativeEvent: { locationX: 200 } }));
    // A vertical move is the page scrolling: no scrub, and the claim is released.
    move(1, 30);
    expect(onScrub).not.toHaveBeenCalled();
    move(-200, 2); // to the far left
    expect(onScrub).toHaveBeenLastCalledWith({ week: 100, value: 1_000 });
    expect(plot.props.onPanResponderTerminationRequest()).toBe(false);
    const read = () => byId(r.root, 'trend-chart-readout')[0].findAll((n) => (n.type as unknown) === 'Text').map(textOf);
    expect(read()).toEqual(['Week 1', '$1000']);
    act(() => plot.props.onPanResponderRelease());
    expect(onScrub).toHaveBeenLastCalledWith(null);
    expect(read()).toEqual(['Latest', '$1800']);
    // The finger-to-point map: far left is the first week, far right the last.
    expect(nearestIndex(0, 200, 5, POINTS.length)).toBe(0);
    expect(nearestIndex(100, 200, 5, POINTS.length)).toBe(2);
    expect(nearestIndex(200, 200, 5, POINTS.length)).toBe(POINTS.length - 1);
  });

  it('a tap (activate) shows the low / high summary', () => {
    const r = render(<TrendChart points={POINTS} label="x" height={60} width={200} scrub formatValue={(v) => `$${v}`} />);
    expect(byId(r.root, 'trend-chart-summary')).toHaveLength(0);
    act(() => byId(r.root, 'trend-chart-plot')[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }));
    expect(textOf(byId(r.root, 'trend-chart-summary')[0])).toBe('Low $900 · High $2000 · 5 weeks');
  });

  it('accessibility: increment/decrement step one week and the value names it; activate shows low and high', () => {
    const r = render(
      <TrendChart points={POINTS} label="Net worth" height={60} width={200} scrub lifeStartWeek={100} formatValue={(v) => `$${v}`} />,
    );
    const plot = () => byId(r.root, 'trend-chart-plot')[0];
    expect(plot().props.accessibilityValue.text).toBe('Latest $1800, low $900, high $2000, over 5 weeks');
    act(() => plot().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(plot().props.accessibilityValue.text).toBe('Week 4, $2000');
    act(() => plot().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(plot().props.accessibilityValue.text).toBe('Week 3, $900');
    act(() => plot().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(plot().props.accessibilityValue.text).toBe('Week 4, $2000');
  });

  it('a selection cue fires per 4 weeks crossed, not per point', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ week: i, value: i }));
    const r = render(<TrendChart points={many} label="x" height={60} width={200} scrub />);
    const plot = () => byId(r.root, 'trend-chart-plot')[0];
    act(() => {
      for (let i = 0; i < 19; i++) plot().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
    });
    // Weeks 18 -> 0: crossings at 16, 12, 8, 4 (and 18 itself starts from no selection).
    expect(mockCue).toHaveBeenCalledTimes(4);
    expect(mockCue).toHaveBeenCalledWith('select');
  });

  it('a non-scrub chart is an image to screen readers and takes no touches', () => {
    const r = render(<TrendChart points={POINTS} label="Net worth" height={60} width={200} />);
    const plot = byId(r.root, 'trend-chart-plot')[0];
    expect(plot.props.accessibilityRole).toBe('image');
    expect(plot.props.pointerEvents).toBe('none');
  });

  it('Reduce Motion: no draw-in animation is started', () => {
    const spy = jest.spyOn(Animated, 'timing');
    mockReduced = true;
    render(<TrendChart points={POINTS} label="x" height={60} width={200} />);
    expect(spy).not.toHaveBeenCalled();
    mockReduced = false;
    render(<TrendChart points={POINTS} label="x" height={60} width={200} />);
    expect(spy).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ useNativeDriver: true }));
    spy.mockRestore();
  });
});
