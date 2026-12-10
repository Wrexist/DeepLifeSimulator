/**
 * SAVE-7: a pending auto-backup must upload to the slot its state was SAVED to.
 *
 * `scheduleCloudBackup` holds the state for up to 5 minutes. The service used
 * to resolve the slot from `currentSlot` in storage at UPLOAD time, so loading
 * slot 2 inside that window uploaded slot 1's life as `slot_2`, and
 * `probeCloudSlot(2)` could then offer that other life as a restore.
 *
 * Real `cloudBackup` + real `CloudSyncService`; only the transport, storage
 * and the suspension gate are mocked.
 */
import { createTestGameState } from '../helpers/createTestGameState';

interface UploadCallPayload {
  slotId: string;
  state: { weeksLived?: number };
}
const mockUploadGameState = jest.fn(async (_save: UploadCallPayload) => ({ success: true }));
jest.mock('@/lib/progress/cloud', () => ({
  uploadGameState: (save: UploadCallPayload) => mockUploadGameState(save),
  downloadGameState: jest.fn(async () => null),
  getCloudSyncStatus: () => ({ disabled: false, failureCount: 0, notificationShown: false }),
}));

const mockStorage = new Map<string, string>();
jest.mock('@/utils/safeStorage', () => ({
  safeGetItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  safeSetItem: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
    return true;
  }),
}));

jest.mock('@/utils/autosaveSuspension', () => ({
  isLifeAutosaveSuspended: () => false,
  lifeAutosaveSuspendReason: () => 'test',
  resumeLifeAutosave: jest.fn(),
  suspendLifeAutosave: jest.fn(),
}));

type CloudBackupModule = typeof import('@/services/cloudBackup');
type CloudSyncModule = typeof import('@/services/CloudSyncService');

function loadModules(): { backup: CloudBackupModule; sync: CloudSyncModule } {
  const previous = { ...process.env };
  Object.assign(process.env, {
    EXPO_PUBLIC_ENABLE_CLOUD_SAVE: 'true',
    EXPO_PUBLIC_CLOUD_SAVE_URL: 'https://example.test/functions/v1',
    EXPO_PUBLIC_CLOUD_AUTH_TOKEN: 'test-token',
  });
  let backup!: CloudBackupModule;
  let sync!: CloudSyncModule;
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      backup = require('@/services/cloudBackup');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sync = require('@/services/CloudSyncService');
    });
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in previous)) delete process.env[key];
    }
    Object.assign(process.env, previous);
  }
  return { backup, sync };
}

async function waitForUpload(): Promise<void> {
  for (let i = 0; i < 50 && mockUploadGameState.mock.calls.length === 0; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

describe('SAVE-7: auto-backup slot binding', () => {
  beforeEach(() => {
    mockUploadGameState.mockClear();
    mockStorage.clear();
    mockStorage.set('cloud_user_id', 'device_slotbind');
  });

  it('uploads to the slot bound at schedule time, not the slot loaded since', async () => {
    const { backup } = loadModules();
    expect(backup.isCloudBackupEnabled()).toBe(true);

    mockStorage.set('currentSlot', '1');
    backup.scheduleCloudBackup(createTestGameState({ weeksLived: 900 }), 1);
    // The player loads slot 2 before the armed upload fires.
    mockStorage.set('currentSlot', '2');

    await waitForUpload();
    backup.resetCloudBackupSchedule();

    expect(mockUploadGameState).toHaveBeenCalledTimes(1);
    expect(mockUploadGameState.mock.calls[0][0].slotId).toBe('slot_1');
    expect(mockUploadGameState.mock.calls[0][0].state.weeksLived).toBe(900);
  });

  it('a later save in the window replaces state AND slot together', async () => {
    const { backup, sync } = loadModules();
    const queueSpy = jest.spyOn(sync.getCloudSyncService(), 'queueSync').mockResolvedValue(undefined);
    jest.useFakeTimers();
    try {
      // Arm a real window: the first upload starts immediately and sets the marker.
      backup.scheduleCloudBackup(createTestGameState({ weeksLived: 10 }), 3);
      jest.runOnlyPendingTimers();
      queueSpy.mockClear();

      backup.scheduleCloudBackup(createTestGameState({ weeksLived: 11 }), 1);
      backup.scheduleCloudBackup(createTestGameState({ weeksLived: 12 }), 2);
      jest.runOnlyPendingTimers();

      expect(queueSpy).toHaveBeenCalledTimes(1);
      const [state, slot] = queueSpy.mock.calls[0];
      expect(state.weeksLived).toBe(12);
      expect(slot).toBe(2);
    } finally {
      backup.resetCloudBackupSchedule();
      jest.useRealTimers();
      queueSpy.mockRestore();
    }
  });

  it('an unbound manual backup still resolves the current slot', async () => {
    const { sync } = loadModules();
    mockStorage.set('currentSlot', '3');
    const result = await sync.getCloudSyncService().backupNow(createTestGameState({ weeksLived: 50 }));
    expect(result.success).toBe(true);
    expect(mockUploadGameState.mock.calls[0][0].slotId).toBe('slot_3');
  });
});
