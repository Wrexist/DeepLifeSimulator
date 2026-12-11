/**
 * The `money` sound's callers (SYSTEM §3.7 `moneyIn`). Before Stage 4 the cue
 * was loaded and never played. Every caller goes through `cue('moneyIn')`,
 * fires from presentation (an effect on COMMITTED state or an event handler),
 * never from a `setGameState` updater or the weekly tick, and fires once per
 * event.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import WeekChangeToast from '@/components/feedback/WeekChangeToast';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { resetCueHistory, RECURRING_MONEY_SOUND_SHARE } from '@/utils/cue';
import { createTestGameState } from '../helpers/createTestGameState';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';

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
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

const mockHaptic = jest.mocked(haptic);
const mockPlaySound = jest.mocked(soundManager.playSound);

const ROOT = path.join(__dirname, '..', '..');
const moneySounds = () => mockPlaySound.mock.calls.filter(([id]) => id === 'money').length;

function mutableStore(initial: GameState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const store: GameStore = {
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
  const commit = (next: (prev: GameState) => GameState) => {
    act(() => {
      state = next(state);
      listeners.forEach((fn) => fn());
    });
  };
  return { store, commit };
}

const withMoney = (s: GameState, money: number, weeks = 0): GameState => ({
  ...s,
  weeksLived: s.weeksLived + weeks,
  stats: { ...s.stats, money },
});

describe('WeekChangeToast: payday plays the money cue', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetCueHistory();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  function mount(state: GameState) {
    const { store, commit } = mutableStore(state);
    act(() => {
      TestRenderer.create(
        <GameStoreContext.Provider value={store}>
          <WeekChangeToast />
        </GameStoreContext.Provider>,
      );
    });
    return { commit };
  }

  // A thin life: net worth is the wallet, so the threshold is easy to reason about.
  const base = () =>
    createTestGameState({ weeksLived: 100, stats: { money: 1_000 }, bankSavings: 0, items: [], realEstate: [], vehicles: [] });

  it('fires once when a week lands with cash up >= 1% of net worth', () => {
    const { commit } = mount(base());
    commit((s) => withMoney(s, 1_500, 1));
    expect(moneySounds()).toBe(1);
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    // A later commit with no new week does not repeat it.
    commit((s) => ({ ...s, stats: { ...s.stats, health: s.stats.health - 1 } }));
    expect(moneySounds()).toBe(1);
  });

  it('fires once per advanced week', () => {
    const { commit } = mount(base());
    commit((s) => withMoney(s, 1_500, 1));
    commit((s) => withMoney(s, 2_000, 1));
    expect(moneySounds()).toBe(2);
  });

  it('is silent on a week that lost money or moved under the threshold', () => {
    const { commit } = mount(createTestGameState({ weeksLived: 100, stats: { money: 100_000 } }));
    commit((s) => withMoney(s, 90_000, 1));
    commit((s) => withMoney(s, 90_010, 1));
    expect(moneySounds()).toBe(0);
    expect(mockHaptic.success).not.toHaveBeenCalled();
  });

  it('a routine payday (>= 1%, under the recurring share) gets the haptic and no sound', () => {
    const { commit } = mount(base());
    // 1_000 -> 1_020: +2% of net worth, under RECURRING_MONEY_SOUND_SHARE.
    commit((s) => withMoney(s, 1_000 + 1_000 * (RECURRING_MONEY_SOUND_SHARE * 0.4), 1));
    expect(moneySounds()).toBe(0);
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
  });

  it('a payday at the recurring share plays the money sound', () => {
    const { commit } = mount(base());
    commit((s) => withMoney(s, 1_000 + 1_000 * RECURRING_MONEY_SOUND_SHARE, 1));
    expect(moneySounds()).toBe(1);
  });

  it('is silent when cash moves without a week (a purchase, a sale screen)', () => {
    const { commit } = mount(base());
    commit((s) => withMoney(s, 5_000, 0));
    expect(moneySounds()).toBe(0);
  });

  it('still fires with the toast switched off: sound has its own setting', () => {
    const state = base();
    const { commit } = mount({ ...state, settings: { ...state.settings, notificationsEnabled: false } });
    commit((s) => withMoney(s, 1_500, 1));
    expect(moneySounds()).toBe(1);
  });
});

/**
 * The handler call sites. Their screens need the whole provider tree, an ad
 * SDK or a native alert to drive, so these pin the shape instead: exactly one
 * `cue('moneyIn'` per file, carrying a net-worth base, and never inside a
 * `setGameState` updater.
 */
const HANDLER_SITES = [
  'components/feedback/WeekChangeToast.tsx',
  'components/AdRewardOrb.tsx',
  'app/(tabs)/market.tsx',
  'components/computer/VehicleApp.tsx',
];

describe('every money cue call site', () => {
  it.each(HANDLER_SITES)('%s fires cue(moneyIn) once, with a base, outside any updater', (file) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const lines = source.split('\n').filter((l) => l.includes("cue('moneyIn'"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/netWorth:/);
    expect(lines[0]).not.toMatch(/prev\s*=>/);
    // The statement must not sit inside an updater body: no unclosed
    // `setGameState(prev =>` before it in the same function.
    const before = source.slice(0, source.indexOf(lines[0]));
    const lastUpdater = before.lastIndexOf('setGameState(prev =>');
    if (lastUpdater >= 0) {
      const span = before.slice(lastUpdater);
      expect(span.split('(').length).toBe(span.split(')').length);
    }
  });

  it('payday is marked recurring and is not player-initiated', () => {
    const line = fs
      .readFileSync(path.join(ROOT, 'components/feedback/WeekChangeToast.tsx'), 'utf8')
      .split('\n')
      .find((l) => l.includes("cue('moneyIn'"));
    expect(line).toMatch(/recurring: true/);
    expect(line).not.toMatch(/initiated:/);
  });

  it.each(HANDLER_SITES.filter((f) => !f.includes('WeekChangeToast')))(
    "%s is a player tap: initiated 'player' keeps its haptic below the threshold",
    (file) => {
      const line = fs
        .readFileSync(path.join(ROOT, file), 'utf8')
        .split('\n')
        .find((l) => l.includes("cue('moneyIn'"));
      expect(line).toMatch(/initiated: 'player'/);
      expect(line).not.toMatch(/recurring:/);
    },
  );

  it('no file plays the money sound by name: it goes through the cue map', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (/playSound\(\s*'money'\s*\)|playMoney\(/.test(src) && rel !== path.join('utils', 'soundManager.ts')) offenders.push(rel);
        }
      }
    };
    ['app', 'components', 'contexts', 'hooks', 'lib', 'utils'].forEach(walk);
    expect(offenders).toEqual([]);
  });

  it('the weekly tick never fires a cue (it must stay pure and deterministic)', () => {
    const offenders: string[] = [];
    const dir = path.join(ROOT, 'contexts', 'game', 'actions');
    const walk = (abs: string) => {
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const p = path.join(abs, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(entry.name) && /from '@\/utils\/cue'/.test(fs.readFileSync(p, 'utf8'))) offenders.push(p);
      }
    };
    walk(dir);
    expect(offenders).toEqual([]);
    expect(fs.readFileSync(path.join(ROOT, 'contexts', 'game', 'GameActionsContext.tsx'), 'utf8')).not.toMatch(/@\/utils\/cue/);
  });
});
