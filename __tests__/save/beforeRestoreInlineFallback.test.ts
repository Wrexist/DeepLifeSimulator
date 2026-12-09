/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * N6: a failed `before_restore` write with inlined checkpoints falls back to
 * the raw slot bytes instead of dropping the safety copy silently.
 *
 * `withSidecarCheckpointsInline` makes the pre-restore snapshot larger (up to
 * three checkpoint snapshots inline). `restoreFromBackup` used to call
 * `createBackup(...).catch(() => null)` once, so if that larger payload did not
 * land, the restore went ahead with no copy of the state it discarded.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../helpers/statefulAsyncStorage').createStatefulAsyncStorageMock(),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { queueSave, saveQueue } from '@/utils/saveQueue';
import { createManualBackup, listBackups, loadBackup, restoreFromBackup } from '@/utils/saveBackup';
import { resetCheckpointSidecarSessionCache } from '@/utils/checkpointSidecar';
import { decodePersistedSaveEnvelope } from '@/utils/saveValidation';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

type Checkpoint = NonNullable<GameState['checkpoints']>[number];

const SLOT = 2;

function cp(weeksLived: number): Checkpoint {
  return {
    id: `cp_n6_${weeksLived}`,
    label: `Age ${18 + Math.floor(weeksLived / 52)}`,
    weeksLived,
    age: 18 + Math.floor(weeksLived / 52),
    timestamp: 1_700_000_000_000 + weeksLived,
    snapshot: { weeksLived, lifeStartWeek: 0, lineageId: 'life-N6', generationNumber: 1 } as Checkpoint['snapshot'],
  };
}

function life(weeksLived: number, checkpoints: Checkpoint[]): GameState {
  return createTestGameState({
    scenarioId: 'rags_to_riches',
    lineageId: 'life-N6',
    generationNumber: 1,
    lifeStartWeek: 0,
    weeksLived,
    checkpoints,
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  resetCheckpointSidecarSessionCache();
  saveQueue.clearQueue();
});

describe('before_restore snapshot (N6)', () => {
  it('retries with the raw slot bytes when the inline-checkpoint copy fails to write', async () => {
    await queueSave(SLOT, life(300, [cp(156), cp(208)]));
    const made = await createManualBackup(SLOT, 'restore target');
    expect(made.success).toBe(true);

    const LATER = [cp(312), cp(364)];
    await queueSave(SLOT, life(420, LATER));

    // Refuse any backup write that carries the outgoing life's inlined
    // checkpoints - the larger payload N6 is about.
    // `setItem` is already a jest.fn in the stateful mock, so wrap its own
    // implementation rather than spying (a spy on a mock returns the mock).
    const setItem = AsyncStorage.setItem as unknown as jest.Mock;
    const realImpl = setItem.getMockImplementation()!;
    setItem.mockClear();
    setItem.mockImplementation(async (key: string, value: string) => {
      if (key.startsWith('save_backup_') && value.includes('cp_n6_312')) {
        throw new Error('simulated I/O failure');
      }
      return realImpl(key, value);
    });

    let restored: Awaited<ReturnType<typeof restoreFromBackup>>;
    try {
      restored = await restoreFromBackup(SLOT, made.backupId!, 'recovery');
    } finally {
      setItem.mockImplementation(realImpl);
    }
    expect(restored.error).toBeUndefined();
    expect(restored.success).toBe(true);

    // The inline copy was attempted (and refused)...
    expect(
      setItem.mock.calls.some(([key, value]: [string, string]) => key.startsWith('save_backup_') && value.includes('cp_n6_312')),
    ).toBe(true);

    // ...and a pre-restore safety copy still exists: the raw slot bytes.
    const beforeRestore = (await listBackups(SLOT)).filter((b) => b.reason === 'before_restore');
    expect(beforeRestore).toHaveLength(1);
    const backup = await loadBackup(beforeRestore[0].id);
    const decoded = decodePersistedSaveEnvelope(backup!.data, { allowLegacy: false });
    expect(decoded.valid).toBe(true);
    const state = JSON.parse(decoded.data!) as GameState;
    expect(state.weeksLived).toBe(420);
    expect(state.checkpoints).toBeUndefined();
  });

  it('writes only once when the inline copy lands', async () => {
    await queueSave(SLOT, life(300, [cp(156)]));
    const made = await createManualBackup(SLOT, 'restore target');
    await queueSave(SLOT, life(420, [cp(312)]));

    const restored = await restoreFromBackup(SLOT, made.backupId!, 'recovery');
    expect(restored.success).toBe(true);
    const beforeRestore = (await listBackups(SLOT)).filter((b) => b.reason === 'before_restore');
    expect(beforeRestore).toHaveLength(1);
  });
});
