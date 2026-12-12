/**
 * Stage 8: the two stage props the big moments need on the shared moment frame.
 *
 * - `figures`: people standing on the stage art (the couple on the plinth, the
 *   newborn). Drawn above the art, decorative (the title names them).
 * - `silhouette`: the art starts as its own dark shape and lights to colour at
 *   the light-up (S2 M8 "watch it light up"). Reduce Motion shows it lit; a
 *   tap before the land settles it lit; tones without a light-up never veil.
 */
import React from 'react';
import { Animated, Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import MilestoneSheet, { type MilestoneSheetProps } from '@/components/stage/MilestoneSheet';
import { momentTimeline, SILHOUETTE } from '@/components/stage/MomentSheet';
import { duration } from '@/lib/config/motion';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { resetCueHistory } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

const reducedMock = useReducedMotion as jest.Mock;

const mounted: ReactTestRenderer[] = [];
function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  mounted.push(r);
  return r;
}
function hostById(r: ReactTestRenderer, id: string): ReactTestInstance[] {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
}
function hiddenFromA11y(node: ReactTestInstance): boolean {
  for (let n: ReactTestInstance | null = node; n; n = n.parent) {
    if (n.props?.accessibilityElementsHidden === true) return true;
    if (n.props?.importantForAccessibility === 'no-hide-descendants') return true;
  }
  return false;
}
function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}
type MockValue = {
  setValue: jest.Mock;
};
const timingMock = Animated.timing as unknown as jest.Mock;
/** Flatten a style prop by hand (the RN mock's `StyleSheet.flatten` is a stub). */
function flat(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
/**
 * The veil's current target: the Animated mock holds no value, so read the
 * last thing written to it, a `setValue` or a `timing` toward a value, in call
 * order (the mocked `timing` completes at once).
 */
function veilOpacity(r: ReactTestRenderer): number {
  const [node] = hostById(r, 'milestone-wed-silhouette');
  const v = flat(node.props.style).opacity as MockValue | undefined;
  if (!v || typeof v.setValue !== 'function') throw new Error('no animated opacity on the silhouette');
  const writes: { order: number; value: number }[] = [];
  v.setValue.mock.calls.forEach((call, i) => {
    writes.push({ order: v.setValue.mock.invocationCallOrder[i], value: call[0] as number });
  });
  timingMock.mock.calls.forEach((call, i) => {
    if (call[0] === v) writes.push({ order: timingMock.mock.invocationCallOrder[i], value: (call[1] as { toValue: number }).toValue });
  });
  writes.sort((a, b) => a.order - b.order);
  if (writes.length === 0) throw new Error('nothing written to the veil');
  return writes[writes.length - 1].value;
}

const art = studioNightArt.plinthWide;

function sheet(props: Partial<MilestoneSheetProps> = {}) {
  return (
    <MilestoneSheet
      id="wed"
      visible
      interrupt={false}
      onClose={jest.fn()}
      asset={art.base}
      title="You married Alex"
      {...props}
    />
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetCueHistory();
  reducedMock.mockReturnValue(false);
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('figures on the stage', () => {
  it('draws them above the art and hides them from screen readers', () => {
    const r = render(sheet({ figures: <Text testID="couple">A and B</Text> }));
    const [layer] = hostById(r, 'milestone-wed-figures');
    expect(layer).toBeDefined();
    expect(layer.props.pointerEvents).toBe('none');
    const couple = r.root.find((n) => n.props.testID === 'couple' && typeof n.type === 'string');
    expect(hiddenFromA11y(couple)).toBe(true);
    // The title still names the moment for VoiceOver.
    expect(hostById(r, 'milestone-wed-title')[0].props.children).toBe('You married Alex');
  });

  it('renders no figure layer when there are none', () => {
    const r = render(sheet());
    expect(hostById(r, 'milestone-wed-figures')).toHaveLength(0);
  });
});

describe('silhouette to lit', () => {
  it('starts as a dark shape and lights at the light-up', () => {
    const r = render(sheet({ silhouette: true }));
    const [veil] = hostById(r, 'milestone-wed-silhouette');
    expect(flat(veil.props.style).tintColor).toBe(SILHOUETTE);
    expect(hiddenFromA11y(veil)).toBe(true);
    expect(veilOpacity(r)).toBe(1);
    const { lightAt } = momentTimeline('celebrate');
    advance((lightAt ?? 0) - 1);
    expect(veilOpacity(r)).toBe(1);
    advance(1 + duration.reveal + 50);
    expect(veilOpacity(r)).toBe(0);
  });

  it('shows the art lit at once under Reduce Motion', () => {
    reducedMock.mockReturnValue(true);
    const r = render(sheet({ silhouette: true }));
    expect(veilOpacity(r)).toBe(0);
  });

  it('a tap before the land settles it lit', () => {
    const onClose = jest.fn();
    const r = render(sheet({ silhouette: true, onClose }));
    expect(veilOpacity(r)).toBe(1);
    const [primary] = hostById(r, 'milestone-wed-primary');
    act(() => {
      primary.props.onPress();
    });
    advance(duration.reveal + 50);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(veilOpacity(r)).toBe(0);
  });

  it('never veils a tone without a light-up', () => {
    const r = render(sheet({ silhouette: true, tone: 'solemn' }));
    expect(hostById(r, 'milestone-wed-silhouette')).toHaveLength(0);
  });

  it('draws no veil unless asked', () => {
    const r = render(sheet());
    expect(hostById(r, 'milestone-wed-silhouette')).toHaveLength(0);
  });
});
