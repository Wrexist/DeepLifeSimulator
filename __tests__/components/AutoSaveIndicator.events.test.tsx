/**
 * PERF-5: AutoSaveIndicator used to poll `saveQueue.getStatus()` every 2s for
 * the whole session. It now subscribes to the queue and is told when a save is
 * enqueued, starts, and lands - so an idle app never wakes it.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { saveQueue, queueSave } from '@/utils/saveQueue';
import AutoSaveIndicator from '@/components/AutoSaveIndicator';

const store = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (store.has(k) ? store.get(k)! : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      store.delete(k);
    }),
    multiRemove: jest.fn(async (ks: string[]) => ks.forEach((k) => store.delete(k))),
    getAllKeys: jest.fn(async () => Array.from(store.keys())),
  },
}));

let releaseWrite: (() => void) | null = null;
const doubleBufferSave = jest.fn(async () => {
  await new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });
  return { success: true as const };
});

jest.mock('@/utils/saveValidation', () => ({
  createSaveEnvelope: (s: string) => s,
  decodePersistedSaveEnvelope: (s: string) => ({ valid: true, data: s, format: 'v2' }),
  doubleBufferSave: (...args: unknown[]) =>
    (doubleBufferSave as unknown as (...a: unknown[]) => Promise<unknown>)(...args),
  isSaveSigningConfigError: () => false,
  isPristineUnstartedState: () => false,
  SAVE_SIGNING_CONFIG_ERROR_CODE: 'SAVE_SIGNING_CONFIG_ERROR',
}));

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: () => ({ autoSave: true, darkMode: false }),
  shallowEqual: () => true,
}));

const takeRelease = (): (() => void) | null => releaseWrite;

const settleEventLoop = async () => {
  for (let i = 0; i < 12; i += 1) await new Promise((r) => setTimeout(r, 0));
};

function textOf(r: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(r.toJSON() ?? '');
}

beforeEach(() => {
  store.clear();
  releaseWrite = null;
  doubleBufferSave.mockClear();
  saveQueue.clearQueue();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('AutoSaveIndicator is event-driven', () => {
  it('does not read the queue status at all while idle', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(saveQueue, 'getStatus');
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<AutoSaveIndicator />);
    });
    spy.mockClear();
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(spy).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('shows Saving while a queued save is in flight, then Saved when it lands', async () => {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      r = TestRenderer.create(<AutoSaveIndicator />);
    });
    expect(textOf(r)).not.toContain('Saving');

    let done!: Promise<boolean>;
    await act(async () => {
      done = queueSave(1, { stats: { money: 10, gems: 0 }, weeksLived: 120, version: 43 });
      await settleEventLoop();
    });
    expect(textOf(r)).toContain('Saving...');

    await act(async () => {
      takeRelease()?.();
      await done;
      await settleEventLoop();
    });
    expect(textOf(r)).toContain('Saved');
    expect(textOf(r)).not.toContain('Saving');
    act(() => r.unmount());
  });

  it('stops listening on unmount', () => {
    const listeners = (saveQueue as unknown as { statusListeners: Set<() => void> }).statusListeners;
    const before = listeners.size;
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<AutoSaveIndicator />);
    });
    expect(listeners.size).toBe(before + 1);
    act(() => r.unmount());
    expect(listeners.size).toBe(before);
  });
});
