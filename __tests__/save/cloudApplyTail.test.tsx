/**
 * SAVE-5: applying a cloud state is more than `setGameState`.
 *
 * The stock board is module-level state shared by every slot, so swapping the
 * GameState alone left this device's market in place: the portfolio was valued
 * at the wrong prices and the next tick walked on from this board, overwriting
 * the cloud copy's market for good. "Keep Cloud Version" also left the pending
 * cloud upload (armed with the LOCAL state) in place and never persisted the
 * chosen state.
 *
 * Both paths must now: disarm the pending upload, sync the board to the cloud
 * copy's `stocks.savedMarketPrices`, and persist.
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

const mockCloud = {
  state: null as unknown,
};
jest.mock('@/services/cloudBackup', () => ({
  ...jest.requireActual('@/services/cloudBackup'),
  isCloudBackupEnabled: jest.fn(() => true),
  fetchCloudRestoreCandidate: jest.fn(async () => ({
    status: 'applied',
    state: mockCloud.state,
    localWeeks: 300,
    remoteWeeks: 320,
    message: 'restored',
  })),
  resetCloudBackupSchedule: jest.fn(),
  scheduleCloudBackup: jest.fn(),
  backUpNow: jest.fn(),
}));

jest.mock('@/lib/economy/stockMarket', () => {
  const actual = jest.requireActual('@/lib/economy/stockMarket');
  return { ...actual, restoreStockPrices: jest.fn(actual.restoreStockPrices) };
});

let mockConflictCallback: ((conflict: unknown) => void) | null = null;
jest.mock('@/services/CloudSyncService', () => ({
  getCloudSyncService: () => ({
    resumeSync: jest.fn(),
    pauseSync: jest.fn(),
    setConflictCallback: (cb: (conflict: unknown) => void) => { mockConflictCallback = cb; },
  }),
}));

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RN = require('react-native');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState } from '@/contexts/game/types';
import { resetCloudBackupSchedule } from '@/services/cloudBackup';
import { restoreStockPrices } from '@/lib/economy/stockMarket';
import { forceSave } from '@/utils/saveQueue';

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

const CLOUD_PRICES = { AAPL: { price: 777, dividendYield: 0.01 }, MSFT: { price: 555, dividendYield: 0.02 } };

function mount(): { unmount: () => void } {
  let root!: { unmount: () => void };
  act(() => {
    root = TestRenderer.create(
      h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent))),
    );
  });
  act(() => captured!.setGameState((prev) => ({
    ...prev,
    scenarioId: 'rags_to_riches',
    lineageId: 'save5-local',
    weeksLived: 300,
  })));
  return root;
}

function cloudCopy(): GameState {
  const live = captured!.state;
  return {
    ...live,
    lineageId: 'save5-local',
    weeksLived: 320,
    stats: { ...live.stats, money: 123_456 },
    stocks: { ...(live.stocks ?? { holdings: [], watchlist: [] }), savedMarketPrices: CLOUD_PRICES } as GameState['stocks'],
  };
}

/** Let a promise that waits on React commits finish, flushing act between polls. */
async function settle<T>(pending: Promise<T>): Promise<T> {
  let complete = false;
  void pending.finally(() => { complete = true; });
  for (let i = 0; i < 150 && !complete; i++) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
  if (!complete) throw new Error('cloud apply did not settle');
  return pending;
}

function lastBoardRestore(): unknown {
  const calls = jest.mocked(restoreStockPrices).mock.calls;
  return calls.length > 0 ? calls[calls.length - 1][0] : 'never called';
}

describe('SAVE-5: cloud apply paths run the full foreign-state tail', () => {
  jest.setTimeout(60000);

  beforeEach(() => {
    jest.mocked(resetCloudBackupSchedule).mockClear();
    jest.mocked(restoreStockPrices).mockClear();
    jest.mocked(forceSave).mockClear();
  });

  it('"Restore from cloud" syncs the stock board to the cloud copy', async () => {
    const root = mount();
    try {
      mockCloud.state = cloudCopy();
      let pending!: Promise<unknown>;
      act(() => { pending = captured!.game.restoreFromCloud(); });
      await settle(pending);
      expect(jest.mocked(resetCloudBackupSchedule)).toHaveBeenCalledTimes(1);
      expect(lastBoardRestore()).toEqual(CLOUD_PRICES);
      expect(captured!.state.weeksLived).toBe(320);
    } finally {
      act(() => root.unmount());
    }
  });

  it('"Keep Cloud Version" disarms the upload, syncs the board and persists', async () => {
    const root = mount();
    try {
      // The conflict callback is registered when the app returns to the foreground.
      const appStateCalls = jest.mocked(RN.AppState.addEventListener).mock.calls as [string, (s: string) => void][];
      const onChange = appStateCalls[appStateCalls.length - 1][1];
      act(() => { onChange('active'); });
      expect(mockConflictCallback).not.toBeNull();

      jest.mocked(RN.Alert.alert).mockClear();
      act(() => { mockConflictCallback!({ remoteState: cloudCopy() }); });
      const alertCalls = jest.mocked(RN.Alert.alert).mock.calls as unknown[][];
      const buttons = alertCalls[alertCalls.length - 1][2] as { text: string; onPress: () => Promise<void> }[];
      const keepCloud = buttons.find((b) => b.text === 'Keep Cloud Version')!;

      let pending!: Promise<void>;
      act(() => { pending = keepCloud.onPress(); });
      await settle(pending);

      expect(captured!.state.weeksLived).toBe(320);
      expect(jest.mocked(resetCloudBackupSchedule)).toHaveBeenCalledTimes(1);
      expect(lastBoardRestore()).toEqual(CLOUD_PRICES);
      const saves = jest.mocked(forceSave).mock.calls;
      expect(saves.length).toBeGreaterThan(0);
      expect((saves[saves.length - 1][1] as GameState).weeksLived).toBe(320);
    } finally {
      act(() => root.unmount());
    }
  });
});
