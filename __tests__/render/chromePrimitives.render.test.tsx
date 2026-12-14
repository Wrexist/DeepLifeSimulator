/**
 * Stage 2 chrome primitives (SYSTEM §4.2): Button, DepthCard, NumberHero,
 * SceneHeader, Sheet. For every component and variant: it renders, it carries
 * an accessibility role and label, its interactive box meets 44 pt on its own
 * (no hitSlop), Reduce Motion takes the instant path, a press calls the handler
 * exactly once, and a disabled press does not call it at all.
 *
 * react-native is the repo's string-tag mock (jest.setup.js): `Animated.timing`
 * etc. are jest.fns whose `start(cb)` completes synchronously, which is what
 * lets the motion paths be asserted without timers.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Animated } from 'react-native';
import Button, { BUTTON_SKINS, type ButtonEmphasis } from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero, { formatSignedDelta } from '@/components/ui/NumberHero';
import SceneHeader from '@/components/ui/SceneHeader';
import Sheet, { SHEET_DISMISS_DISTANCE, type SheetVariant } from '@/components/ui/Sheet';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { createTestGameState } from '../helpers/createTestGameState';
import {
  accent,
  colors,
  elevation,
  glass,
  glassOpaque,
  scrim,
  type ElevationLevel,
} from '@/lib/config/theme';
import { PRESS_SCALE, duration } from '@/lib/config/motion';
import { formatHudMoney, formatMoney } from '@/utils/moneyFormatting';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/utils/haptics';
import { resetCueHistory } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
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
  setHapticsEnabled: jest.fn(),
}));

// The real AlertHost reads the game store; a named stub lets the test assert
// that the Sheet nests one without mounting the providers.
jest.mock('@/components/ui/AlertHost', () => {
  function MockAlertHost() {
    return null;
  }
  return { __esModule: true, default: MockAlertHost };
});

const reducedMock = useReducedMotion as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;

/** Host elements are string tags under the RN mock; ElementType does not admit a string compare. */
function isHost(n: ReactTestInstance, tag: string): boolean {
  return (n.type as unknown) === tag;
}

type StyleLike = Record<string, unknown> | StyleLike[] | null | undefined | false;

/** Flatten an RN style (arrays, falsy entries, a Pressable style function). */
function flat(style: unknown): Record<string, unknown> {
  const resolved = typeof style === 'function' ? (style as (s: { pressed: boolean }) => unknown)({ pressed: false }) : style;
  const out: Record<string, unknown> = {};
  const walk = (s: StyleLike) => {
    if (!s) return;
    if (Array.isArray(s)) {
      s.forEach((item) => walk(item as StyleLike));
      return;
    }
    Object.assign(out, s);
  };
  walk(resolved as StyleLike);
  return out;
}

function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

function buttons(r: ReactTestRenderer): ReactTestInstance[] {
  return r.root.findAll((n) => isHost(n, 'Pressable') && n.props.accessibilityRole === 'button');
}

function textOf(r: ReactTestRenderer): string {
  return JSON.stringify(r.toJSON());
}

function press(node: ReactTestInstance) {
  act(() => {
    node.props.onPressIn?.();
    node.props.onPress?.();
    node.props.onPressOut?.();
  });
}

/** Asserts a pressable's own box meets 44 pt and it does not lean on hitSlop. */
function expectTarget(node: ReactTestInstance, { width = true }: { width?: boolean } = {}) {
  const s = flat(node.props.style);
  const h = (s.minHeight ?? s.height) as number;
  expect(h).toBeGreaterThanOrEqual(44);
  if (width) expect((s.minWidth ?? s.width) as number).toBeGreaterThanOrEqual(44);
  expect(node.props.hitSlop).toBeUndefined();
}

beforeEach(() => {
  reducedMock.mockReturnValue(false);
  timingMock.mockClear();
  Object.values(haptic).forEach((fn) => (fn as jest.Mock).mockClear());
  // Presses route through cue() (IM1-03), whose de-dupe window spans tests.
  resetCueHistory();
});

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

