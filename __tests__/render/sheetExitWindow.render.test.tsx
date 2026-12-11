/**
 * Stage 2 review B1 / B2 / S1 / S2 / S4: the Sheet's EXIT WINDOW.
 *
 * The old RN Modal unmounted its content in the commit that set
 * `visible={false}`. Sheet keeps the panel mounted for its ~180 ms exit, and
 * jest.setup's Animated mock completes every animation synchronously, so no
 * other suite ever sees that window. This one replaces the driver with one
 * that DEFERS completion until `finishAnimations()` and, like RN 0.81, reports
 * `finished: false` synchronously when a running animation is stopped
 * (`stopAnimation`, or a new animation on the same value).
 *
 * Taps go through `tap()`, which honours `pointerEvents` up the ancestor chain
 * the way RN's hit test does, instead of calling `onPress` directly.
 */
import React, { useState } from 'react';
import { Animated, Pressable, Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Sheet from '@/components/ui/Sheet';
import AlertHost, { ALERT_HANDOFF_SETTLE_MS } from '@/components/ui/AlertHost';
import { scrim } from '@/lib/config/theme';
import { gameAlert } from '@/utils/gameAlert';
import { fakeGameStore, WithGameStore } from './helpers/fakeGameStore';
import AmountInputModal from '@/components/banking/AmountInputModal';

let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => mockReduced;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => {
    const { getThemeColors: themeFor, colors: all } = jest.requireActual('@/lib/config/theme');
    return { theme: themeFor(true), isDark: true, colors: all };
  },
}));

// ── Deferred Animated driver ────────────────────────────────────────────────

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
      // A new animation on a value stops the one already running on it.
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

