/**
 * SAV-4 second half (swarm 3 F1a-1). A cloud restore into a slot wrote the
 * restored blob but left that slot's queued and journalled saves in place. They
 * belong to the timeline the restore replaced, and the next launch's replay
 * wrote them back over the restore. `restoreFromBackup` already discards them;
 * the cloud path now does the same, after the write and never before it.
 */
import { createTestGameState } from '../helpers/createTestGameState';

const calls: string[] = [];
const mockDownloadState = jest.fn(async () => null as unknown);
const mockForceSave = jest.fn(async (slot: number, _data: unknown) => {
  calls.push(`forceSave:${slot}`);
});
const mockDiscardSlot = jest.fn(async (slot: number) => {
  calls.push(`discardSlot:${slot}`);
});

jest.mock('@/utils/saveQueue', () => ({
  forceSave: (slot: number, data: unknown) => mockForceSave(slot, data),
  queueSave: jest.fn(async () => {}),
  saveQueue: { discardSlot: (slot: number) => mockDiscardSlot(slot) },
}));
jest.mock('@/utils/saveSlotMeta', () => ({
  deleteSaveSlotMeta: jest.fn(async () => {}),
}));
jest.mock('@/utils/autosaveSuspension', () => ({
  isLifeAutosaveSuspended: () => false,
  lifeAutosaveSuspendReason: () => 'test',
  resumeLifeAutosave: jest.fn(),
  suspendLifeAutosave: jest.fn(),
}));
jest.mock('@/services/CloudSyncService', () => ({
  getCloudSyncService: () => ({
    queueSync: jest.fn(async () => {}),
    backupNow: jest.fn(async () => ({ success: true })),
    downloadState: mockDownloadState,
    getLastBackupAt: jest.fn(async () => 0),
  }),
}));

type CloudBackupModule = typeof import('@/services/cloudBackup');

function loadCloudBackup(): CloudBackupModule {
  let mod!: CloudBackupModule;
  const previous = { ...process.env };
  Object.assign(process.env, {
    EXPO_PUBLIC_ENABLE_CLOUD_SAVE: 'true',
    EXPO_PUBLIC_CLOUD_SAVE_URL: 'https://example.test/functions/v1',
    EXPO_PUBLIC_CLOUD_AUTH_TOKEN: 'test-token',
  });
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('@/services/cloudBackup');
    });
  } finally {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('EXPO_PUBLIC_')) delete process.env[key];
    }
    Object.assign(process.env, previous);
  }
  return mod;
}

describe('cloud restore into a slot discards that slot\'s queued saves', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    calls.length = 0;
  });

  it('discards the slot after the restored blob is written', async () => {
    const mod = loadCloudBackup();
    mockDownloadState.mockResolvedValueOnce(createTestGameState({ weeksLived: 800 }));

    const outcome = await mod.restoreCloudSaveToSlot(2, 100);

    expect(outcome).toMatchObject({ status: 'applied', persisted: true });
    expect(mockDiscardSlot).toHaveBeenCalledWith(2);
    expect(calls).toEqual(['forceSave:2', 'discardSlot:2']);
  });

  it('does not discard when the write fails (the old timeline is still the one on disk)', async () => {
    const mod = loadCloudBackup();
    mockDownloadState.mockResolvedValueOnce(createTestGameState({ weeksLived: 800 }));
    mockForceSave.mockRejectedValueOnce(new Error('disk full'));

    const outcome = await mod.restoreCloudSaveToSlot(2, 100);

    expect(outcome.status).toBe('error');
    expect(mockDiscardSlot).not.toHaveBeenCalled();
  });

  it('still reports the restore as persisted when the discard itself fails', async () => {
    const mod = loadCloudBackup();
    mockDownloadState.mockResolvedValueOnce(createTestGameState({ weeksLived: 800 }));
    mockDiscardSlot.mockRejectedValueOnce(new Error('storage busy'));

    const outcome = await mod.restoreCloudSaveToSlot(2, 100);

    expect(outcome).toMatchObject({ status: 'applied', persisted: true });
  });
});
