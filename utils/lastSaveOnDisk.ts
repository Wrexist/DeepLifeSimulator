/**
 * Is the player's last save intact on disk?
 *
 * One read-only answer shared by the two places that tell a player "your last
 * save is safe" after something went wrong: the crash screen
 * (`components/ErrorBoundary.tsx`) and the post-boot fatal-error toast
 * (`app/_layout.tsx`, E3). Both may only say it when it is true, so both ask
 * the same question the same way.
 *
 * "Intact" means the slot named by `lastSlot` holds a save that VERIFIES:
 * `readSaveSlot` goes through `doubleBufferLoad`, which returns data only for a
 * buffer whose envelope passes `decodePersistedSaveEnvelope`.
 *
 * Read-only on purpose: it deletes nothing. The crash screen's one-time sweep
 * of the legacy `error_backup_*` keys stays in ErrorBoundary, so the toast path
 * never touches storage beyond reading it. Never throws: any failure answers
 * `false`, which is the safe answer (the sentence is simply left out).
 */
import { readSaveSlot } from '@/utils/saveValidation';
import { lazyAsyncStorage } from '@/utils/storageWrapper';
import { logger } from '@/utils/logger';

interface LastSlotReader {
  getItem: (key: string) => Promise<string | null>;
}

export async function isLastSaveOnDisk(storage: LastSlotReader = lazyAsyncStorage): Promise<boolean> {
  try {
    const lastSlot = await storage.getItem('lastSlot');
    if (!lastSlot) return false;
    const slot = parseInt(lastSlot, 10);
    if (!Number.isFinite(slot)) return false;
    const savedData = await readSaveSlot(slot);
    return !!savedData;
  } catch (error) {
    logger.error('Failed to check the save on disk:', error);
    return false;
  }
}
