/**
 * TICK-3: after Next Week, the save must persist the state React COMMITTED.
 *
 * The tick captured the inner updater's return (`postTickState`) and, after a
 * macrotask yield, wrote it into `gameStateRef`. But the wrapped setter commits
 * a NEW object - `ratchetWealthPeak({...newState, updatedAt})` - and the ref
 * sync effect had already published that one. Overwriting it with the
 * uncommitted object meant the post-tick `saveGame` persisted a state whose
 * `lifetimeStatistics.peakNetWorth` missed this week's ratchet.
 *
 * Driven through the real provider: a week whose income lifts liquid cash above
 * the recorded peak, then the payload handed to the save queue is compared with
 * the committed state.
 */

/* eslint-disable import/first -- jest.mock goes above the imports, matching the stress suites. */

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(true),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/utils/saveBackup', () => ({
  ...jest.requireActual('@/utils/saveBackup'),
  createBackupFromState: jest.fn().mockResolvedValue(null),
}));

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState } from '@/contexts/game/types';
import { queueSave } from '@/utils/saveQueue';

const { act } = TestRenderer;
const h = React.createElement;

let captured: {
  state: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  game: ReturnType<typeof useGameActions>;
} | null = null;

function ProbeComponent() {
  const { gameState, setGameState } = useGameState();
  const game = useGameActions();
  captured = { state: gameState, setGameState, game };
  return null;
}

describe('TICK-3: the post-tick save persists the committed state', () => {
  jest.setTimeout(60000);

  it('carries the ratcheted peakNetWorth of the committed state', async () => {
    let root: { unmount: () => void } | undefined;
    act(() => {
      root = TestRenderer.create(
        h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent))),
      );
    });
    try {
      act(() => captured!.setGameState((prev) => ({
        ...prev,
        scenarioId: 'rags_to_riches',
        lineageId: 'tick3-ref-test',
        weeksLived: 300,
        date: { ...prev.date, age: 30, year: 2035 },
        stats: { ...prev.stats, money: 50_000, health: 80, happiness: 80, energy: 50, fitness: 50 },
        loans: [],
        // A paid job is this week's income.
        currentJob: prev.careers[0]?.id,
        careers: prev.careers.map((c, i) => (i === 0 ? { ...c, applied: true, accepted: true, level: 0 } : c)),
      })));
      const before = captured!.state;
      const peakBefore = before.lifetimeStatistics?.peakNetWorth ?? 0;

      jest.mocked(queueSave).mockClear();
      // Outside act(), so React flushes the commit and its passive effects (the
      // ref sync) on its own schedule - BEFORE nextWeek's macrotask yield, as
      // in the app. Inside act() the effects wait for the act scope, which
      // hides the overwrite this test is about.
      const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      const prevActEnv = g.IS_REACT_ACT_ENVIRONMENT;
      g.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        await captured!.game.nextWeek();
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        g.IS_REACT_ACT_ENVIRONMENT = prevActEnv;
      }

      const committed = captured!.state;
      expect(committed.weeksLived).toBe(301);
      const committedPeak = committed.lifetimeStatistics?.peakNetWorth ?? 0;
      // The week has to actually raise the mark, or the test proves nothing.
      expect(committedPeak).toBeGreaterThan(peakBefore);

      const calls = jest.mocked(queueSave).mock.calls;
      expect(calls.length).toBeGreaterThan(0);
      const persisted = calls[calls.length - 1][1] as GameState;
      expect(persisted.weeksLived).toBe(301);
      expect(persisted.lifetimeStatistics?.peakNetWorth).toBe(committedPeak);
    } finally {
      act(() => root?.unmount());
    }
  });
});
