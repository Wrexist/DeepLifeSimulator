/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * SAVE-3: a sidecar that could not be READ is not an empty sidecar.
 *
 * `readCheckpointSidecar` returned null for absent, read-error and failed
 * verification alike, load then set `checkpoints = []`, and the first save of
 * the session found no session fingerprint and wrote `[]` over the intact
 * sidecar - every rewind target gone, silently, after one transient IO error.
 *
 * Now an unreadable read seeds a session sentinel that refuses an EMPTY write
 * over the sidecar; a genuinely new, non-empty list is still written.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../helpers/statefulAsyncStorage').createStatefulAsyncStorageMock(),
);

import {
  checkpointSidecarKey,
  persistCheckpointSidecar,
  readCheckpointSidecar,
  readCheckpointSidecarOutcome,
  resetCheckpointSidecarSessionCache,
} from '@/utils/checkpointSidecar';
import type { GameState } from '@/contexts/game/types';

type Checkpoint = NonNullable<GameState['checkpoints']>[number];

// eslint-disable-next-line @typescript-eslint/no-require-imports
const AsyncStorage = require('@react-native-async-storage/async-storage').default;

const SLOT = 2;

function cp(weeksLived: number): Checkpoint {
  return {
    id: `cp_life_${weeksLived}`,
    label: `Age ${18 + Math.floor(weeksLived / 52)}`,
    weeksLived,
    age: 18 + Math.floor(weeksLived / 52),
    timestamp: 1_700_000_000_000 + weeksLived,
    snapshot: { weeksLived, lifeStartWeek: 0 } as Checkpoint['snapshot'],
  };
}

const THREE = [cp(52), cp(104), cp(156)];

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetCheckpointSidecarSessionCache();
});

/** Seed the sidecar as an earlier session would have, then "relaunch". */
async function seedPreviousSession(): Promise<void> {
  await persistCheckpointSidecar(SLOT, THREE);
  resetCheckpointSidecarSessionCache();
}

describe('a failed sidecar read does not let the first save wipe it', () => {
  it('a storage error on read: the next empty save leaves the three checkpoints on disk', async () => {
    await seedPreviousSession();
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('transient IO'));

    // Load: reads nothing it can use, so the live state carries [].
    expect(await readCheckpointSidecar(SLOT)).toBeNull();
    // First save of the session with the empty in-memory list.
    await persistCheckpointSidecar(SLOT, []);

    expect(await readCheckpointSidecar(SLOT)).toEqual(THREE);
  });

  it('a sidecar that fails verification is not overwritten with [] either', async () => {
    await seedPreviousSession();
    const key = checkpointSidecarKey(SLOT);
    const intact = await AsyncStorage.getItem(key);
    await AsyncStorage.setItem(key, `${intact}garbage`);

    expect((await readCheckpointSidecarOutcome(SLOT)).status).toBe('unreadable');
    await persistCheckpointSidecar(SLOT, []);

    expect(await AsyncStorage.getItem(key)).toBe(`${intact}garbage`);
  });

  it('a new, non-empty list is still written after an unreadable read', async () => {
    await seedPreviousSession();
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('transient IO'));
    expect(await readCheckpointSidecar(SLOT)).toBeNull();

    await persistCheckpointSidecar(SLOT, [cp(208)]);
    expect(await readCheckpointSidecar(SLOT)).toEqual([cp(208)]);
  });

  it('an ABSENT sidecar is still reconciled to [] by the first save (unchanged)', async () => {
    expect((await readCheckpointSidecarOutcome(SLOT)).status).toBe('absent');
    await persistCheckpointSidecar(SLOT, []);
    expect(await readCheckpointSidecar(SLOT)).toEqual([]);
  });

  it('a clean read after an unreadable one lifts the guard', async () => {
    await seedPreviousSession();
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('transient IO'));
    expect((await readCheckpointSidecarOutcome(SLOT)).status).toBe('unreadable');
    expect((await readCheckpointSidecarOutcome(SLOT)).status).toBe('ok');

    // Back to the ordinary contract: this session's empty list is written.
    await persistCheckpointSidecar(SLOT, []);
    expect(await readCheckpointSidecar(SLOT)).toEqual([]);
  });
});
