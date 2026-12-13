/**
 * SAV-4 (swarm 3): a backup restore must not be undone by a journalled write
 * from the timeline it replaced.
 *
 * Writes persisted to `save_queue_persisted` at retry 1 survive a permanent
 * failure. A restore deletes the slot meta (which is then regenerated from the
 * OLDER restored blob), so the replay's only rollback guard always passed and
 * the next launch wrote the abandoned timeline over the restore. `deleteSaveSlot`
 * already discarded the slot's journal; the restore now does too.
 *
 * SAV-5 (swarm 3): deleting a slot must also forget the checkpoint sidecar's
 * session fingerprint, or restoring the same life into that slot skips the
 * sidecar write and its checkpoints are gone on reload.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import {
  createSaveEnvelope,
  decodePersistedSaveEnvelope,
  deleteSaveSlot,
  doubleBufferLoad,
  doubleBufferSave,
  shouldAllowUnsignedLegacySaves,
} from '@/utils/saveValidation';
import { createBackup, restoreFromBackup } from '@/utils/saveBackup';
import { saveQueue } from '@/utils/saveQueue';
import {
  checkpointSidecarKey,
  persistCheckpointSidecar,
  resetCheckpointSidecarSessionCache,
} from '@/utils/checkpointSidecar';
import { createCheckpoint } from '@/lib/timeMachine/checkpointSystem';

process.env.EXPO_PUBLIC_SAVE_HMAC_KEY = 'test-key-for-restore-discards-journal';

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

const SLOT = 1;

const life = (firstName: string, weeksLived: number) => ({
  ...createTestGameState({ weeksLived, scenarioId: 'rags_to_riches' }),
  userProfile: { ...createTestGameState().userProfile, firstName, lastName: 'Okonkwo' },
});

async function loadSlot(): Promise<{ userProfile: { firstName: string }; weeksLived: number } | null> {
  const { data } = await doubleBufferLoad(`save_slot_${SLOT}`, undefined, {
    allowLegacy: shouldAllowUnsignedLegacySaves(),
  });
  if (!data) return null;
  const decoded = decodePersistedSaveEnvelope(data, { allowLegacy: shouldAllowUnsignedLegacySaves() });
  return decoded.valid && typeof decoded.data === 'string' ? JSON.parse(decoded.data) : null;
}

beforeEach(() => {
  store.clear();
  resetCheckpointSidecarSessionCache();
});

describe('SAV-4: a restore discards the slot journal', () => {
  it('the next launch replay does not write the abandoned timeline over the restore', async () => {
    const backupId = await createBackup(SLOT, createSaveEnvelope(JSON.stringify(life('Mara', 300))), 'manual');
    expect(typeof backupId).toBe('string');

    // The slot moved on, and a later write of that timeline sits in the journal.
    await doubleBufferSave(`save_slot_${SLOT}`, createSaveEnvelope(JSON.stringify(life('Mara', 900))));
    store.set(
      'save_queue_persisted',
      createSaveEnvelope(
        JSON.stringify([{ id: 'j1', slot: SLOT, data: life('Mara', 950), timestamp: Date.now(), retryCount: 1 }]),
      ),
    );

    const result = await restoreFromBackup(SLOT, backupId!);
    expect(result.success).toBe(true);
    expect(store.has('save_queue_persisted')).toBe(false);

    await saveQueue.restoreOnStartup();
    await saveQueue.flushQueue?.();

    expect((await loadSlot())?.weeksLived).toBe(300);
  });
});

describe('SAV-5: deleting a slot forgets the sidecar fingerprint', () => {
  it('the same checkpoints written again after the delete land on disk', async () => {
    const cp = createCheckpoint(createTestGameState({ weeksLived: 520, lineageId: 'sav5-life' }), 'Age 28');
    await persistCheckpointSidecar(SLOT, [cp]);
    expect(store.has(checkpointSidecarKey(SLOT))).toBe(true);

    await deleteSaveSlot(SLOT);
    expect(store.has(checkpointSidecarKey(SLOT))).toBe(false);

    await persistCheckpointSidecar(SLOT, [cp]);
    expect(store.has(checkpointSidecarKey(SLOT))).toBe(true);
  });
});