beforeEach(() => {
  mockReduced = false;
  jest.useFakeTimers();
  pending = [];
  stopFor.clear();
  jest.spyOn(Animated, 'Value').mockImplementation(fakeValue as unknown as () => Animated.Value);
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation(((value: object) => fakeAnim([value])) as unknown as typeof Animated.timing);
  jest
    .spyOn(Animated, 'spring')
    .mockImplementation(((value: object) => fakeAnim([value])) as unknown as typeof Animated.spring);
  jest
    .spyOn(Animated, 'parallel')
    .mockImplementation(((anims: FakeAnim[]) =>
      fakeAnim(anims.flatMap((a) => a.values))) as unknown as typeof Animated.parallel);
  // jest.setup's Animated members are already mocks, so spyOn hands back the
  // same function and its calls would carry over from the previous test.
  (Animated.timing as unknown as jest.Mock).mockClear();
  (Animated.spring as unknown as jest.Mock).mockClear();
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

const flatBg = (style: unknown): unknown => {
  let bg: unknown;
  const walk = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object' && 'backgroundColor' in s) bg = (s as { backgroundColor: unknown }).backgroundColor;
  };
  walk(style);
  return bg;
};

function parts(r: ReactTestRenderer) {
  const modal = r.root.find((n) => isHost(n, 'Modal') && n.props.testID === 'sheet');
  return {
    modal,
    submit: r.root.find((n) => isHost(n, 'Pressable') && n.props.accessibilityLabel === 'Accept loan'),
    scrimPress: modal.find((n) => isHost(n, 'Pressable') && flatBg(n.props.style) === scrim.modal),
    closeX: modal.find((n) => isHost(n, 'Pressable') && n.props.accessibilityLabel === 'Close'),
    panel: modal.find((n) => typeof n.props.onAccessibilityEscape === 'function'),
    dragZone: modal.find((n) => typeof n.props.onPanResponderRelease === 'function'),
  };
}
const sheetMounted = (r: ReactTestRenderer) =>
  r.root.findAll((n) => isHost(n, 'Modal') && n.props.testID === 'sheet').length === 1;

/** A form sheet whose submit closes it, like LoanQuoteModal -> acceptLoan. */
function LoanForm({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <Sheet
      visible={open}
      onClose={() => {
        onClose();
        setOpen(false);
      }}
      title="Loan quote"
      testID="sheet"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Accept loan"
        onPress={() => {
          onAccept();
          setOpen(false);
        }}
      />
    </Sheet>
  );
}

function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

// ── B1: inert while exiting ─────────────────────────────────────────────────

describe('Sheet exit window: inert', () => {
  it('a double tap inside the exit reaches the submit handler once (B1)', () => {
    const onAccept = jest.fn();
    const r = render(<LoanForm onAccept={onAccept} onClose={jest.fn()} />);
    finishAnimations(); // entrance lands

    tap(parts(r).submit);
    expect(onAccept).toHaveBeenCalledTimes(1);
    // The exit is playing: the panel is still mounted, which is the window.
    expect(sheetMounted(r)).toBe(true);
    expect(pending.length).toBeGreaterThan(0);

    tap(parts(r).submit);
    expect(onAccept).toHaveBeenCalledTimes(1);

    finishAnimations();
    expect(sheetMounted(r)).toBe(false);
  });

  it('back, scrim, X, the VoiceOver escape and a swipe are no-ops during the exit (B1)', () => {
    const onClose = jest.fn();
    const r = render(<LoanForm onAccept={jest.fn()} onClose={onClose} />);
    finishAnimations();

    // Close once through the X; the exit starts.
    act(() => {
      parts(r).closeX.props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sheetMounted(r)).toBe(true);

    // Called directly (not through the hit test), so this proves the
    // handlers themselves are guarded, not only the touch layer.
    const p = parts(r);
    act(() => {
      p.modal.props.onRequestClose();
    });
    act(() => {
      p.scrimPress.props.onPress();
    });
    act(() => {
      p.closeX.props.onPress();
    });
    act(() => {
      p.panel.props.onAccessibilityEscape();
    });
    expect(p.dragZone.props.onMoveShouldSetPanResponder({}, { dy: 200, dx: 0 })).toBe(false);
    act(() => {
      p.dragZone.props.onPanResponderRelease({}, { dy: 400, vy: 3 });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ── S1: reopen during the exit ──────────────────────────────────────────────

describe('Sheet exit window: reopen', () => {
  it('a reopen inside the exit shows the sheet (S1)', () => {
    const view = (visible: boolean) => (
      <Sheet visible={visible} onClose={jest.fn()} title="T" testID="sheet">
        <Text>BODY</Text>
      </Sheet>
    );
    const r = render(view(true));
    finishAnimations();
    act(() => r.update(view(false)));
    expect(sheetMounted(r)).toBe(true); // exiting
    act(() => r.update(view(true))); // reopened inside the exit
    finishAnimations();
    expect(sheetMounted(r)).toBe(true);
    expect(JSON.stringify(r.toJSON())).toContain('BODY');
  });
});

// ── N2 / N4 ─────────────────────────────────────────────────────────────────

describe('Sheet exit window: what it paints', () => {
  it('keeps painting the last open content while the parent clears its state (N2)', () => {
    const view = (visible: boolean, account: string) => (
      <Sheet visible={visible} onClose={jest.fn()} title={`Deposit to ${account}`} testID="sheet">
        <Text>{`Max ${account ? '$500' : '$0'}`}</Text>
      </Sheet>
    );
    const r = render(view(true, 'Checking'));
    finishAnimations();
    act(() => r.update(view(false, ''))); // the parent clears the target as it closes
    expect(sheetMounted(r)).toBe(true);
    const text = JSON.stringify(r.toJSON());
    expect(text).toContain('Deposit to Checking');
    expect(text).toContain('Max $500');
    expect(text).not.toContain('Max $0');
  });

  it('a Reduce Motion flip while open does not replay the entrance (N4)', () => {
    const view = () => (
      <Sheet visible onClose={jest.fn()} title="T" testID="sheet">
        <Text>BODY</Text>
      </Sheet>
    );
    const r = render(view());
    finishAnimations();
    const timings = Animated.timing as unknown as jest.Mock;
    timings.mockClear();
    mockReduced = true;
    act(() => r.update(view()));
    mockReduced = false;
    act(() => r.update(view()));
    expect(timings).not.toHaveBeenCalled();
  });
});

// ── S2: swipe close ─────────────────────────────────────────────────────────

describe('Sheet swipe', () => {
  it('a refused swipe close puts the panel back instead of leaving it displaced (S2)', () => {
    const refuse = jest.fn(); // a latched parent: onClose does not close
    const r = render(
      <Sheet visible onClose={refuse} title="T" testID="sheet">
        <Text>BODY</Text>
      </Sheet>,
    );
    finishAnimations();
    const springs = Animated.spring as unknown as jest.Mock;
    springs.mockClear();
    act(() => {
      parts2(r).dragZone.props.onPanResponderRelease({}, { dy: 200, vy: 0 });
    });
    expect(refuse).toHaveBeenCalledTimes(1);
    act(() => {
      jest.runOnlyPendingTimers(); // the next frame
    });
    expect(springs).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 0 }));
  });

  it('an accepted swipe close exits DOWNWARD from the finger, not back up to the travel (S2)', () => {
    const r = render(<LoanForm onAccept={jest.fn()} onClose={jest.fn()} />);
    finishAnimations();
    const timings = Animated.timing as unknown as jest.Mock;
    timings.mockClear();
    act(() => {
      parts(r).dragZone.props.onPanResponderRelease({}, { dy: 200, vy: 0 });
    });
    const targets = timings.mock.calls.map((c) => (c[1] as { toValue: number }).toValue);
    // opacity -> 0, offset -> off-screen (the window height), never SHEET_TRAVEL.
    expect(targets).toContain(0);
    expect(Math.max(...targets)).toBeGreaterThan(200);
    act(() => {
      jest.runOnlyPendingTimers();
    });
    // Closed, so nothing springs the panel back up mid-exit.
    expect((Animated.spring as unknown as jest.Mock).mock.calls).toHaveLength(0);
  });

  it('a must-answer sheet cannot be swiped (dismissible={false})', () => {
    const onClose = jest.fn();
    const r = render(
      <Sheet visible onClose={onClose} title="Decide" dismissible={false} testID="sheet">
        <Text>BODY</Text>
      </Sheet>,
    );
    finishAnimations();
    const zone = r.root.find((n) => typeof n.props.onPanResponderRelease === 'function');
    expect(zone.props.onMoveShouldSetPanResponder({}, { dy: 400, dx: 0 })).toBe(false);
    act(() => {
      zone.props.onPanResponderRelease({}, { dy: 400, vy: 3 });
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(sheetMounted(r)).toBe(true);
  });
});

function parts2(r: ReactTestRenderer) {
  return { dragZone: r.root.find((n) => typeof n.props.onPanResponderRelease === 'function') };
}

// ── B2: alerts raised while closing ─────────────────────────────────────────

describe('Sheet exit window: alerts', () => {
  /** PoliticalApp's embezzle form: a failure alert, then close, in ONE handler. */
  function EmbezzleForm() {
    const [open, setOpen] = useState(true);
    return (
      <Sheet visible={open} onClose={() => setOpen(false)} title="Move funds" testID="sheet">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Accept loan"
          onPress={() => {
            gameAlert('Cannot move that', 'The account is empty.');
            setOpen(false);
          }}
        />
      </Sheet>
    );
  }

  it('an alert raised while closing a sheet is shown by the next host down (B2)', () => {
    const store = fakeGameStore();
    const r = render(
      <WithGameStore store={store}>
        <AlertHost />
        <EmbezzleForm />
      </WithGameStore>,
    );
    finishAnimations();
    const hosts = () => r.root.findAllByType(AlertHost);
    expect(hosts()).toHaveLength(2); // the root host + the sheet's nested one

    tap(parts(r).submit);
    // The closing sheet unregisters its host at the closing commit.
    expect(sheetMounted(r)).toBe(true);
    expect(hosts()).toHaveLength(1);

    finishAnimations(); // the sheet's exit lands and its Modal goes away
    act(() => {
      jest.advanceTimersByTime(ALERT_HANDOFF_SETTLE_MS + 1);
    });
    const rootHost = hosts()[0];
    const shown = rootHost.findAll((n) => isHost(n, 'Text')).map((n) => [].concat(n.props.children ?? []).join(''));
    expect(shown).toContain('Cannot move that');
    act(() => r.unmount());
  });

  it('the real AmountInputModal: one confirm per double tap, and its close-time alert reaches the root host', () => {
    // PoliticalApp's "Divert campaign funds" wiring, verbatim in shape.
    const embezzle = jest.fn(() => ({ success: false, message: 'Auditors froze the account.' }));
    function Divert() {
      const [open, setOpen] = useState(true);
      return (
        <AmountInputModal
          visible={open}
          title="Divert campaign funds"
          confirmLabel="Move it"
          maxAmount={100_000}
          presets={[5_000]}
          darkMode
          onClose={() => setOpen(false)}
          onConfirm={() => {
            const result = embezzle();
            gameAlert(result.success ? 'Funds moved' : 'Cannot move that', result.message);
            setOpen(false);
          }}
        />
      );
    }
    const r = render(
      <WithGameStore store={fakeGameStore()}>
        <AlertHost />
        <Divert />
      </WithGameStore>,
    );
    finishAnimations();
    const byLabel = (label: string) =>
      r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
    tap(byLabel('Use $5,000'));
    const confirm = byLabel('Move it $5,000');
    tap(confirm);
    tap(confirm); // the second tap of a double tap, inside the exit
    expect(embezzle).toHaveBeenCalledTimes(1);

    finishAnimations();
    act(() => {
      jest.advanceTimersByTime(ALERT_HANDOFF_SETTLE_MS + 1);
    });
    const hosts = r.root.findAllByType(AlertHost);
    expect(hosts).toHaveLength(1);
    const shown = hosts[0].findAll((n) => isHost(n, 'Text')).map((n) => [].concat(n.props.children ?? []).join(''));
    expect(shown).toContain('Cannot move that');
    act(() => r.unmount());
  });
});