describe('Button', () => {
  const EMPHASES: ButtonEmphasis[] = ['primary', 'secondary', 'plain', 'destructive'];

  it.each(EMPHASES)('%s: renders, is a labelled 44 pt button, press calls once', (emphasis) => {
    const onPress = jest.fn();
    const r = render(<Button label="Find a job" emphasis={emphasis} onPress={onPress} />);
    const [b] = buttons(r);
    expect(textOf(r)).toContain('Find a job');
    expect(b.props.accessibilityLabel).toBe('Find a job');
    expectTarget(b);
    const s = flat(b.props.style);
    expect(s.backgroundColor).toBe(BUTTON_SKINS[emphasis].fill);
    press(b);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('primary is accent.fill with a white label; destructive is never a red fill', () => {
    expect(BUTTON_SKINS.primary.fill).toBe(accent.fill);
    expect(BUTTON_SKINS.primary.label).toBe(colors.dark.text);
    expect(BUTTON_SKINS.secondary.fill).toBe(accent.tint);
    expect(BUTTON_SKINS.secondary.label).toBe(accent.brandText);
    expect(BUTTON_SKINS.plain.label).toBe(accent.brandText);
    expect(BUTTON_SKINS.destructive.label).toBe(accent.dangerText);
    expect(BUTTON_SKINS.destructive.fill).not.toBe(accent.danger);
  });

  it('lg is 52 pt tall; md is 44', () => {
    const lg = buttons(render(<Button label="Go" size="lg" onPress={jest.fn()} />))[0];
    const md = buttons(render(<Button label="Go" onPress={jest.fn()} />))[0];
    expect(flat(lg.props.style).minHeight).toBeGreaterThanOrEqual(52);
    expect(flat(md.props.style).minHeight).toBe(MIN_TARGET);
  });

  it('primary fires the confirm haptic once; secondary is silent; cue={null} silences primary', () => {
    press(buttons(render(<Button label="A" onPress={jest.fn()} />))[0]);
    expect(haptic.light).toHaveBeenCalledTimes(1);
    press(buttons(render(<Button label="B" emphasis="secondary" onPress={jest.fn()} />))[0]);
    press(buttons(render(<Button label="C" cue={null} onPress={jest.fn()} />))[0]);
    expect(haptic.light).toHaveBeenCalledTimes(1);
  });

  it('a custom cue plays its own haptic', () => {
    press(buttons(render(<Button label="Buy" cue="purchase" onPress={jest.fn()} />))[0]);
    expect(haptic.success).toHaveBeenCalledTimes(1);
  });

  it('disabled: no handler, no haptic, announced disabled', () => {
    const onPress = jest.fn();
    const [b] = buttons(render(<Button label="Go" disabled onPress={onPress} />));
    press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(haptic.light).not.toHaveBeenCalled();
    expect(b.props.disabled).toBe(true);
    expect(b.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('loading: spinner, busy, label kept for width, presses blocked', () => {
    const onPress = jest.fn();
    const r = render(<Button label="Saving" loading onPress={onPress} />);
    const [b] = buttons(r);
    press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(r.root.findAll((n) => isHost(n, 'ActivityIndicator'))).toHaveLength(1);
    expect(textOf(r)).toContain('Saving');
  });

  it('press scales to the press token on the native driver', () => {
    press(buttons(render(<Button label="Go" onPress={jest.fn()} />))[0]);
    const configs = timingMock.mock.calls.map((c) => c[1]);
    expect(configs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ toValue: PRESS_SCALE, duration: duration.press, useNativeDriver: true }),
      ]),
    );
  });

  it('Reduce Motion: no press animation, the handler still runs once', () => {
    reducedMock.mockReturnValue(true);
    const onPress = jest.fn();
    press(buttons(render(<Button label="Go" onPress={onPress} />))[0]);
    expect(timingMock).not.toHaveBeenCalled();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('accessibilityLabel overrides the label for screen readers', () => {
    const [b] = buttons(render(<Button label="+" accessibilityLabel="Buy gems" onPress={jest.fn()} />));
    expect(b.props.accessibilityLabel).toBe('Buy gems');
  });
});

// ---------------------------------------------------------------------------
// DepthCard
// ---------------------------------------------------------------------------

describe('DepthCard', () => {
  const LEVELS: ElevationLevel[] = ['e0', 'e1', 'e2', 'e3', 'e4', 'inset'];

  it.each(LEVELS)('%s: renders the level fill, a four-sided border when the level has one', (level) => {
    const r = render(
      <DepthCard level={level} testID="card">
        <></>
      </DepthCard>,
    );
    const card = r.root.find((n) => n.props.testID === 'card' && isHost(n, 'View'));
    const s = flat(card.props.style);
    expect(s.backgroundColor).toBe(elevation[level].fill);
    if (elevation[level].border) {
      expect(s.borderWidth).toBe(1);
      expect(s.borderColor).toBe(elevation[level].border);
    } else {
      expect(s.borderWidth).toBeUndefined();
    }
    // Hard Rule #7: never a one-sided border.
    Object.keys(s).forEach((k) => expect(k).not.toMatch(/^border(Left|Right|Top|Bottom)(Width|Color)$/));
    // Static: no button role, nothing to press.
    expect(buttons(r)).toHaveLength(0);
  });

  it('defaults to e1 with md padding', () => {
    const r = render(<DepthCard testID="card"><></></DepthCard>);
    const s = flat(r.root.find((n) => isHost(n, 'View') && n.props.testID === 'card').props.style);
    expect(s.backgroundColor).toBe(elevation.e1.fill);
    expect(s.padding).toBeGreaterThan(0);
  });

  it('pressable: labelled 44 pt button, one call per press', () => {
    const onPress = jest.fn();
    const r = render(
      <DepthCard onPress={onPress} accessibilityLabel="Open job board">
        <></>
      </DepthCard>,
    );
    const [b] = buttons(r);
    expect(b.props.accessibilityLabel).toBe('Open job board');
    expectTarget(b, { width: false });
    press(b);
    expect(onPress).toHaveBeenCalledTimes(1);
    // The press cue is silent.
    Object.values(haptic).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('pressable + disabled: no call, announced disabled', () => {
    const onPress = jest.fn();
    const [b] = buttons(
      render(
        <DepthCard onPress={onPress} disabled accessibilityLabel="Locked">
          <></>
        </DepthCard>,
      ),
    );
    press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('selected lifts to e2 with the tint border and is announced', () => {
    const [b] = buttons(
      render(
        <DepthCard selected onPress={jest.fn()} accessibilityLabel="Row">
          <></>
        </DepthCard>,
      ),
    );
    const s = flat(b.props.style);
    expect(s.backgroundColor).toBe(elevation.e2.fill);
    expect(s.borderColor).toBe(accent.tintBorder);
    expect(b.props.accessibilityState).toMatchObject({ selected: true });
  });

  it.each([
    ['success', accent.success],
    ['warning', accent.warning],
    ['danger', accent.danger],
  ] as const)('state=%s paints the full border', (state, color) => {
    const r = render(<DepthCard state={state} testID="card"><></></DepthCard>);
    const s = flat(r.root.find((n) => isHost(n, 'View') && n.props.testID === 'card').props.style);
    expect(s.borderWidth).toBe(1);
    expect(s.borderColor).toBe(color);
  });

  it('glow adds glow.active (outer boxShadow + inner tint); none without it', () => {
    const lit = render(<DepthCard level="e2" glow={accent.brand} testID="card"><></></DepthCard>);
    const s = flat(lit.root.find((n) => isHost(n, 'View') && n.props.testID === 'card').props.style);
    expect(String(s.boxShadow)).toContain('0px 0px 12px 1px');
    const plain = render(<DepthCard level="e2" testID="card"><></></DepthCard>);
    expect(flat(plain.root.find((n) => isHost(n, 'View') && n.props.testID === 'card').props.style).boxShadow).toBeUndefined();
  });

  it('inList drops the shadow', () => {
    const r = render(<DepthCard level="e2" inList testID="card"><></></DepthCard>);
    const s = flat(r.root.find((n) => isHost(n, 'View') && n.props.testID === 'card').props.style);
    expect(s.shadowOpacity).toBeUndefined();
    expect(s.elevation).toBeUndefined();
  });

  it('Reduce Motion: no press animation', () => {
    reducedMock.mockReturnValue(true);
    const onPress = jest.fn();
    press(buttons(render(<DepthCard onPress={onPress} accessibilityLabel="x"><></></DepthCard>))[0]);
    expect(timingMock).not.toHaveBeenCalled();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// NumberHero
// ---------------------------------------------------------------------------

describe('NumberHero', () => {
  function block(r: ReactTestRenderer): ReactTestInstance {
    return r.root.find((n) => isHost(n, 'View') && n.props.accessibilityLiveRegion === 'polite');
  }

  it.each([
    ['hero', formatMoney],
    ['large', formatMoney],
    ['medium', formatHudMoney],
  ] as const)('%s: formats with the size default and announces the final value', (size, fmt) => {
    const r = render(<NumberHero size={size} value={14_410_000} label="NET WORTH" />);
    const b = block(r);
    expect(b.props.accessible).toBe(true);
    expect(b.props.accessibilityRole).toBe('text');
    expect(b.props.accessibilityLabel).toBe(`NET WORTH, ${fmt(14_410_000)}`);
    expect(textOf(r)).toContain(fmt(14_410_000));
  });

  it('medium never exceeds the HUD chip width', () => {
    const r = render(<NumberHero size="medium" value={9_999_999} />);
    expect(textOf(r)).toContain('$9.99M');
  });

  it('a custom format wins (non-money numbers)', () => {
    const r = render(<NumberHero value={7} format={(n) => `#${n}`} />);
    expect(block(r).props.accessibilityLabel).toBe('#7');
  });

  it('delta: signed and coloured by sign, neutral at zero', () => {
    const up = render(<NumberHero value={1500} delta={{ value: 30, caption: 'next week' }} />);
    expect(textOf(up)).toContain('+$30 next week');
    const upText = up.root.find((n) => isHost(n, 'Text') && n.props.children === '+$30 next week');
    expect(flat(upText.props.style).color).toBe(accent.success);
    expect(block(up).props.accessibilityLabel).toBe('$1,500, +$30 next week');

    const down = render(<NumberHero value={1500} delta={{ value: -30 }} />);
    const downText = down.root.find((n) => isHost(n, 'Text') && n.props.children === '-$30');
    expect(flat(downText.props.style).color).toBe(accent.dangerText);

    const zero = render(<NumberHero value={1500} delta={{ value: 0 }} />);
    const zeroText = zero.root.find((n) => isHost(n, 'Text') && n.props.children === '$0');
    expect(flat(zeroText.props.style).color).toBe(colors.dark.textMuted);
    expect(formatSignedDelta(0, formatMoney)).toBe('$0');
  });

  it('reserves width with the final string, invisibly', () => {
    const r = render(<NumberHero value={9999} />);
    const reserve = r.root.find(
      (n) => isHost(n, 'Text') && n.props.importantForAccessibility === 'no-hide-descendants',
    );
    expect(reserve.props.children).toBe('$9,999');
    expect(flat(reserve.props.style).opacity).toBe(0);
  });

  it('countUp counts from `from` over duration.reveal and lands on the value', () => {
    const r = render(<NumberHero value={2000} from={1500} countUp />);
    const call = timingMock.mock.calls.find((c) => c[1]?.toValue === 2000);
    expect(call?.[1]).toMatchObject({ duration: duration.reveal });
    expect(textOf(r)).toContain('$2,000');
    expect(block(r).props.accessibilityLabel).toBe('$2,000');
  });

  it('countDuration reaches the count animation (moments pass duration.celebrate)', () => {
    render(<NumberHero value={2000} from={1500} countUp countDuration={duration.celebrate} />);
    const call = timingMock.mock.calls.find((c) => c[1]?.toValue === 2000);
    expect(call?.[1]).toMatchObject({ duration: duration.celebrate });
  });

  it('countUp on a value change counts from the previous value', () => {
    const r = render(<NumberHero value={1000} countUp />);
    expect(timingMock).not.toHaveBeenCalled();
    act(() => r.update(<NumberHero value={1200} countUp />));
    expect(timingMock.mock.calls.some((c) => c[1]?.toValue === 1200)).toBe(true);
    expect(textOf(r)).toContain('$1,200');
  });

  it('without countUp a change jumps', () => {
    const r = render(<NumberHero value={1000} />);
    act(() => r.update(<NumberHero value={1200} />));
    expect(timingMock).not.toHaveBeenCalled();
    expect(textOf(r)).toContain('$1,200');
  });

  it('Reduce Motion: no count, the final value at once', () => {
    reducedMock.mockReturnValue(true);
    const r = render(<NumberHero value={2000} from={1500} countUp />);
    expect(timingMock).not.toHaveBeenCalled();
    expect(textOf(r)).toContain('$2,000');
    expect(textOf(r)).not.toContain('$1,500');
  });

  it('non-finite values render $0, never NaN', () => {
    const r = render(<NumberHero value={Number.NaN} />);
    expect(textOf(r)).toContain('$0');
    expect(textOf(r)).not.toContain('NaN');
  });
});

// ---------------------------------------------------------------------------
// SceneHeader
// ---------------------------------------------------------------------------

describe('SceneHeader', () => {
  it('renders kicker, title (as a header) and subtitle', () => {
    const r = render(<SceneHeader kicker="NEXT STEP" title="Choose your first job" subtitle="Entry roles pay from $410" />);
    const json = textOf(r);
    expect(json).toContain('NEXT STEP');
    expect(json).toContain('Entry roles pay from $410');
    const title = r.root.find((n) => isHost(n, 'Text') && n.props.accessibilityRole === 'header');
    expect(title.props.children).toBe('Choose your first job');
    expect(buttons(r)).toHaveLength(0);
  });

  it('action: a plain, labelled 44 pt button that calls once', () => {
    const onPress = jest.fn();
    const r = render(
      <SceneHeader title="Goals" action={{ label: 'See all', onPress, accessibilityLabel: 'See all goals' }} />,
    );
    const [b] = buttons(r);
    expect(b.props.accessibilityLabel).toBe('See all goals');
    expectTarget(b);
    expect(flat(b.props.style).backgroundColor).toBe(BUTTON_SKINS.plain.fill);
    press(b);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('right wins over action', () => {
    const r = render(
      <SceneHeader title="Bank" action={{ label: 'See all', onPress: jest.fn() }} right={<NumberHero size="large" value={10} />} />,
    );
    expect(buttons(r)).toHaveLength(0);
    expect(textOf(r)).toContain('$10');
  });

  it('kickerColor overrides the muted kicker', () => {
    const r = render(<SceneHeader title="T" kicker="K" kickerColor={accent.brandText} />);
    const k = r.root.find((n) => isHost(n, 'Text') && n.props.children === 'K');
    expect(flat(k.props.style).color).toBe(accent.brandText);
  });
});

// ---------------------------------------------------------------------------
// Sheet
// ---------------------------------------------------------------------------

describe('Sheet', () => {
  const modal = (r: ReactTestRenderer) => r.root.findAll((n) => isHost(n, 'Modal'));
  const closeButton = (r: ReactTestRenderer) =>
    r.root.find((n) => isHost(n, 'Pressable') && n.props.accessibilityLabel === 'Close');
  const scrimNode = (r: ReactTestRenderer) =>
    r.root.find((n) => isHost(n, 'Pressable') && flat(n.props.style).backgroundColor === scrim.modal);
  const panel = (r: ReactTestRenderer) =>
    r.root.find((n) => isHost(n, 'Animated.View') && n.props.accessibilityViewIsModal === true);
  const dragZone = (r: ReactTestRenderer) =>
    r.root.find((n) => typeof n.props.onPanResponderRelease === 'function');

  const VARIANTS: SheetVariant[] = ['bottom', 'center', 'fullscreen'];

  it.each(VARIANTS)('%s: renders a modal we animate, with the glass surface, scrim and title', (variant) => {
    const r = render(
      <Sheet visible onClose={jest.fn()} variant={variant} title="Calendar" subtitle="Jan, week 1">
        <></>
      </Sheet>,
    );
    const [m] = modal(r);
    expect(m.props.transparent).toBe(true);
    expect(m.props.animationType).toBe('none');
    expect(m.props.statusBarTranslucent).toBe(true);
    // Translucent glass only over a real blur (depth.ts), and the Sheet draws
    // none: the fill is the opaque glass, never the 0.92 `glass.sheet`.
    expect(flat(panel(r).props.style).backgroundColor).toBe(glassOpaque.sheet);
    expect(flat(panel(r).props.style).backgroundColor).not.toBe(glass.sheet);
    expect(flat(panel(r).props.style).borderColor).toBe(elevation.e3.border);
    expect(scrimNode(r)).toBeTruthy();
    const title = r.root.find((n) => isHost(n, 'Text') && n.props.accessibilityRole === 'header');
    expect(title.props.children).toBe('Calendar');
    expect(textOf(r)).toContain('Jan, week 1');
    // Outside a GameProvider there is no store for the AlertHost: none nests.
    expect(r.root.findAll((n) => (n.type as { name?: string }).name === 'MockAlertHost')).toHaveLength(0);
  });

  it('inside a game store it nests its own AlertHost so a gameAlert raised inside can present', () => {
    const state = createTestGameState();
    const store: GameStore = {
      subscribe: () => () => {},
      getSnapshot: () => state,
      getSlotSnapshot: () => null,
      setGameState: () => {},
    };
    const r = render(
      <GameStoreContext.Provider value={store}>
        <Sheet visible onClose={jest.fn()} title="Calendar">
          <></>
        </Sheet>
      </GameStoreContext.Provider>,
    );
    expect(r.root.findAll((n) => (n.type as { name?: string }).name === 'MockAlertHost')).toHaveLength(1);
  });

  it('not visible: renders nothing', () => {
    const r = render(<Sheet visible={false} onClose={jest.fn()}><></></Sheet>);
    expect(modal(r)).toHaveLength(0);
  });

  it('Close button: labelled, 44 pt, calls onClose once', () => {
    const onClose = jest.fn();
    const r = render(<Sheet visible onClose={onClose} title="T"><></></Sheet>);
    const b = closeButton(r);
    expect(b.props.accessibilityRole).toBe('button');
    expectTarget(b);
    press(b);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('scrim tap, Android back and the VoiceOver escape each close once', () => {
    const onClose = jest.fn();
    const r = render(<Sheet visible onClose={onClose}><></></Sheet>);
    act(() => scrimNode(r).props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => modal(r)[0].props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(2);
    act(() => panel(r).props.onAccessibilityEscape());
    expect(onClose).toHaveBeenCalledTimes(3);
    // The scrim is not a screen-reader stop.
    expect(scrimNode(r).props.accessible).toBe(false);
  });

  it('swipe down past the threshold closes once; a short drag springs back', () => {
    const onClose = jest.fn();
    const r = render(<Sheet visible onClose={onClose} title="T"><></></Sheet>);
    const zone = dragZone(r);
    expect(zone.props.onMoveShouldSetPanResponder({}, { dy: 20, dx: 0 })).toBe(true);
    act(() => zone.props.onPanResponderRelease({}, { dy: 20, vy: 0 }));
    expect(onClose).not.toHaveBeenCalled();
    act(() => zone.props.onPanResponderRelease({}, { dy: SHEET_DISMISS_DISTANCE + 1, vy: 0 }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismissible={false}: no Close, no grabber drag, scrim and back do nothing', () => {
    const onClose = jest.fn();
    const r = render(<Sheet visible onClose={onClose} title="Decide" dismissible={false}><></></Sheet>);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Close')).toHaveLength(0);
    act(() => scrimNode(r).props.onPress());
    act(() => modal(r)[0].props.onRequestClose());
    const zone = dragZone(r);
    expect(zone.props.onMoveShouldSetPanResponder({}, { dy: 200, dx: 0 })).toBe(false);
    act(() => zone.props.onPanResponderRelease({}, { dy: 400, vy: 3 }));
    expect(panel(r).props.onAccessibilityEscape).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('hideCloseButton hides only the X', () => {
    const onClose = jest.fn();
    const r = render(<Sheet visible onClose={onClose} title="T" hideCloseButton><></></Sheet>);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Close')).toHaveLength(0);
    act(() => scrimNode(r).props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('only the bottom variant takes the swipe', () => {
    const r = render(<Sheet visible onClose={jest.fn()} variant="center" title="T"><></></Sheet>);
    expect(r.root.findAll((n) => typeof n.props.onPanResponderRelease === 'function')).toHaveLength(0);
  });

  it('footer and hero render; scrollable={false} drops the ScrollView', () => {
    const r = render(
      <Sheet
        visible
        onClose={jest.fn()}
        scrollable={false}
        hero={<></>}
        footer={<Button label="Keep going" onPress={jest.fn()} fullWidth />}
      >
        <></>
      </Sheet>,
    );
    expect(textOf(r)).toContain('Keep going');
    expect(r.root.findAll((n) => isHost(n, 'ScrollView'))).toHaveLength(0);
  });

  it('enters over duration.base on the native driver, exits over duration.fast, then unmounts', () => {
    const r = render(<Sheet visible onClose={jest.fn()}><></></Sheet>);
    const enter = timingMock.mock.calls.map((c) => c[1]);
    expect(enter).toEqual(
      expect.arrayContaining([expect.objectContaining({ duration: duration.base, useNativeDriver: true })]),
    );
    timingMock.mockClear();
    act(() => r.update(<Sheet visible={false} onClose={jest.fn()}><></></Sheet>));
    const exit = timingMock.mock.calls.map((c) => c[1]);
    expect(exit).toEqual(
      expect.arrayContaining([expect.objectContaining({ duration: duration.fast, useNativeDriver: true })]),
    );
    expect(modal(r)).toHaveLength(0);
  });

  it('Reduce Motion: instant in and out', () => {
    reducedMock.mockReturnValue(true);
    const r = render(<Sheet visible onClose={jest.fn()}><></></Sheet>);
    expect(modal(r)).toHaveLength(1);
    act(() => r.update(<Sheet visible={false} onClose={jest.fn()}><></></Sheet>));
    expect(timingMock).not.toHaveBeenCalled();
    expect(modal(r)).toHaveLength(0);
  });
});
