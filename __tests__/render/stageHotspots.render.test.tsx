/**
 * StageHotspots (Immersive 2 IM1-01): the lit parts of a scene as buttons.
 * A tap opens what the part means with `cue('select')`; a held LIT part
 * brightens (native driver), an unlit one does not; Reduce Motion makes the
 * brighten instant; the scene element carries one accessibility action per
 * part.
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import StageHotspots, { type StageHotspot } from '@/components/stage/StageHotspots';
import { cue } from '@/utils/cue';
import { duration } from '@/lib/config/motion';

let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

const timingMock = Animated.timing as unknown as jest.Mock;
const MASK = { uri: 'mask.webp' };

function spots(onWindow = jest.fn(), onLamp = jest.fn()): StageHotspot[] {
  return [
    { key: 'window', label: 'Open housing', bounds: [0.6, 0.2, 0.8, 0.5], mask: MASK, lit: true, hue: '#fa0', onActivate: onWindow },
    { key: 'lamp', label: 'Open family', bounds: [0.2, 0.5, 0.3, 0.6], mask: MASK, lit: false, hue: '#fa0', onActivate: onLamp },
  ];
}

function render(list: StageHotspot[], sceneLabel?: string): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(<StageHotspots hotspots={list} sceneLabel={sceneLabel} />);
  });
  const root = r!.root.findAll((n) => n.props.testID === 'stage-hotspots' && typeof n.type === 'string')[0];
  act(() => {
    root.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 220 } } });
  });
  return r!;
}

const flat = (style: unknown) =>
  [style].flat(3).reduce((acc: Record<string, unknown>, s) => ({ ...acc, ...((s as object) || {}) }), {}) as {
    width: number;
    height: number;
    backgroundColor?: string;
  };

const button = (r: ReactTestRenderer, key: string) =>
  r.root.findAll((n) => n.props.testID === `stage-hotspots-${key}` && typeof n.props.onPress === 'function')[0];

beforeEach(() => {
  mockReduced = false;
  jest.mocked(cue).mockClear();
  timingMock.mockClear();
});

describe('StageHotspots', () => {
  it('places one 44 pt-minimum button per part, named for what it opens', () => {
    const r = render(spots());
    const w = button(r, 'window');
    const l = button(r, 'lamp');
    expect(w.props.accessibilityRole).toBe('button');
    expect(w.props.accessibilityLabel).toBe('Open housing');
    expect(l.props.accessibilityLabel).toBe('Open family');
    const rect = (b: typeof w) => flat(b.props.style({ pressed: false }));
    expect(rect(l).width).toBeGreaterThanOrEqual(44);
    expect(rect(l).height).toBeGreaterThanOrEqual(44);
  });

  it('a tap opens the part with the silent press cue (navigation is a routine tap)', () => {
    const onWindow = jest.fn();
    const r = render(spots(onWindow));
    act(() => button(r, 'window').props.onPress());
    expect(onWindow).toHaveBeenCalledTimes(1);
    expect(cue).toHaveBeenCalledWith('press', expect.objectContaining({ key: 'hotspot:window' }));
  });

  it('holding a lit part brightens it on the native driver, once, and lets go', () => {
    const r = render(spots());
    act(() => button(r, 'window').props.onPressIn());
    expect(timingMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: duration.press, useNativeDriver: true }));
    act(() => button(r, 'window').props.onPressOut());
    expect(timingMock).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, useNativeDriver: true }));
    expect(r.root.findAll((n) => n.props.testID === 'stage-hotspots-window-press')).not.toHaveLength(0);
  });

  it('an unlit part does not brighten (light means state); it gets the quiet pressed fill', () => {
    const r = render(spots());
    const lamp = button(r, 'lamp');
    expect(lamp.props.onPressIn).toBeUndefined();
    expect(r.root.findAll((n) => n.props.testID === 'stage-hotspots-lamp-press')).toHaveLength(0);
    expect(flat(lamp.props.style({ pressed: true })).backgroundColor).toBeDefined();
    expect(flat(lamp.props.style({ pressed: false })).backgroundColor).toBeUndefined();
    // A lit part's feedback is its light, not a fill.
    expect(flat(button(r, 'window').props.style({ pressed: true })).backgroundColor).toBeUndefined();
  });

  it('Reduce Motion: the brighten is instant, no timing', () => {
    mockReduced = true;
    const r = render(spots());
    act(() => button(r, 'window').props.onPressIn());
    expect(timingMock).not.toHaveBeenCalled();
  });

  it('the scene element carries the label and one accessibility action per part', () => {
    const onWindow = jest.fn();
    const onLamp = jest.fn();
    const r = render(spots(onWindow, onLamp), 'Room, rented home. Lights: window on, desk off, lamp off');
    const scene = r.root.findAll((n) => n.props.testID === 'stage-hotspots-scene' && typeof n.type === 'string')[0];
    expect(scene.props.accessibilityRole).toBe('image');
    expect(scene.props.accessibilityLabel).toContain('Lights:');
    expect(scene.props.accessibilityActions).toEqual([
      { name: 'window', label: 'Open housing' },
      { name: 'lamp', label: 'Open family' },
    ]);
    act(() => scene.props.onAccessibilityAction({ nativeEvent: { actionName: 'lamp' } }));
    expect(onLamp).toHaveBeenCalledTimes(1);
    expect(onWindow).not.toHaveBeenCalled();
  });

  it('draws no buttons before it knows its size', () => {
    let r: ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<StageHotspots hotspots={spots()} />);
    });
    expect(button(r!, 'window')).toBeUndefined();
  });
});
