/**
 * Stage 4 S4B: MilestoneSheet (three tones) and AcquireSheet, on the shared
 * MomentSheet frame (SYSTEM §4.1, audit/S2.md §6 M-kit, audit/S3.md §1.3).
 *
 * Covered: each tone renders; the title is a header and the decorative art is
 * hidden; the primary calls its handler once (also on a same-batch double
 * tap); the moment cue fires once per open, at the land, and again only on a
 * re-open; the timeline (masks light / count / land) per mode; the solemn
 * regions go dark one by one; the decision choice fires `select` and lights
 * the ring; the queue slot is claimed only while visible; Reduce Motion lands
 * on the end state at once with the cue still firing; nothing loops.
 *
 * The exit window (a double tap while the Sheet closes) is in
 * `momentSheetExit.render.test.tsx`, on the deferred Animated driver.
 */
import React from 'react';
import { Animated, Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import MilestoneSheet, { MILESTONE_HUE, type MilestoneSheetProps } from '@/components/stage/MilestoneSheet';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { MOMENT_COUNT_DURATION, MOMENT_COUNT_TICKS, momentTimeline } from '@/components/stage/MomentSheet';
import { duration, MOTES } from '@/lib/config/motion';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import {
  HANDOFF_SETTLE_MS,
  INTERRUPTION_PRIORITY,
  InterruptionProvider,
  useInterruptionSlot,
  useInterruptionState,
} from '@/contexts/InterruptionContext';
import { elevation } from '@/lib/config/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';
import { resetCueHistory } from '@/utils/cue';
import { isCelebrationOnScreen } from '@/utils/celebrationGate';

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
const mockHaptic = jest.mocked(haptic);
const mockPlaySound = jest.mocked(soundManager.playSound);
const loopMock = Animated.loop as unknown as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;

const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;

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

function byId(r: ReactTestRenderer, id: string): ReactTestInstance {
  return r.root.find((n) => typeof n.type === 'string' && n.props.testID === id);
}
function hasId(r: ReactTestRenderer, id: string): boolean {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id).length > 0;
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
const sounds = (id: string) => mockPlaySound.mock.calls.filter(([s]) => s === id).length;
/** The GlowMask lit layers (tinted Images) currently at full opacity target, by part. */
function maskParts(r: ReactTestRenderer, sheetId: string): GlowMaskPart[] {
  const stage = r.root.find((n) => n.props.testID === `${sheetId}-art` && n.props.masks !== undefined);
  return stage.props.masks as GlowMaskPart[];
}

const art = studioNightArt.room;
const MASKS: GlowMaskPart[] = [
  { part: 'window', source: art.masks.window, active: true },
  { part: 'lamp', source: art.masks.lamp, active: true },
  { part: 'screen', source: art.masks.screen, active: false },
];

function milestone(props: Partial<MilestoneSheetProps> = {}) {
  return (
    <MilestoneSheet
      id="birth"
      visible
      onClose={jest.fn()}
      asset={art.base}
      masks={MASKS}
      kicker="A NEW ARRIVAL"
      number={{ value: 1, from: 0, format: (n) => `#${Math.round(n)}`, label: 'CHILD' }}
      title="Maya"
      accentLine="Born at St. Mary's, week 12"
      stats={[
        { label: 'Children', value: '1' },
        { label: 'Age', value: '29' },
        { label: 'Weeks together', value: '140' },
      ]}
      interrupt={false}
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
  // Unmount, so the module-level celebration gate starts each test closed.
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------
// Render + a11y
// ---------------------------------------------------------------------------

describe('MilestoneSheet renders each tone', () => {
  it.each(['celebrate', 'solemn', 'decision'] as const)('%s: content, e4 panel, header title, hidden art', (tone) => {
    const r = render(
      milestone({
        tone,
        choices: tone === 'decision' ? [{ id: 'a', label: 'Maya' }, { id: 'b', label: 'Leo' }] : undefined,
      }),
    );
    const modal = r.root.find((n) => isHost(n, 'Modal'));
    expect(modal.props.testID).toBe('milestone-birth');
    const title = byId(r, 'milestone-birth-title');
    expect(title.props.accessibilityRole).toBe('header');
    expect(title.props.children).toBe('Maya');
    expect(hiddenFromA11y(title)).toBe(false);
    // The art is decorative: no label, hidden from screen readers.
    const stage = byId(r, 'milestone-birth-art');
    const images = stage.findAll((n) => isHost(n, 'Image'));
    expect(images.length).toBeGreaterThan(0);
    images.forEach((img) => expect(hiddenFromA11y(img)).toBe(true));
    // The breath glow and the decision ring are decoration too.
    if (tone === 'celebrate') expect(hiddenFromA11y(byId(r, 'milestone-birth-breath'))).toBe(true);
    if (tone === 'decision') expect(hiddenFromA11y(byId(r, 'milestone-birth-ring'))).toBe(true);
    // The number block is one element whose label is the FINAL value.
    // ...from frame 0, before the count has run.
    expect(byId(r, 'milestone-birth-number').props.accessibilityLabel).toBe('CHILD, #1');
    // The e4 celebration panel.
    const panel = modal.find((n) => typeof n.props.onAccessibilityEscape !== 'undefined' || n.props.accessibilityViewIsModal === true);
    const bg = ([] as unknown[]).concat(panel.props.style).flat(3).find((s) => s && typeof s === 'object' && 'backgroundColor' in (s as object)) as { backgroundColor: string };
    expect(bg.backgroundColor).toBe(elevation.e4.fill);
    // Three stats, each one readable element.
    const stats = byId(r, 'milestone-birth-stats').findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'text');
    expect(stats).toHaveLength(3);
    expect(stats[0].props.accessibilityLabel).toBe('Children 1');
  });

  it('labels the object when it is content', () => {
    const r = render(milestone({ assetLabel: 'A crib by the window' }));
    const labelled = byId(r, 'milestone-birth-art').find((n) => n.props.accessibilityLabel === 'A crib by the window' && typeof n.type === 'string');
    expect(labelled.props.accessibilityRole).toBe('image');
  });

  it('defaults the hue and CTA per tone', () => {
    const r = render(milestone({ tone: 'solemn' }));
    expect(r.root.find((n) => n.props.testID === 'milestone-birth-art' && n.props.hue !== undefined).props.hue).toBe(MILESTONE_HUE.solemn);
    expect(byId(r, 'milestone-birth-primary').props.accessibilityLabel).toBe('Continue');
  });

  it('caps the stats at three', () => {
    const r = render(
      milestone({
        stats: [1, 2, 3, 4].map((i) => ({ label: `S${i}`, value: String(i) })),
      }),
    );
    expect(byId(r, 'milestone-birth-stats').findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'text')).toHaveLength(3);
  });
});

describe('AcquireSheet renders', () => {
  it('title header, the cash number, Done, hidden art', () => {
    const r = render(
      <AcquireSheet
        visible
        onDone={jest.fn()}
        asset={studioNightArt.laptop.base}
        masks={[{ part: 'screen', source: studioNightArt.laptop.masks.screen, active: true }]}
        kicker="NEW GEAR"
        title="It's yours"
        cash={{ before: 5000, after: 3800 }}
        stats={[{ label: 'Price', value: '$1,200' }]}
      />,
    );
    expect(byId(r, 'acquire-sheet-title').props.accessibilityRole).toBe('header');
    expect(byId(r, 'acquire-sheet-number').props.accessibilityLabel).toContain('$3,800');
    expect(byId(r, 'acquire-sheet-primary').props.accessibilityLabel).toBe('Done');
    byId(r, 'acquire-sheet-art')
      .findAll((n) => isHost(n, 'Image'))
      .forEach((img) => expect(hiddenFromA11y(img)).toBe(true));
  });
});

// ---------------------------------------------------------------------------
// Primary action + cue once per open
// ---------------------------------------------------------------------------

describe('the primary action', () => {
  it('calls its handler once, even on a same-batch double tap', () => {
    const onClose = jest.fn();
    const r = render(milestone({ onClose }));
    const press = byId(r, 'milestone-birth-primary').props.onPress as () => void;
    act(() => {
      press();
      press();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a tap before the land jumps to the end state and still fires the cue once', () => {
    const onClose = jest.fn();
    const r = render(milestone({ onClose }));
    expect(sounds('level_up')).toBe(0);
    act(() => {
      byId(r, 'milestone-birth-primary').props.onPress();
    });
    expect(sounds('level_up')).toBe(1);
    advance(5000);
    expect(sounds('level_up')).toBe(1);
  });

  it('AcquireSheet Done calls onDone once', () => {
    const onDone = jest.fn();
    const r = render(<AcquireSheet visible onDone={onDone} asset={studioNightArt.laptop.base} title="It's yours" />);
    const press = byId(r, 'acquire-sheet-primary').props.onPress as () => void;
    act(() => {
      press();
      press();
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('the decision primary waits for a choice, then fires the commit cue', () => {
    const onClose = jest.fn();
    const onSelect = jest.fn();
    const ui = (selectedId: string | null) =>
      milestone({
        tone: 'decision',
        onClose,
        onSelect,
        selectedId,
        commitCue: 'confirm',
        choices: [{ id: 'a', label: 'Maya' }, { id: 'b', label: 'Leo', detail: 'Age 19' }],
      });
    const r = render(ui(null));
    expect(byId(r, 'milestone-birth-primary').props.accessibilityState.disabled).toBe(true);
    act(() => {
      byId(r, 'milestone-birth-choice-b').props.onPress();
    });
    expect(onSelect).toHaveBeenCalledWith('b');
    expect(mockHaptic.selection).toHaveBeenCalledTimes(1);
    act(() => r.update(ui('b')));
    expect(byId(r, 'milestone-birth-choice-b').props.accessibilityState.selected).toBe(true);
    act(() => {
      byId(r, 'milestone-birth-primary').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sounds('button_click')).toBe(1); // `confirm`, the commit cue
  });
});

describe('the moment cue fires once per open, at the land', () => {
  it('celebrate: levelUp at the land, never before, never twice', () => {
    const r = render(milestone());
    const t = momentTimeline('celebrate');
    advance(t.landAt - 1);
    expect(sounds('level_up')).toBe(0);
    advance(1);
    expect(sounds('level_up')).toBe(1);
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    // A re-render while open does not repeat it.
    act(() => r.update(milestone({ title: 'Maya Rose' })));
    advance(5000);
    expect(sounds('level_up')).toBe(1);
  });

  it('a re-open fires it again (once)', () => {
    const r = render(milestone());
    advance(5000);
    act(() => r.update(milestone({ visible: false })));
    advance(5000);
    act(() => r.update(milestone({ visible: true })));
    advance(5000);
    expect(sounds('level_up')).toBe(2);
  });

  it('celebrate with cue="moneyIn" passes the thresholds through', () => {
    render(milestone({ cue: 'moneyIn', cueOptions: { amount: 1, netWorth: 1_000_000 } }));
    advance(5000);
    // Under 1% of net worth and not player-initiated: the table's silence.
    expect(sounds('money')).toBe(0);
    expect(mockHaptic.success).not.toHaveBeenCalled();
  });

  it('solemn: the heavy haptic once, no sound', () => {
    render(milestone({ tone: 'solemn' }));
    advance(5000);
    expect(mockHaptic.heavy).toHaveBeenCalledTimes(1);
    expect(mockPlaySound).not.toHaveBeenCalled();
  });

  it('decision: no cue at the open', () => {
    render(milestone({ tone: 'decision', choices: [{ id: 'a', label: 'A' }] }));
    advance(5000);
    expect(mockPlaySound).not.toHaveBeenCalled();
    expect(mockHaptic.success).not.toHaveBeenCalled();
    expect(mockHaptic.heavy).not.toHaveBeenCalled();
  });

  it('acquire: purchase (success + success) when the glow lands', () => {
    render(<AcquireSheet visible onDone={jest.fn()} asset={studioNightArt.laptop.base} title="It's yours" />);
    const t = momentTimeline('acquire');
    advance(t.landAt - 1);
    expect(sounds('success')).toBe(0);
    advance(1);
    expect(sounds('success')).toBe(1);
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    expect(mockHaptic.medium).not.toHaveBeenCalled(); // no moneyOut on top
  });
});

// ---------------------------------------------------------------------------
// Timelines
// ---------------------------------------------------------------------------

describe('timelines', () => {
  it('celebrate: masks light at lightAt; the number counts from `from` to the value', () => {
    const r = render(milestone());
    const t = momentTimeline('celebrate');
    expect(maskParts(r, 'milestone-birth').every((m) => !m.active)).toBe(true);
    const numberBefore = r.root.find((n) => n.props.testID === 'milestone-birth-number' && n.props.countUp !== undefined);
    expect(numberBefore.props.value).toBe(0);
    expect(numberBefore.props.countUp).toBe(true);
    advance(t.lightAt ?? 0);
    // Only the parts the caller lit come on.
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([true, true, false]);
    const numberAfter = r.root.find((n) => n.props.testID === 'milestone-birth-number' && n.props.countUp !== undefined);
    expect(numberAfter.props.value).toBe(1);
    expect(numberAfter.props.from).toBe(0);
  });

  it('S2 spec timing: the count runs 700 ms (duration.celebrate) and celebrate lands at 1100', () => {
    const c = momentTimeline('celebrate');
    expect(MOMENT_COUNT_DURATION).toBe(duration.celebrate);
    expect(c.countAt).toBe(400);
    expect(c.countDuration).toBe(700);
    expect(c.landAt).toBe(1100);
    const a = momentTimeline('acquire');
    // Acquire keeps its cue at the glow land (S3) and S3's shorter count-down:
    // a purchase confirms, it does not celebrate.
    expect(a.landAt).toBe(880);
    expect(a.countAt).toBe(880);
    expect(a.countDuration).toBe(duration.reveal);
  });

  it('the 700 ms count duration reaches NumberHero and its count animation', () => {
    const r = render(milestone({ number: { value: 2000, from: 1450 } }));
    const t = momentTimeline('celebrate');
    const num = () => r.root.find((n) => n.props.testID === 'milestone-birth-number' && n.props.countUp !== undefined);
    expect(num().props.countDuration).toBe(duration.celebrate);
    timingMock.mockClear();
    advance(t.countAt ?? 0);
    const count = timingMock.mock.calls.find(([, cfg]) => cfg.toValue === 2000);
    expect(count?.[1]).toMatchObject({ duration: duration.celebrate, useNativeDriver: false });
  });

  it('acquire: the cash count-down runs over duration.reveal (S3), not the celebration count', () => {
    const r = render(
      <AcquireSheet visible onDone={jest.fn()} asset={studioNightArt.laptop.base} title="It's yours" cash={{ before: 5000, after: 3800 }} />,
    );
    const t = momentTimeline('acquire');
    timingMock.mockClear();
    advance(t.countAt ?? 0);
    const count = timingMock.mock.calls.find(([, cfg]) => cfg.toValue === 3800);
    expect(count?.[1]).toMatchObject({ duration: duration.reveal });
    expect(r.root.findAll((n) => n.props.countDuration === duration.reveal).length).toBeGreaterThan(0);
  });

  it('celebrate: the motes run the 900 ms burst, starting at the land', () => {
    const r = render(milestone({ motes: true }));
    const t = momentTimeline('celebrate');
    advance(t.landAt - 1);
    expect(r.root.findAll((n) => n.props.duration === MOTES.durationMs && n.props.play === true)).toHaveLength(0);
    advance(1);
    const burst = r.root.findAll((n) => n.props.duration === MOTES.durationMs && n.props.play === true);
    expect(burst.length).toBeGreaterThan(0);
    expect(burst[0].props.count).toBe(MOTES.count);
    // Every flake's timing ends inside the burst.
    const flakeTimings = timingMock.mock.calls
      .map(([, cfg]) => cfg)
      .filter((cfg) => cfg.toValue === 1 && cfg.useNativeDriver === true && typeof cfg.delay === 'number' && cfg.delay + cfg.duration === MOTES.durationMs);
    expect(flakeTimings.length).toBe(MOTES.count);
  });

  it('celebrate: money count ticks are spread across the 700 ms count', () => {
    render(milestone({ number: { value: 2000, from: 1450, ticks: true } }));
    const t = momentTimeline('celebrate');
    advance((t.countAt ?? 0) + (t.countDuration * (MOMENT_COUNT_TICKS - 1)) / MOMENT_COUNT_TICKS - 1);
    expect(mockHaptic.light).toHaveBeenCalledTimes(MOMENT_COUNT_TICKS - 1);
    advance(1);
    expect(mockHaptic.light).toHaveBeenCalledTimes(MOMENT_COUNT_TICKS);
  });

  it('celebrate: money counts tick light haptics across the count', () => {
    render(milestone({ number: { value: 2000, from: 1450, ticks: true } }));
    advance(5000);
    expect(mockHaptic.light).toHaveBeenCalledTimes(MOMENT_COUNT_TICKS);
  });

  it('solemn: lit regions go dark one by one after the fade', () => {
    const r = render(milestone({ tone: 'solemn' }));
    const t = momentTimeline('solemn');
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([true, true, false]);
    advance(t.landAt);
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([false, true, false]);
    advance(t.offEvery ?? 0);
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([false, false, false]);
    // Settled number: no count.
    expect(r.root.find((n) => n.props.testID === 'milestone-birth-number' && n.props.countUp !== undefined).props.countUp).toBe(false);
  });

  it('acquire: lights, then the cash counts down after the glow lands', () => {
    const r = render(
      <AcquireSheet
        visible
        onDone={jest.fn()}
        asset={studioNightArt.laptop.base}
        masks={[{ part: 'screen', source: studioNightArt.laptop.masks.screen, active: true }]}
        title="It's yours"
        cash={{ before: 5000, after: 3800 }}
      />,
    );
    const t = momentTimeline('acquire');
    const num = () => r.root.find((n) => n.props.testID === 'acquire-sheet-number' && n.props.countUp !== undefined);
    expect(maskParts(r, 'acquire-sheet')[0].active).toBe(false);
    advance(t.lightAt ?? 0);
    expect(maskParts(r, 'acquire-sheet')[0].active).toBe(true);
    expect(num().props.value).toBe(5000);
    advance(t.landAt - (t.lightAt ?? 0));
    expect(num().props.value).toBe(3800);
    expect(num().props.from).toBe(5000);
  });

  it('decision: the chosen option lights its ring over `reveal`', () => {
    const r = render(milestone({ tone: 'decision', selectedId: 'a', choices: [{ id: 'a', label: 'A' }] }));
    const ringTiming = timingMock.mock.calls.find(([, cfg]) => cfg.toValue === 1 && cfg.duration === 400);
    expect(ringTiming).toBeDefined();
    expect(hiddenFromA11y(byId(r, 'milestone-birth-ring'))).toBe(true);
  });

  it('every timing runs on the native driver, and nothing loops', () => {
    render(milestone({ motes: true, number: { value: 2000, from: 1450 } }));
    advance(5000);
    // NumberHero's count is the one sanctioned JS-driven timing; every other
    // timing the sheet (and its Sheet, Button, HeroStage) starts is native.
    // Pin it to the count itself, so an unrelated JS timing cannot pass here.
    const nonNative = timingMock.mock.calls.filter(([, cfg]) => cfg.useNativeDriver !== true);
    expect(nonNative).toHaveLength(1);
    expect(nonNative[0][1].toValue).toBe(2000);
    // HeroStage's idle drift is its own ambient-gated loop; the sheet adds none.
    expect(loopMock.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('holds the celebration gate while shown', () => {
    const r = render(milestone());
    expect(isCelebrationOnScreen()).toBe(true);
    act(() => r.update(milestone({ visible: false })));
    expect(isCelebrationOnScreen()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Reduce Motion
// ---------------------------------------------------------------------------

describe('Reduce Motion', () => {
  beforeEach(() => reducedMock.mockReturnValue(true));

  it('celebrate: the end state at once (lit, settled), the cue still fires, no motes or breath', () => {
    const r = render(milestone({ motes: true }));
    expect(sounds('level_up')).toBe(1);
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([true, true, false]);
    const num = r.root.find((n) => n.props.testID === 'milestone-birth-number' && n.props.countUp !== undefined);
    expect(num.props.value).toBe(1);
    expect(num.props.countUp).toBe(false);
    expect(hasId(r, 'milestone-birth-breath')).toBe(false);
    // No stage transform: the stage wrapper carries no animated style.
    expect(byId(r, 'milestone-birth-stage').props.style).toBeNull();
    expect(loopMock).not.toHaveBeenCalled();
    advance(5000);
    expect(sounds('level_up')).toBe(1);
  });

  it('solemn: the regions are already dark; the haptic fires once', () => {
    const r = render(milestone({ tone: 'solemn' }));
    expect(maskParts(r, 'milestone-birth').map((m) => m.active)).toEqual([false, false, false]);
    expect(mockHaptic.heavy).toHaveBeenCalledTimes(1);
  });

  it('acquire: the cash shows the final value with no count', () => {
    const r = render(
      <AcquireSheet visible onDone={jest.fn()} asset={studioNightArt.laptop.base} title="It's yours" cash={{ before: 5000, after: 3800 }} />,
    );
    const num = r.root.find((n) => n.props.testID === 'acquire-sheet-number' && n.props.countUp !== undefined);
    expect(num.props.value).toBe(3800);
    expect(num.props.countUp).toBe(false);
    expect(sounds('success')).toBe(1);
  });

  it('no ticks under Reduce Motion', () => {
    render(milestone({ number: { value: 2000, from: 1450, ticks: true } }));
    advance(5000);
    expect(mockHaptic.light).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// The interruption queue
// ---------------------------------------------------------------------------

function ActiveProbe() {
  const { activeId } = useInterruptionState();
  return <Text testID="probe">{activeId ?? 'none'}</Text>;
}
function Blocker({ wants }: { wants: boolean }) {
  useInterruptionSlot('death', INTERRUPTION_PRIORITY.DEATH, wants, { countsTowardBudget: false });
  return null;
}
const probe = (r: ReactTestRenderer) => byId(r, 'probe').props.children;
const sheetOpen = (r: ReactTestRenderer) => r.root.findAll((n) => isHost(n, 'Modal')).length > 0;

describe('the LIFE_MILESTONE slot', () => {
  const harness = (visible: boolean, death = false) => (
    <InterruptionProvider>
      <Blocker wants={death} />
      <MilestoneSheet
        id="birth"
        visible={visible}
        onClose={jest.fn()}
        asset={art.base}
        title="Maya"
      />
      <ActiveProbe />
    </InterruptionProvider>
  );

  it('is claimed only while visible', () => {
    const r = render(harness(false));
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(false);

    act(() => r.update(harness(true)));
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('birth');
    expect(sheetOpen(r)).toBe(true);

    act(() => r.update(harness(false)));
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('none');
  });

  it('waits behind a higher claim and shows once it is gone', () => {
    const r = render(harness(true, true));
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('death');
    expect(sheetOpen(r)).toBe(false);
    expect(sounds('level_up')).toBe(0);

    act(() => r.update(harness(true, false)));
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('birth');
    expect(sheetOpen(r)).toBe(true);
  });

  it('interrupt={false}: shows on visible alone and claims nothing', () => {
    const ui = (
      <InterruptionProvider>
        <MilestoneSheet id="promo" visible interrupt={false} onClose={jest.fn()} asset={art.base} title="Senior Analyst" />
        <ActiveProbe />
      </InterruptionProvider>
    );
    const r = render(ui);
    advance(HANDOFF_SETTLE_MS);
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(true);
  });
});
