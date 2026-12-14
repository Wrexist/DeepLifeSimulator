/**
 * Immersive 2 Stage C cleanup (IM3-01): a milestone shown as a sheet does not
 * also show its banner. The tick's flush drops the matching notification id
 * (static check below; the fold rule itself is unit-tested in
 * lifeMilestones.test.ts) and the smart ticker drops its Millionaire banner
 * for the week the first-million sheet takes, while still recording it as
 * shown so it never fires later.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import SmartNotificationTicker from '@/components/SmartNotificationTicker';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import {
  lifeMilestoneSnapshot,
  observeLifeMilestones,
  pendingLifeMilestone,
  recordLifeMilestonePresented,
  resetLifeMilestones,
} from '@/lib/moments/lifeMilestones';
import { lifeKeyOf } from '@/lib/moments/sessionMoments';
import { smartNotificationSystem } from '@/utils/smartNotifications';
import { createTestGameState } from '../helpers/createTestGameState';

const ROOT = path.join(__dirname, '..', '..');

function store(initial: GameState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const s: GameStore = {
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: (u) => {
      state = typeof u === 'function' ? u(state) : u;
      listeners.forEach((fn) => fn());
    },
  };
  const commit = (next: GameState) => act(() => s.setGameState(next));
  return { s, commit, get: () => state };
}

/** A life one week before its first million, with money in hand next week. */
function lives() {
  const base = createTestGameState();
  const before: GameState = {
    ...base,
    weeksLived: 300,
    stats: { ...base.stats, money: 900_000 },
    shownNotificationIds: [],
    lifetimeStatistics: { ...base.lifetimeStatistics!, peakNetWorth: 900_000 },
  };
  const after: GameState = {
    ...before,
    weeksLived: 301,
    stats: { ...before.stats, money: 1_200_000 },
    lifetimeStatistics: { ...before.lifetimeStatistics!, peakNetWorth: 1_200_000, peakNetWorthWeek: 301 },
  };
  return { before, after };
}

beforeEach(() => {
  jest.useFakeTimers();
  resetLifeMilestones();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function run(observeSheet: boolean, presented = true) {
  const show = jest.spyOn(smartNotificationSystem, 'showNotification').mockImplementation(() => {});
  const { before, after } = lives();
  const { s, commit, get } = store(before);
  if (observeSheet) observeLifeMilestones(lifeMilestoneSnapshot(before));
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(
      <GameStoreContext.Provider value={s}>
        <SmartNotificationTicker />
      </GameStoreContext.Provider>,
    );
  });
  if (observeSheet) {
    observeLifeMilestones(lifeMilestoneSnapshot(after));
    expect(pendingLifeMilestone(lifeKeyOf(after))?.kind).toBe('first-million');
    // The sheet holds the slot (LifeMilestones records the grant).
    if (presented) recordLifeMilestonePresented(lifeKeyOf(after), 'first-million');
  }
  commit(after);
  act(() => { jest.advanceTimersByTime(1700); });
  r.unmount();
  return { show, state: get() };
}

describe('smart ticker: Millionaire banner folds into the first-million sheet', () => {
  it('the week the sheet shows, the banner does not, and it is still recorded as shown', () => {
    const { show, state } = run(true);
    expect(show.mock.calls.filter(([n]) => n.id === 'first_million')).toHaveLength(0);
    expect(state.shownNotificationIds).toContain('first_million');
  });

  it('P2-1: a sheet still pending (deferred by the budget, never granted) keeps the banner', () => {
    const { show } = run(true, false);
    expect(show.mock.calls.filter(([n]) => n.id === 'first_million')).toHaveLength(1);
  });

  it('with no sheet for that week (the watcher never saw it), the banner shows as before', () => {
    const { show } = run(false);
    expect(show.mock.calls.filter(([n]) => n.id === 'first_million')).toHaveLength(1);
  });
});

describe('tick flush: folds the sheet milestone banners, with no cue in the tick', () => {
  const src = fs.readFileSync(path.join(ROOT, 'contexts/game/GameActionsContext.tsx'), 'utf8');
  it('filters the flushed notifications through lifeMilestoneFoldsBanner', () => {
    expect(src).toMatch(/uniqueNotifications\.filter\(\(n\) => !lifeMilestoneFoldsBanner\(/);
    expect(src).toMatch(/for \(const n of toShow\)/);
  });
  it('does not import cue', () => {
    expect(src).not.toMatch(/from '@\/utils\/cue'/);
  });
});
