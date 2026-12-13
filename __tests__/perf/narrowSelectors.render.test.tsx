/**
 * Swarm 3 PERF-1 / U1-4: Home cards and the live-ops hook no longer re-render
 * on a commit that changes nothing they show.
 *
 * Each of these selected the WHOLE state (`useGameSelector((s) => s)`), so any
 * commit re-rendered them, even one that only gave `stats` a new identity with
 * the same numbers. They now derive their view inside the selector (compared
 * with `deepEqual`) or select primitives, so such a commit costs a compare.
 */
import React, { Profiler } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { useLiveOps } from '@/hooks/useLiveOps';
import LifeChapterCard from '@/components/LifeChapterCard';
import AmbitionCard from '@/components/AmbitionCard';
import ScenarioChallengeCard from '@/components/ScenarioChallengeCard';
import FamilyRecordsCard from '@/components/FamilyRecordsCard';
import WeekAheadCard from '@/components/WeekAheadCard';
import WeeklyChallengeCard from '@/components/WeeklyChallengeCard';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

function liveStore(initial: GameState): GameStore & { set: (next: GameState) => void } {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: (u) => {
      state = typeof u === 'function' ? (u as (p: GameState) => GameState)(state) : u;
      listeners.forEach((l) => l());
    },
    set(next) {
      state = next;
      listeners.forEach((l) => l());
    },
  };
}

function LiveOpsProbe() {
  useLiveOps();
  return null;
}

const CASES: [string, React.ComponentType][] = [
  ['useLiveOps', LiveOpsProbe],
  ['LifeChapterCard', LifeChapterCard],
  ['AmbitionCard', AmbitionCard],
  ['ScenarioChallengeCard', ScenarioChallengeCard],
  ['FamilyRecordsCard', FamilyRecordsCard],
  ['WeekAheadCard', WeekAheadCard],
  ['WeeklyChallengeCard', WeeklyChallengeCard],
];

describe('narrow selectors: an unrelated commit does not re-render', () => {
  it.each(CASES)('%s', (_name, Component) => {
    const state = createTestGameState({ week: 2, weeksLived: 40 });
    const store = liveStore(state);
    let commits = 0;
    act(() => {
      TestRenderer.create(
        <GameStoreContext.Provider value={store}>
          <Profiler id="probe" onRender={() => { commits += 1; }}>
            <Component />
          </Profiler>
        </GameStoreContext.Provider>,
      );
    });
    const afterMount = commits;
    // Same numbers, new identities: the shape of a commit that touched
    // nothing this component shows.
    act(() => {
      store.set({ ...store.getSnapshot(), stats: { ...store.getSnapshot().stats } });
    });
    act(() => {
      store.set({ ...store.getSnapshot() });
    });
    expect(commits).toBe(afterMount);
  });

  it('a commit that changes what a card shows still re-renders it', () => {
    const state = createTestGameState({ week: 2, weeksLived: 40 });
    const store = liveStore(state);
    let commits = 0;
    act(() => {
      TestRenderer.create(
        <GameStoreContext.Provider value={store}>
          <Profiler id="probe" onRender={() => { commits += 1; }}>
            <LiveOpsProbe />
          </Profiler>
        </GameStoreContext.Provider>,
      );
    });
    const afterMount = commits;
    act(() => {
      store.set({ ...store.getSnapshot(), weeksLived: store.getSnapshot().weeksLived + 1 });
    });
    expect(commits).toBeGreaterThan(afterMount);
  });
});
