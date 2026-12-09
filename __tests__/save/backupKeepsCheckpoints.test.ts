/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * SAVE-2: backups built from SLOT bytes keep the life's Time Machine checkpoints.
 *
 * Every slot write strips `checkpoints` into the per-slot signed sidecar, so the
 * slot envelope that a manual backup, a `before_overwrite` snapshot and a
 * `before_restore` snapshot copy has none. Restoring one of them reattached
 * whatever the sidecar held at RESTORE time: nothing after a new life replaced
 * the slot, the wrong years after the same life played on, or - since every
 * life starting at 18 has `lifeStartWeek` 0 - ANOTHER life's checkpoints.
 *
 * Fix: the three slot-derived backups inline the sidecar's checkpoints, and the
 * load filter also compares `lineageId` / `generationNumber`.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../helpers/statefulAsyncStorage').createStatefulAsyncStorageMock(),
);

import { queueSave, saveQueue } from '@/utils/saveQueue';
import {
  createManualBackup,
  listBackups,
  loadBackup,
  restoreFromBackup,
  snapshotOutgoingSave,
} from '@/utils/saveBackup';
import { filterCheckpointsForState, resetCheckpointSidecarSessionCache } from '@/utils/checkpointSidecar';
import { decodePersistedSaveEnvelope } from '@/utils/saveValidation';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

type Checkpoint = NonNullable<GameState['checkpoints']>[number];

const SLOT = 3;

function cp(weeksLived: number, lineageId: string, generationNumber = 1, lifeStartWeek = 0): Checkpoint {
  return {
    id: `cp_${lineageId}_${weeksLived}`,
    label: `Age ${18 + Math.floor(weeksLived / 52)}`,
    weeksLived,
    age: 18 + Math.floor(weeksLived / 52),
    timestamp: 1_700_000_000_000 + weeksLived,
    snapshot: { weeksLived, lifeStartWeek, lineageId, generationNumber } as Checkpoint['snapshot'],
  };
}

function life(weeksLived: number, checkpoints: Checkpoint[]): GameState {
  return createTestGameState({
    scenarioId: 'rags_to_riches',
    lineageId: 'life-A',
    generationNumber: 1,
    lifeStartWeek: 0,
    weeksLived,
    checkpoints,
  });
}

async function backupState(backupId: string): Promise<GameState> {
  const backup = await loadBackup(backupId);
  expect(backup).not.toBeNull();
  const decoded = decodePersistedSaveEnvelope(backup!.data, { allowLegacy: false });
  expect(decoded.valid).toBe(true);
  return JSON.parse(decoded.data!);
}

const ids = (cps: Checkpoint[] | undefined) => (cps ?? []).map((c) => c.id);

beforeEach(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  await AsyncStorage.clear();
  resetCheckpointSidecarSessionCache();
  saveQueue.clearQueue();
});

describe('slot-derived backups inline the sidecar checkpoints', () => {
  const CPS = [cp(156, 'life-A'), cp(208, 'life-A'), cp(260, 'life-A')];

  it('a manual backup carries them', async () => {
    await queueSave(SLOT, life(300, CPS));
    const made = await createManualBackup(SLOT, 'test');
    expect(made.success).toBe(true);
    expect(ids((await backupState(made.backupId!)).checkpoints)).toEqual(ids(CPS));
  });

  it('a before_overwrite snapshot carries them', async () => {
    await queueSave(SLOT, life(300, CPS));
    const id = await snapshotOutgoingSave(SLOT);
    expect(id).not.toBeNull();
    expect(ids((await backupState(id!)).checkpoints)).toEqual(ids(CPS));
  });

  it('the before_restore snapshot carries them', async () => {
    await queueSave(SLOT, life(300, CPS));
    const made = await createManualBackup(SLOT, 'restore target');
    expect(made.success).toBe(true);

    // Play on: the sidecar now holds later years.
    const LATER = [cp(312, 'life-A'), cp(364, 'life-A'), cp(416, 'life-A')];
    await queueSave(SLOT, life(420, LATER));

    const restored = await restoreFromBackup(SLOT, made.backupId!, 'recovery');
    expect(restored.success).toBe(true);
    // The restored manual backup brought its own rewind targets...
    expect(ids(restored.state.checkpoints)).toEqual(ids(CPS));

    // ...and the outgoing state's snapshot kept the later ones.
    const beforeRestore = (await listBackups(SLOT)).find((b) => b.reason === 'before_restore');
    expect(beforeRestore).toBeDefined();
    expect(ids((await backupState(beforeRestore!.id)).checkpoints)).toEqual(ids(LATER));
  });
});

describe('filterCheckpointsForState refuses another life with the same lifeStartWeek', () => {
  it('drops a checkpoint from a different lineage', () => {
    const fromB = [cp(52, 'life-B'), cp(104, 'life-B')];
    expect(
      filterCheckpointsForState(fromB, { weeksLived: 800, lifeStartWeek: 0, lineageId: 'life-A', generationNumber: 1 }),
    ).toEqual([]);
  });

  it('drops a checkpoint from another generation of the same lineage (parent vs heir)', () => {
    const parent = [cp(52, 'life-A', 1)];
    expect(
      filterCheckpointsForState(parent, { weeksLived: 800, lifeStartWeek: 0, lineageId: 'life-A', generationNumber: 2 }),
    ).toEqual([]);
  });

  it('keeps the same life, and does not judge a pre-v54 template lineage', () => {
    const same = cp(52, 'life-A', 1);
    const legacy = cp(104, 'initial-lineage', 1);
    expect(
      filterCheckpointsForState([same, legacy], { weeksLived: 800, lifeStartWeek: 0, lineageId: 'life-A', generationNumber: 1 }),
    ).toEqual([same, legacy]);
  });
});
