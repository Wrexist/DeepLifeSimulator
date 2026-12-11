/**
 * Stage 4 S4B: the moment sheets' EXIT WINDOW (the sheetExitWindow approach).
 *
 * jest.setup's Animated mock completes every animation synchronously, so the
 * Sheet's ~180 ms exit is 0 ms elsewhere. This suite defers completion until
 * `finishAnimations()` (the driver from `sheetExitWindow.render.test.tsx`) and
 * taps through `tap()`, which honours `pointerEvents` up the ancestor chain
 * like RN's hit test. It proves a double tap on the moment's primary while the
 * sheet closes reaches the handler once, through BOTH guards: the Sheet's
 * inert exit and the frame's own per-open latch (the exit paints the last
 * open footer, whose handler must not fire again). A reopen inside the exit
 * re-arms the primary.
 */
import React, { useState } from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { resetCueHistory } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => false;
  return { __esModule: true, useReducedMotion: fn, default: fn };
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

// ── Deferred Animated driver (as in sheetExitWindow) ────────────────────────

type EndCallback = (r: { finished: boolean }) => void;
interface FakeAnim {
  values: object[];
  start: (cb?: EndCallback) => void;
  stop: () => void;
}

const stopFor = new Map<object, () => void>();
let pending: (() => void)[] = [];

function fakeAnim(values: object[]): FakeAnim {
  let done = false;
  let onEnd: EndCallback | undefined;
  const end = (finished: boolean) => {
    if (done) return;
    done = true;
    values.forEach((v) => {
      if (stopFor.get(v) === stopMe) stopFor.delete(v);
    });
    onEnd?.({ finished });
  };
  const stopMe = () => end(false);
  return {
    values,
    start: (cb) => {
      onEnd = cb;
      values.forEach((v) => stopFor.get(v)?.());
      values.forEach((v) => stopFor.set(v, stopMe));
      pending.push(() => end(true));
    },
    stop: stopMe,
  };
}

function fakeValue(): object {
  const v: Record<string, unknown> = {
    setValue: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    removeAllListeners: jest.fn(),
    interpolate: jest.fn(() => 0),
  };
  v.stopAnimation = jest.fn(() => stopFor.get(v)?.());
  return v;
}

function finishAnimations() {
  act(() => {
    const run = pending;
    pending = [];
    run.forEach((f) => f());
  });
}

const group = ((anims: FakeAnim[]) => fakeAnim(anims.flatMap((a) => a.values))) as unknown;

beforeEach(() => {
  jest.useFakeTimers();
  resetCueHistory();
  pending = [];
  stopFor.clear();
  jest.spyOn(Animated, 'Value').mockImplementation(fakeValue as unknown as () => Animated.Value);
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation(((value: object) => fakeAnim([value])) as unknown as typeof Animated.timing);
  jest
    .spyOn(Animated, 'spring')
    .mockImplementation(((value: object) => fakeAnim([value])) as unknown as typeof Animated.spring);
  jest.spyOn(Animated, 'parallel').mockImplementation(group as typeof Animated.parallel);
  jest.spyOn(Animated, 'sequence').mockImplementation(group as typeof Animated.sequence);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

// ── Helpers ─────────────────────────────────────────────────────────────────

const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;

/** RN's hit test: no touch reaches a node under `pointerEvents` none / box-only. */
function tap(node: ReactTestInstance) {
  for (let n: ReactTestInstance | null = node; n; n = n.parent) {
    const pe = n.props?.pointerEvents;
    if (pe === 'none') return;
    if (n !== node && pe === 'box-only') return;
  }
  act(() => {
    node.props.onPress();
  });
}

function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

const primary = (r: ReactTestRenderer, id: string) =>
  r.root.find((n) => isHost(n, 'Pressable') && n.props.testID === `${id}-primary`);
const mountedModal = (r: ReactTestRenderer) => r.root.findAll((n) => isHost(n, 'Modal')).length === 1;

/** A moment whose primary closes it, the way every caller will wire it. */
function Celebration({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <MilestoneSheet
      id="promo"
      visible={open}
      interrupt={false}
      onClose={() => {
        onClose();
        setOpen(false);
      }}
      asset={studioNightArt.laptop.base}
      title="Senior Analyst"
      number={{ value: 2000, from: 1450 }}
    />
  );
}

function Purchase({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <AcquireSheet
      visible={open}
      onDone={() => {
        onDone();
        setOpen(false);
      }}
      asset={studioNightArt.laptop.base}
      title="It's yours"
      cash={{ before: 5000, after: 3800 }}
    />
  );
}

describe('moment sheets: the exit window', () => {
  it('MilestoneSheet: a double tap while the sheet exits reaches onClose once', () => {
    const onClose = jest.fn();
    const r = render(<Celebration onClose={onClose} />);
    finishAnimations();
    tap(primary(r, 'milestone-promo'));
    expect(onClose).toHaveBeenCalledTimes(1);
    // The exit is playing: still mounted, which is the window.
    expect(mountedModal(r)).toBe(true);
    expect(pending.length).toBeGreaterThan(0);
    tap(primary(r, 'milestone-promo'));
    // Past the hit test too: the handler painted by the exit is latched.
    act(() => {
      primary(r, 'milestone-promo').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    finishAnimations();
    expect(mountedModal(r)).toBe(false);
  });

  it('AcquireSheet: a double tap while the sheet exits reaches onDone once', () => {
    const onDone = jest.fn();
    const r = render(<Purchase onDone={onDone} />);
    finishAnimations();
    tap(primary(r, 'acquire-sheet'));
    tap(primary(r, 'acquire-sheet'));
    act(() => {
      primary(r, 'acquire-sheet').props.onPress();
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    finishAnimations();
    expect(mountedModal(r)).toBe(false);
  });

  it('a reopen inside the exit re-arms the primary', () => {
    const onClose = jest.fn();
    const view = (visible: boolean) => (
      <MilestoneSheet id="m" visible={visible} interrupt={false} onClose={onClose} asset={studioNightArt.laptop.base} title="T" />
    );
    const r = render(view(true));
    finishAnimations();
    tap(primary(r, 'milestone-m'));
    act(() => r.update(view(false)));
    expect(mountedModal(r)).toBe(true); // exiting
    act(() => r.update(view(true))); // reopened inside the exit
    finishAnimations();
    tap(primary(r, 'milestone-m'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
