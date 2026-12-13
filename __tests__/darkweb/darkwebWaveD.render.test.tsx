/**
 * Stage 7 wave D, Dark Web (S3 §B4): a phosphor terminal.
 *
 *   - one hue: every terminal token is a shade of `TERM.green`; red (`RISK`)
 *     only for risk (scam risk, heat, raid), amber only for the heat band;
 *   - no purple anywhere (the old identity accent, the [ VENDORS ] button);
 *   - the one blinking cursor is an `Animated.loop` gated by
 *     `useAmbientActive` (and so off under Reduce Motion);
 *   - a delivered buy prints its transfer as typed lines + the `confirm` cue;
 *   - a raid logged while the screen is open flickers the terminal and fires
 *     the `failure` cue (no flicker under Reduce Motion).
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, DarkWebMarketListing, DarkWebVendor } from '@/contexts/game/types';
import { initialGameState } from '@/contexts/game/initialState';
import { duration } from '@/lib/config/motion';
import AppStage from '@/components/stage/AppStage';
import OnionApp, {
  TERM,
  RISK,
  HEAT_AMBER,
  PHOSPHOR_TONES,
  HEAT_BAND_COLOR,
  buyTxLines,
  isRaidEvent,
  resetRaidLogSession,
  takeUnseenRaids,
} from '@/components/computer/OnionApp';

const mockMotion = { reduced: true, ambient: false };
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockMotion.reduced,
  default: () => mockMotion.reduced,
}));
jest.mock('@/hooks/useAmbientActive', () => ({
  __esModule: true,
  useAmbientActive: () => mockMotion.ambient,
  default: () => mockMotion.ambient,
}));

const mockCue = jest.fn();
jest.mock('@/hooks/useCue', () => ({
  __esModule: true,
  useCue: () => mockCue,
  default: () => mockCue,
}));

type AlertButton = { text: string; onPress?: () => void };
const mockAlerts: { title: string; message?: string; buttons?: AlertButton[] }[] = [];
jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  __esModule: true,
  gameAlert: (title: string, message?: string, buttons?: AlertButton[]) => {
    mockAlerts.push({ title, message, buttons });
  },
}));

const mockBuyResult: { value: { success: boolean; outcome?: 'success' | 'scam'; message: string } } = {
  value: { success: true, outcome: 'success', message: 'Delivered: Fresh fullz.' },
};
jest.mock('@/contexts/game/actions/CrimeActions', () => {
  const actual = jest.requireActual('@/contexts/game/actions/CrimeActions');
  return { ...actual, buyMarketListing: jest.fn(() => mockBuyResult.value) };
});

jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

const repoRoot = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(repoRoot, 'components/computer/OnionApp.tsx'), 'utf8');

const VENDOR: DarkWebVendor = { id: 'v1', handle: 'shadow.eth', reputation: 95, reviewCount: 40 };
const SHADY: DarkWebVendor = { id: 'v2', handle: 'ratt3r', reputation: 15, reviewCount: 2 };
const listing = (id: string, vendorId: string): DarkWebMarketListing => ({
  id,
  vendorId,
  category: 'data',
  title: `Listing ${id}`,
  description: 'A dump.',
  costBtc: 0.0216,
  tier: 'common',
  heatCost: 3,
  minBuyerRep: 0,
  postedWeek: 0,
  lifetimeWeeks: 10,
  xpReward: { skill: 'hacking', amount: 5 },
});

function onionState(over: Partial<NonNullable<GameState['darkWeb']>> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    cryptos: (base.cryptos ?? []).map((c) => (c.id === 'btc' ? { ...c, owned: 1 } : c)),
    darkWeb: {
      ...initialGameState.darkWeb!,
      vendors: [VENDOR, SHADY],
      listings: [listing('l1', 'v1'), listing('l2', 'v2')],
      playerReputation: 40,
      heat: 5,
      recentEvents: [],
      ...over,
    },
  });
}

let seed: (s: GameState) => void = () => undefined;
/** Seeds the state FIRST, then opens the app - as a real session does. */
function Harness({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  const [ready, setReady] = useState(false);
  seed = (s) => setGameState(() => s);
  useEffect(() => {
    setGameState(() => state);
    setReady(true);
  }, [setGameState, state]);
  return ready ? <OnionApp onBack={() => undefined} /> : null;
}

function mount(state: GameState) {
  const r = renderWithProviders(<Harness state={state} />);
  act(() => {});
  return { root: r.renderer.root, renderer: r.renderer, unmount: r.unmount };
}

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: ReactTestInstance): string =>
  n.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const isText = (n: ReactTestInstance) => (n.type as unknown) === 'Text' || (n.type as unknown) === 'Animated.Text';
