/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * A rewind keeps the life's lineage, so the checkpoints it keeps survive a reload.
 *
 * SAVE-2 made the load filter (`filterCheckpointsForState`) compare
 * `lineageId` / `generationNumber` as well as `lifeStartWeek`, to stop another
 * life's checkpoints in the same slot from being reattached. That raised the
 * stakes on rewind: the restored state is built from a SNAPSHOT, and if its
 * lineage ever differed from the checkpoints' (a pre-v54 snapshot is migrated,
 * and v54 mints a lineage by hashing the save), the next reload would silently
 * drop every rewind target the player still had. `rewindToCheckpoint` carries
 * the live lineage for exactly this reason.
 *
 * End to end through the real pieces: `createCheckpoint` -> `rewindToCheckpoint`
 * -> `queueSave` (strips checkpoints into the signed sidecar) -> the `loadGame`
 * reattach seam (reproduced, as in `checkpointSidecar.test.ts`).
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../helpers/statefulAsyncStorage').createStatefulAsyncStorageMock(),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createCheckpoint, rewindToCheckpoint } from '@/lib/timeMachine/checkpointSystem';
import { queueSave, saveQueue } from '@/utils/saveQueue';
import {
  filterCheckpointsForState,
  readCheckpointSidecar,
  resetCheckpointSidecarSessionCache,
} from '@/utils/checkpointSidecar';
import { decodePersistedSaveEnvelope, readSaveSlot } from '@/utils/saveValidation';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

type Checkpoint = NonNullable<GameState['checkpoints']>[number];

const SLOT = 1;
const LINEAGE = 'life-rewind-R';

function lifeAt(weeksLived: number, extra: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    lineageId: LINEAGE,
    generationNumber: 1,
    lifeStartWeek: 0,
    weeksLived,
    stats: { ...base.stats, gems: 10_000 },
    ...extra,
  });
}

/** The reattach block of `GameActionsContext.loadGame`. Keep in step with the source. */
async function reload(slot: number): Promise<Record<string, unknown>> {
  const raw = await readSaveSlot(slot);
  expect(raw).toBeTruthy();
  const decoded = decodePersistedSaveEnvelope(raw!, { allowLegacy: false });
  expect(decoded.valid).toBe(true);
  const parsed = JSON.parse(decoded.data!) as Record<string, unknown>;
  expect(parsed.checkpoints).toBeUndefined();
  const sidecar = await readCheckpointSidecar(slot);
  if (sidecar && sidecar.length > 0) {
    parsed.checkpoints = filterCheckpointsForState(sidecar, parsed as Parameters<typeof filterCheckpointsForState>[1]);
  }
  return parsed;
}

const ids = (cps: unknown) => ((cps as Checkpoint[] | undefined) ?? []).map((c) => c.id);

beforeEach(async () => {
  await AsyncStorage.clear();
  resetCheckpointSidecarSessionCache();
  saveQueue.clearQueue();
});

describe('rewind keeps lineage -> checkpoints survive reload', () => {
  it('keeps every checkpoint up to the restored point after save + reload', async () => {
    const cps = [156, 208, 260].map((w) => createCheckpoint(lifeAt(w), `Age ${18 + w / 52}`));
    const live = lifeAt(300, { checkpoints: cps });

    const restored = rewindToCheckpoint(live, cps[1].id);
    expect(restored).not.toBeNull();
    expect(restored!.weeksLived).toBe(208);
    expect(restored!.lineageId).toBe(LINEAGE);
    expect(ids(restored!.checkpoints)).toEqual([cps[0].id, cps[1].id]);

    await queueSave(SLOT, restored!);
    const loaded = await reload(SLOT);
    expect(ids(loaded.checkpoints)).toEqual([cps[0].id, cps[1].id]);
  });

  it('a pre-v54 snapshot is migrated but the restored life keeps the LIVE lineage', async () => {
    // A checkpoint captured before v54: the snapshot still carries the shared
    // template lineage, and the v54 migration would mint a hash-derived one.
    const legacy = createCheckpoint(lifeAt(156), 'Age 21');
    (legacy.snapshot as { lineageId?: string; version?: number }).lineageId = 'initial-lineage';
    (legacy.snapshot as { lineageId?: string; version?: number }).version = 53;
    const later = createCheckpoint(lifeAt(208), 'Age 22');
    const live = lifeAt(300, { checkpoints: [legacy, later] });

    const restored = rewindToCheckpoint(live, legacy.id);
    expect(restored).not.toBeNull();
    expect(restored!.lineageId).toBe(LINEAGE);

    // Play on from the rewind: the next checkpoint is minted in the same lineage
    // as the state it belongs to, so both rewind targets survive a reload.
    const playedOn = { ...restored!, weeksLived: 212 };
    const next = createCheckpoint(playedOn, 'Age 22 (again)');
    const withNext = { ...playedOn, checkpoints: [...(restored!.checkpoints ?? []), next] };

    await queueSave(SLOT, withNext);
    const loaded = await reload(SLOT);
    expect(ids(loaded.checkpoints)).toEqual([legacy.id, next.id]);
  });
});
