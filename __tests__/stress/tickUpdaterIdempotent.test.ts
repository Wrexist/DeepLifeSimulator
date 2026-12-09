/**
 * TICK-4: the old-age death roll must decide from the CURRENT updater pass.
 *
 * The roll used to be gated on the outer `deathTriggered` closure variable,
 * which the updater itself sets. If React runs the updater twice (StrictMode
 * in development, a rebased render), the first pass set `deathTriggered`, the
 * second - committed - pass skipped the roll, and the character lived while
 * the post-tick path believed they had died (no save, notifications dropped).
 *
 * Driven through the real provider under StrictMode with a pending update
 * queued first, so React has to run the nextWeek updater during render, where
 * StrictMode invokes it twice. The old-age roll is forced lethal.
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
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

// Force the old-age roll lethal; every other roll keeps its real value.
jest.mock('@/utils/seededRoll', () => {
  const actual = jest.requireActual('@/utils/seededRoll');
  return {
    ...actual,
    makeLifeRoll: (state: unknown, weeksLived: number) => {
      const roll = actual.makeLifeRoll(state, weeksLived);
      return (key: string) => (key === 'old-age-death' ? 0 : roll(key));
    },
  };
});

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState } from '@/contexts/game/types';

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

describe('TICK-4: the old-age roll survives a double-invoked updater', () => {
  jest.setTimeout(60000);

  it('the committed pass still dies of old age', () => {
    captured = null;
    let root: { unmount: () => void } | undefined;
    act(() => {
      root = TestRenderer.create(
        h(React.StrictMode, null,
          h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent)))),
      );
    });
    try {
      act(() => captured!.setGameState((prev) => ({
        ...prev,
        lineageId: 'tick4-old-age',
        weeksLived: 4000,
        date: { ...prev.date, age: 115, year: 2090 },
        stats: { ...prev.stats, money: 1000, health: 80, happiness: 80, energy: 50, fitness: 50 },
        goldUpgrades: {},
        showDeathPopup: false,
        deathReason: undefined,
      })));

      act(() => {
        // A pending update on the fiber means nextWeek's updater is not run
        // eagerly at dispatch; React runs it during render, twice in StrictMode.
        captured!.setGameState((prev) => ({ ...prev }));
        captured!.game.nextWeek();
      });

      const state = captured!.state;
      expect(state.showDeathPopup).toBe(true);
      expect(state.deathReason).toBe('age');
    } finally {
      act(() => root?.unmount());
    }
  });
});