const MONO_FAMILIES = ['Menlo', 'monospace'];

/** Every Text inside a monospace (terminal) Text, with its own colour if it sets one. */
function terminalColours(root: ReactTestInstance): { color: string; text: string }[] {
  const monoRoots = root.findAll(
    (n) => isText(n) && MONO_FAMILIES.includes(String(flat(n.props.style).fontFamily)),
  );
  const out: { color: string; text: string }[] = [];
  const seen = new Set<ReactTestInstance>();
  for (const r of monoRoots) {
    for (const n of [r, ...r.findAll(isText)]) {
      if (seen.has(n)) continue;
      seen.add(n);
      const c = flat(n.props.style).color;
      if (typeof c === 'string') out.push({ color: c, text: textOf(n) });
    }
  }
  return out;
}

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const byLabel = (root: ReactTestInstance, label: string) =>
  root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityLabel === label,
  )[0];
const tab = (root: ReactTestInstance, i: number) =>
  press(root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function')[i]);

const PURPLE = /#A855F7|168,\s*85,\s*247/i;

beforeEach(() => {
  resetRaidLogSession();
  mockMotion.reduced = true;
  mockMotion.ambient = false;
  mockCue.mockClear();
  mockAlerts.length = 0;
  mockBuyResult.value = { success: true, outcome: 'success', message: 'Delivered: Fresh fullz.' };
  (Animated.loop as jest.Mock).mockClear();
  (Animated.timing as jest.Mock).mockClear();
});

describe('one phosphor hue', () => {
  it('the palette is one hue: every non-risk tone is TERM.green at some strength', () => {
    expect(TERM.green).toBe('#22C55E');
    for (const tone of PHOSPHOR_TONES) {
      expect(tone === TERM.green || /^rgba\(34,197,94,0\.\d+\)$/.test(tone)).toBe(true);
    }
    expect(HEAT_BAND_COLOR).toEqual({ cold: TERM.green, warm: HEAT_AMBER, hot: HEAT_AMBER, burning: RISK });
  });

  it('no purple anywhere: not in the source, not in any rendered style, on every tab', () => {
    expect(SRC).not.toMatch(PURPLE);
    expect(SRC).not.toMatch(/TERM\.purple|tone="purple"|tone="solid"/);
    const { root, renderer, unmount } = mount(onionState());
    for (let i = 0; i < 4; i++) {
      tab(root, i);
      expect(JSON.stringify(renderer.toJSON())).not.toMatch(PURPLE);
    }
    unmount();
  });

  it('[ VENDORS ] is the phosphor bracket button', () => {
    const { root, unmount } = mount(onionState());
    const vendors = byLabel(root, 'Browse vendor directory');
    expect(flat(vendors.props.style).borderColor).toMatch(/^rgba\(34,197,94,/);
    unmount();
  });

  it('every terminal token is phosphor; red only on the scam risk; no amber while heat is cold', () => {
    const { root, unmount } = mount(onionState());
    for (let i = 0; i < 4; i++) {
      tab(root, i);
      const colours = terminalColours(root);
      expect(colours.length).toBeGreaterThan(5);
      for (const { color, text } of colours) {
        if (color === RISK) {
          // Risk only: the shady vendor's scam risk, the risky mixer's
          // failure odds on the wallet's rate table, and the identity burn
          // (the heat reset, permanent): its "!" warning and its command.
          expect(text).toMatch(/scam_risk=\d+%|\[Scam\]|^\d+\.\d%$|^! $|Acquire new identity|^\[ Need /);
        } else {
          expect(PHOSPHOR_TONES).toContain(color);
        }
      }
    }
    // The 15-rep vendor's scam risk is red on the market tab.
    tab(root, 0);
    const scam = terminalColours(root).filter((c) => /scam_risk=/.test(c.text));
    expect(scam.some((c) => c.color === RISK)).toBe(true);
    expect(scam.some((c) => PHOSPHOR_TONES.includes(c.color))).toBe(true);
    unmount();
  });

  it('heat leaves phosphor only for its band: amber warm, red burning', () => {
    const warm = mount(onionState({ heat: 35 }));
    const amber = terminalColours(warm.root).filter((c) => c.color === HEAT_AMBER);
    expect(amber.length).toBeGreaterThan(0);
    warm.unmount();
    const burning = mount(onionState({ heat: 90 }));
    const red = terminalColours(burning.root).filter((c) => c.color === RISK).map((c) => c.text);
    expect(red.some((t) => /^9\d$|Burning|█/.test(t))).toBe(true);
    burning.unmount();
  });

  it('the terminal text carries no decorative phosphor glow', () => {
    expect(SRC).not.toMatch(/PHOSPHOR_GLOW/);
    const { root, unmount } = mount(onionState());
    const glowing = root.findAll((n) => isText(n) && flat(n.props.style).textShadowColor !== undefined);
    expect(glowing).toHaveLength(0);
    unmount();
  });

  it('the number-only stage stays, on the green pool, its number in phosphor', () => {
    const { root, unmount } = mount(onionState());
    const [stage, ...rest] = root.findAllByType(AppStage);
    expect(rest).toHaveLength(0);
    expect(stage.props.hue).toBe(TERM.green);
    expect(stage.props.source).toBeUndefined();
    expect(stage.props.number.tint).toBe(TERM.green);
    unmount();
  });
});

describe('the blinking cursor', () => {
  it('is gated by useAmbientActive in source (the ui-ratchet unpausedLoops rule)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ungatedLoops, analyzeLoops } = require('../../scripts/lib/ambientLoops') as {
      ungatedLoops: (src: string) => unknown[];
      analyzeLoops: (src: string) => unknown[];
    };
    expect(analyzeLoops(SRC)).toHaveLength(1);
    expect(ungatedLoops(SRC)).toHaveLength(0);
  });

  it('loops only while ambient is active (off under Reduce Motion / blur)', () => {
    mockMotion.ambient = false;
    const off = mount(onionState());
    expect(off.root.findAll((n) => n.props.testID === 'onion-cursor' && isText(n))).toHaveLength(1);
    expect(Animated.loop).not.toHaveBeenCalled();
    off.unmount();

    const blink = () =>
      (Animated.timing as jest.Mock).mock.calls.some(
        (c) => c[1].toValue === 0 && c[1].delay === duration.celebrate,
      );
    expect(blink()).toBe(false);

    mockMotion.ambient = true;
    mockMotion.reduced = false;
    const on = mount(onionState());
    expect(Animated.loop).toHaveBeenCalled();
    expect(blink()).toBe(true);
    on.unmount();
  });
});

describe('moments', () => {
  it('the tx lines are the S3 shape', () => {
    expect(buyTxLines(0.0216, 'shadow.eth', 'Delivered.').map((l) => l.text)).toEqual([
      '$ send --to shadow.eth',
      '> tx 0.0216 ₿ → shadow.eth … ok',
      '> Delivered.',
    ]);
  });

  function buyFirst(root: ReactTestInstance) {
    press(byLabel(root, 'Buy Listing l1'));
    const confirm = mockAlerts.pop();
    expect(confirm?.title).toBe('Confirm purchase');
    act(() => {
      confirm?.buttons?.find((b) => b.text === 'Buy')?.onPress?.();
    });
  }
  const txLines = (root: ReactTestInstance) =>
    root.findAll((n) => n.props.testID === 'onion-tx-line' && isText(n)).map(textOf);

  it('a delivered buy prints its transfer (instantly under Reduce Motion) with the confirm cue', () => {
    const { root, unmount } = mount(onionState());
    buyFirst(root);
    expect(txLines(root)).toEqual([
      '$ send --to shadow.eth',
      '> tx 0.0216 ₿ → shadow.eth … ok',
      '> Delivered: Fresh fullz.',
    ]);
    expect(mockCue).toHaveBeenCalledWith('confirm');
    expect(mockAlerts).toHaveLength(0);
    unmount();
  });

  it('with motion on, the lines type one per duration.press', () => {
    jest.useFakeTimers();
    try {
      mockMotion.reduced = false;
      const { root, unmount } = mount(onionState());
      buyFirst(root);
      expect(txLines(root)).toHaveLength(1);
      act(() => { jest.advanceTimersByTime(duration.press); });
      expect(txLines(root)).toHaveLength(2);
      act(() => { jest.advanceTimersByTime(duration.press); });
      expect(txLines(root)).toHaveLength(3);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a scam keeps its alert and prints nothing', () => {
    mockBuyResult.value = { success: true, outcome: 'scam', message: 'Scammed.' };
    const { root, unmount } = mount(onionState());
    buyFirst(root);
    expect(txLines(root)).toHaveLength(0);
    expect(mockAlerts.map((a) => a.title)).toEqual(['Scammed']);
    expect(mockCue).not.toHaveBeenCalledWith('confirm');
    unmount();
  });

  it('isRaidEvent knows the raid from the other police events', () => {
    expect(isRaidEvent({ id: 'police-12', text: 'Caught with too much heat. 2 weeks jail; heat -25.' })).toBe(true);
    expect(isRaidEvent({ id: 'police-12', text: 'Your operation was raided while you were already locked up. Heat -25.' })).toBe(true);
    expect(isRaidEvent({ id: 'police-12', text: 'Lost 0.1000 BTC in a controlled buy. Heat +5.' })).toBe(false);
    expect(isRaidEvent({ id: 'police-12', text: "You've been flagged. Heat +15." })).toBe(false);
    expect(isRaidEvent({ id: 'discovery-12', text: 'jail' })).toBe(false);
  });

  const raid = { id: 'police-30', week: 30, text: 'Caught with too much heat. 1 week jail; heat -25.' };

  it('a raid logged while open flickers the terminal 1 → 0.6 → 1 and fires failure', () => {
    mockMotion.reduced = false;
    const state = onionState();
    const { root, unmount } = mount(state);
    expect(mockCue).not.toHaveBeenCalledWith('failure');
    act(() => { seed({ ...state, darkWeb: { ...state.darkWeb!, recentEvents: [raid] } }); });
    expect(mockCue).toHaveBeenCalledWith('failure');
    const flickerSteps = (Animated.timing as jest.Mock).mock.calls
      .map((c) => c[1])
      .filter((cfg) => cfg.duration === duration.press && (cfg.toValue === 0.6 || cfg.toValue === 1));
    expect(flickerSteps.map((c) => c.toValue)).toEqual([0.6, 1]);
    expect(root.findAll((n) => n.props.testID === 'onion-root').length).toBeGreaterThan(0);
    unmount();
  });

  it('no flicker under Reduce Motion, the cue still fires; a raid already in the log at open does nothing', () => {
    mockMotion.reduced = true;
    const state = onionState();
    const { unmount } = mount(state);
    act(() => { seed({ ...state, darkWeb: { ...state.darkWeb!, recentEvents: [raid] } }); });
    expect(mockCue).toHaveBeenCalledWith('failure');
    expect((Animated.timing as jest.Mock).mock.calls.some((c) => c[1].toValue === 0.6)).toBe(false);
    unmount();

    mockCue.mockClear();
    const old = mount(onionState({ recentEvents: [raid] }));
    expect(mockCue).not.toHaveBeenCalledWith('failure');
    old.unmount();
  });

  it('a raid the tick logged while the terminal was closed plays on the next open (review S2)', () => {
    mockMotion.reduced = false;
    const before = mount(onionState());
    before.unmount();
    mockCue.mockClear();
    // The week advanced elsewhere and logged a raid; then the player opens the terminal.
    const after = mount(onionState({ recentEvents: [raid] }));
    expect(mockCue).toHaveBeenCalledWith('failure');
    after.unmount();
  });

  it('the stage sits on the terminal near-black in either theme, so the green keeps its contrast', () => {
    const { root, unmount } = mount(onionState());
    const stage = root.findAll((n) => n.props.testID === 'onion-stage-well' && n.props.style)[0];
    const flat = [stage.props.style].flat(Infinity).reduce((a: Record<string, unknown>, s: object) => ({ ...a, ...(s ?? {}) }), {});
    expect(flat.backgroundColor).toBe(TERM.bg);
    unmount();
  });

  it('takeUnseenRaids: the first look at a life is history; a new life starts fresh', () => {
    expect(takeUnseenRaids([raid], 'L:1')).toBe(false);
    expect(takeUnseenRaids([raid], 'L:1')).toBe(false);
    expect(takeUnseenRaids([raid, { id: 'police-31', text: 'Raided. 2 weeks jail.' }], 'L:1')).toBe(true);
    expect(takeUnseenRaids([raid], 'L:2')).toBe(false);
  });
});
