/**
 * SAV-1 (swarm 3): `saveGame()` must not report success for a write that never
 * landed.
 *
 * The non-forced branch awaited `queueSave`, which RESOLVES `false` (never
 * rejects) when the write fails permanently, and then returned `true` anyway
 * and scheduled a cloud upload of the unsaved state. The Discord reward claim
 * and its reconciler finalize only on `saveGame() === true`, so a failed write
 * finalized the claim while the disk had neither the cash nor the flag.
 *
 * Real provider stack over a stateful AsyncStorage; only `queueSave` is forced
 * to the permanent-failure result.
 */
import React from 'react';
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState } from '@/contexts/game/types';
import { STATE_VERSION } from '@/contexts/game/initialState';
import {
  createSaveEnvelope,
  decodePersistedSaveEnvelope,
  doubleBufferLoad,
  doubleBufferSave,
} from '@/utils/saveValidation';
import { __resetLifeAutosaveSuspensionForTests } from '@/utils/autosaveSuspension';
import { queueSave } from '@/utils/saveQueue';
import { scheduleCloudBackup } from '@/services/cloudBackup';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

// The shared jest.setup AsyncStorage mock is a no-op (getItem always returns
// null), which cannot round-trip a save. A stateful in-memory store can.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  const mock = {
    getItem: jest.fn((k: string) => Promise.resolve(store.has(k) ? store.get(k)! : null)),
    setItem: jest.fn((k: string, v: string) => {
      store.set(k, String(v));
      return Promise.resolve();
    }),
    removeItem: jest.fn((k: string) => {
      store.delete(k);
      return Promise.resolve();
    }),
    clear: jest.fn(() => {
      store.clear();
      return Promise.resolve();
    }),
    getAllKeys: jest.fn(() => Promise.resolve([...store.keys()])),
    multiGet: jest.fn((ks: string[]) =>
      Promise.resolve(ks.map((k) => [k, store.has(k) ? store.get(k)! : null]))
    ),
    multiSet: jest.fn((pairs: [string, string][]) => {
      pairs.forEach(([k, v]) => store.set(k, String(v)));
      return Promise.resolve();
    }),
    multiRemove: jest.fn((ks: string[]) => {
      ks.forEach((k) => store.delete(k));
      return Promise.resolve();
    }),
  };
  return { __esModule: true, default: mock, ...mock };
});

// The pre-save backup is fire-and-forget and non-critical; keep its IO out of
// the way so nothing outlives a test.
// The queue settles `false` (it never rejects) on a permanent failure after
// its retries - the exact contract `addToQueue` documents.
jest.mock('@/utils/saveQueue', () => ({
  ...jest.requireActual('@/utils/saveQueue'),
  queueSave: jest.fn().mockResolvedValue(false),
}));
jest.mock('@/services/cloudBackup', () => ({
  ...jest.requireActual('@/services/cloudBackup'),
  scheduleCloudBackup: jest.fn(),
}));
jest.mock('@/utils/saveBackup', () => ({
  ...jest.requireActual('@/utils/saveBackup'),
  createBackupFromState: jest.fn().mockResolvedValue(undefined),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');

const { act } = TestRenderer;
const h = React.createElement;

type Probe = {
  state: GameState;
  setGameState: ReturnType<typeof useGameState>['setGameState'];
  setCurrentSlot: ReturnType<typeof useGameState>['setCurrentSlot'];
  loadGame: ReturnType<typeof useGameActions>['loadGame'];
  saveGame: ReturnType<typeof useGameActions>['saveGame'];
};

let captured: Probe | null = null;

function ProbeComponent() {
  const { gameState, setGameState, setCurrentSlot } = useGameState();
  const { loadGame, saveGame } = useGameActions();
  captured = { state: gameState, setGameState, setCurrentSlot, loadGame, saveGame };
  return null;
}

function mountGame(): { root: { unmount: () => void } } {
  captured = null;
  let root!: { unmount: () => void };
  act(() => {
    root = TestRenderer.create(
      h(UIUXProvider as React.ComponentType<{ children?: React.ReactNode }>, null,
        h(GameProvider as React.ComponentType<{ children?: React.ReactNode }>, null,
          h(ProbeComponent)))
    );
  });
  return { root };
}

function probe(): Probe {
  if (!captured) throw new Error('Probe not mounted');
  return captured;
}

/** A started life (a scenario, so the pristine-state guard does not skip it). */
function life(overrides: Parameters<typeof createTestGameState>[0] = {}): GameState {
  return createTestGameState({ scenarioId: 'rags_to_riches', ...overrides });
}

/** Write a signed save into a slot through the real envelope path. */
async function seedSlot(slot: number, state: GameState): Promise<void> {
  const envelope = createSaveEnvelope(JSON.stringify({ ...state, version: STATE_VERSION }));
  const result = await doubleBufferSave(`save_slot_${slot}`, envelope);
  if (!result.success) throw new Error(`Failed to seed slot ${slot}: ${result.error}`);
}

/** What is on disk for a slot, decoded - independent of the provider. */
async function readSlot(slot: number): Promise<GameState> {
  const loaded = await doubleBufferLoad(`save_slot_${slot}`);
  if (!loaded.data) throw new Error(`Slot ${slot} is empty`);
  const decoded = decodePersistedSaveEnvelope(loaded.data);
  if (!decoded.data) throw new Error(`Slot ${slot} did not decode`);
  return JSON.parse(decoded.data) as GameState;
}

async function load(slot: number): Promise<GameState | null> {
  let loaded: GameState | null = null;
  await act(async () => {
    loaded = await probe().loadGame(slot);
  });
  return loaded;
}



describe('saveGame and a permanently failed queued write', () => {
  jest.setTimeout(60_000);

  it('resolves false, uploads nothing, and the disk keeps the old state', async () => {
    __resetLifeAutosaveSuspensionForTests();
    await seedSlot(1, life({ stats: { ...createTestGameState().stats, money: 5000 } }));
    const mounted = mountGame();
    await load(1);
    (scheduleCloudBackup as jest.Mock).mockClear();
    (queueSave as jest.Mock).mockClear();

    let pending!: Promise<boolean>;
    act(() => {
      probe().setGameState((prev) => ({ ...prev, stats: { ...prev.stats, money: 123456 } }));
      pending = probe().saveGame();
    });
    let result: boolean | undefined;
    await act(async () => {
      result = await pending;
    });

    expect(queueSave).toHaveBeenCalled();
    expect(result).toBe(false);
    expect(scheduleCloudBackup).not.toHaveBeenCalled();
    expect((await readSlot(1)).stats.money).toBe(5000);
    act(() => mounted.root.unmount());
  });

  it('a queued write that landed still resolves true and schedules the upload', async () => {
    __resetLifeAutosaveSuspensionForTests();
    await seedSlot(2, life());
    const mounted = mountGame();
    await load(2);
    (queueSave as jest.Mock).mockResolvedValueOnce(true);
    (scheduleCloudBackup as jest.Mock).mockClear();

    let pending!: Promise<boolean>;
    act(() => {
      probe().setGameState((prev) => ({ ...prev, stats: { ...prev.stats, money: 777 } }));
      pending = probe().saveGame();
    });
    let result: boolean | undefined;
    await act(async () => {
      result = await pending;
    });

    expect(result).toBe(true);
    expect(scheduleCloudBackup).toHaveBeenCalledTimes(1);
    act(() => mounted.root.unmount());
  });
});
