/**
 * Checkpoint sidecar — Time Machine checkpoints stored NEXT TO the slot save
 * instead of inside it.
 *
 * WHY (2026-08-26 perf pass): at week 600 the three slimmed checkpoint
 * snapshots measured 291KB of a 469KB save — 62% of every payload — and they
 * change once per game-YEAR while the save is written every week (plus
 * autosaves). Every weekly save was therefore re-stringifying, re-CRC32ing,
 * re-HMAC-signing and re-writing ~52 copies of bytes that had not changed.
 * Moving them to their own key cuts the hot save path (and the load path, and
 * the double-buffer read-back verify) to roughly a third, and writes the
 * checkpoint bytes only when a checkpoint is actually created or consumed.
 *
 * SCOPE — deliberately narrow:
 * - Only the LOCAL SLOT payload (`save_slot_N` via the save queue) is
 *   stripped. The in-memory GameState keeps `checkpoints` exactly as before,
 *   so the weekly tick, the Time Machine UI and rewind are untouched.
 * - Backups (`createBackupFromState`) and cloud sync serialize the in-memory
 *   state, so they remain SELF-CONTAINED with checkpoints inline. A backup or
 *   cloud restore needs no sidecar.
 * - Old saves with inline `checkpoints` keep working forever: the load path
 *   only consults the sidecar when the parsed save has NO `checkpoints` key,
 *   and inline always wins.
 *
 * NO STATE_VERSION BUMP, on purpose. `checkpoints` has been optional on
 * GameState for its whole life and every reader defaults an absent key
 * (`?? []`), so a payload without the key is legal under every version back
 * to v10 — this changes WHERE the field is persisted, not the shape any
 * reader must handle. A bump would buy nothing on load (inline checkpoints
 * are honored as-is, so there is nothing to transform) and would cost real
 * behavior: every TestFlight downgrade would hit the "save is from a newer
 * app version" refusal for a payload the old app could in fact read
 * perfectly. The v38 story-mode note in CLAUDE.md documents the same trade.
 *
 * INTEGRITY: the sidecar is written through the same signed envelope as a
 * save (CRC32 + HMAC-SHA256). Without that it would be a state-injection
 * vector — craft a snapshot, relaunch, pay 500 gems, and rewind turns the
 * forgery into live state. Anything that fails verification is treated as
 * ABSENT, never as an error: checkpoints are a convenience rewind target, and
 * a load must not fail because of them.
 *
 * WRONG-LIFE GUARD: the sidecar is paired with its slot's save only by key
 * name. If the slot is overwritten (new game / prestige) and the sidecar
 * write that accompanies the first save of the new life is lost (crash or
 * quota failure between the two writes), a later load could see the OLD
 * life's checkpoints. `filterCheckpointsForState` therefore drops, at attach
 * time, any checkpoint that cannot belong to the loaded save: a different
 * `lifeStartWeek` inside the snapshot, or a `weeksLived` beyond the save's
 * own. The first successful save of a session always rewrites the sidecar
 * (see the session cache below), which also self-heals that state.
 */
import type { GameState } from '@/contexts/game/types';
import { safeSetItem, safeRemoveItem } from '@/utils/safeStorage';
import { logger } from '@/utils/logger';

// CLAUDE.md §4.6 / __tests__/startup/lazyAsyncStorage: never import the native
// storage module at top level (iOS TurboModule init order). Lazily required.
type AsyncStorageModule = typeof import('@react-native-async-storage/async-storage').default;
function getAsyncStorage(): AsyncStorageModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-async-storage/async-storage').default as AsyncStorageModule;
}

type Checkpoints = NonNullable<GameState['checkpoints']>;

const log = logger.scope('CheckpointSidecar');

/**
 * Storage key for a slot's sidecar. Deliberately NOT under the `save_slot_`
 * prefix: the double-buffer machinery owns `save_slot_N{,_A,_B,_active}`, the
 * orphan sweep matches `^save_slot_\d+_temp_`, and quota cleanup sweeps
 * `cloud_save_slot_*` / `*_cache*` — this name matches none of them.
 * `deleteSaveSlot` (utils/saveValidation.ts) removes this key by its literal
 * shape; `checkpointSidecarKeyParity.test` pins the two in step.
 */
export const checkpointSidecarKey = (slot: number): string =>
  `checkpoint_sidecar_slot_${slot}`;

/**
 * Fingerprint of a checkpoints array: the ids, which are minted per creation
 * (`cp_<lineage>_<week>`) and never edited in place. Cheap enough to run
 * on every save; any add/remove/replace changes it.
 */
function fingerprint(checkpoints: Checkpoints | undefined): string {
  if (!Array.isArray(checkpoints) || checkpoints.length === 0) return 'empty';
  try {
    return checkpoints.map((cp) => String(cp?.id ?? '?')).join('|');
  } catch {
    return `unfingerprintable_${Date.now()}`;
  }
}

/**
 * What this session last wrote per slot. Starts empty, so the FIRST save of
 * every session always writes the sidecar — that is what reconciles it after
 * a new-game/prestige overwrite of the slot, and after any earlier lost write.
 */
const sessionWritten = new Map<number, string>();

/**
 * SAVE-3: sentinel seeded into `sessionWritten` when this session could not
 * READ a slot's sidecar (storage error, failed verification, malformed body).
 * "Could not read" is not "nothing there": while it stands, an EMPTY list is
 * never written over the sidecar, so the first autosave after a bad read can no
 * longer replace three earned rewind targets with `[]`. A genuinely new,
 * non-empty list is still written (and clears the sentinel).
 */
const UNREADABLE = '__unreadable__';

/** Test hook: forget what this session wrote (simulates an app relaunch). */
export function resetCheckpointSidecarSessionCache(): void {
  sessionWritten.clear();
}

/**
 * Persist the sidecar for `slot` if it changed since this session last wrote
 * it (or unconditionally on the session's first save to the slot). Never
 * throws — checkpoint persistence must not fail a save.
 */
export async function persistCheckpointSidecar(
  slot: number,
  // `unknown` because the save queue's state payloads are untyped (`any` data
  // through `embedProtectedState`); everything below narrows via Array.isArray.
  checkpointsInput: unknown,
  /**
   * Slims each snapshot before it is written - the save queue passes its own
   * `pruneSaveData` caps. Before the sidecar existed the snapshots were pruned
   * as part of the slot payload; moving them out skipped that pass, so the
   * sidecar stored them raw and uncapped. Applied only when a write actually
   * happens (after the fingerprint check), and a pruner that throws falls back
   * to the raw list rather than losing the write.
   */
  prune?: (checkpoints: Checkpoints) => Checkpoints,
): Promise<void> {
  try {
    const checkpoints = Array.isArray(checkpointsInput)
      ? (checkpointsInput as Checkpoints)
      : undefined;
    const fp = fingerprint(checkpoints);
    if (sessionWritten.get(slot) === fp) return;
    if (sessionWritten.get(slot) === UNREADABLE && fp === 'empty') {
      log.warn(`Sidecar for slot ${slot} could not be read this session - not overwriting it with an empty list`);
      return;
    }

    let toWrite: Checkpoints = Array.isArray(checkpoints) ? checkpoints : [];
    if (prune && toWrite.length > 0) {
      try {
        toWrite = prune(toWrite);
      } catch (error) {
        log.warn(`Sidecar prune failed for slot ${slot} - writing unpruned`, { error });
      }
    }

    // Same envelope as a save: CRC32 + HMAC. An unsigned sidecar would be a
    // state-injection vector through rewind (the F-11 persisted-queue lesson).
    const { createSaveEnvelope } = await import('@/utils/saveValidation');
    const payload = JSON.stringify(toWrite);
    const ok = await safeSetItem(checkpointSidecarKey(slot), createSaveEnvelope(payload));
    if (ok) {
      sessionWritten.set(slot, fp);
    } else {
      log.warn(`Sidecar write failed for slot ${slot} (will retry on next save)`);
    }
  } catch (error) {
    // Includes createSaveEnvelope throwing on an unsigned-capable build:
    // refuse to store an unverifiable sidecar, keep the save itself intact.
    log.warn(`Sidecar persist error for slot ${slot} (non-critical):`, { error });
  }
}

/** What reading a slot's sidecar found. `unreadable` is NOT `absent` (SAVE-3). */
export type CheckpointSidecarReadOutcome =
  | { status: 'absent' }
  | { status: 'ok'; checkpoints: Checkpoints }
  | { status: 'unreadable' };

/**
 * Read and verify a slot's sidecar, keeping "nothing stored" apart from
 * "something stored that could not be read" (a storage error, a failed
 * verification, a malformed body). Never throws.
 *
 * Reads AsyncStorage directly rather than through `safeGetItem`, which folds a
 * read error into `null` and so into "absent". An unreadable result seeds the
 * session sentinel above, so no later save in this session can overwrite the
 * sidecar with an empty list; a clean read lifts it again.
 */
export async function readCheckpointSidecarOutcome(slot: number): Promise<CheckpointSidecarReadOutcome> {
  const outcome = await readOutcome(slot);
  if (outcome.status === 'unreadable') {
    sessionWritten.set(slot, UNREADABLE);
  } else if (sessionWritten.get(slot) === UNREADABLE) {
    sessionWritten.delete(slot);
  }
  return outcome;
}

async function readOutcome(slot: number): Promise<CheckpointSidecarReadOutcome> {
  let raw: string | null;
  try {
    raw = await getAsyncStorage().getItem(checkpointSidecarKey(slot));
  } catch (error) {
    log.warn(`Sidecar read error for slot ${slot} - keeping it, treating it as unreadable`, { error });
    return { status: 'unreadable' };
  }
  if (!raw) return { status: 'absent' };
  try {
    const { decodePersistedSaveEnvelope } = await import('@/utils/saveValidation');
    // Strict: sidecars are only ever written by this module, always as signed
    // v2 envelopes — there is no legacy sidecar format to allow.
    const decoded = decodePersistedSaveEnvelope(raw, { allowLegacy: false });
    if (!decoded.valid || typeof decoded.data !== 'string') {
      log.warn(`Sidecar for slot ${slot} failed verification - ignoring it`);
      return { status: 'unreadable' };
    }
    const parsed = JSON.parse(decoded.data);
    if (!Array.isArray(parsed)) return { status: 'unreadable' };
    return { status: 'ok', checkpoints: parsed as Checkpoints };
  } catch (error) {
    log.warn(`Sidecar decode error for slot ${slot} (treated as unreadable):`, { error });
    return { status: 'unreadable' };
  }
}

/**
 * Read and verify a slot's sidecar. Returns null when absent, unverifiable,
 * or malformed — to the caller all three mean "no checkpoints to attach", never
 * an error. An unreadable sidecar is still protected from being overwritten
 * with `[]` for the rest of the session (see `readCheckpointSidecarOutcome`).
 */
export async function readCheckpointSidecar(slot: number): Promise<Checkpoints | null> {
  const outcome = await readCheckpointSidecarOutcome(slot);
  return outcome.status === 'ok' ? outcome.checkpoints : null;
}

/**
 * Forget what this session wrote for one slot (SAV-5, swarm 3).
 *
 * `deleteSaveSlot` removes the sidecar key itself (literal key, to avoid an
 * import cycle) and must also drop this fingerprint. Checkpoint ids are
 * deterministic (`cp_<lineage>_<weeksLived>`), so restoring the same life into
 * the deleted slot in the same session produced the same fingerprint, the
 * write was skipped as "unchanged", and the key was already gone: the next
 * load had no checkpoints at all.
 */
export function forgetCheckpointSidecarSession(slot: number): void {
  sessionWritten.delete(slot);
}

/** Remove a slot's sidecar (slot deletion / cleanup). Never throws. */
export async function removeCheckpointSidecar(slot: number): Promise<void> {
  try {
    await safeRemoveItem(checkpointSidecarKey(slot));
    sessionWritten.delete(slot);
  } catch {
    // Best-effort; an orphaned sidecar is inert (verified before use, and
    // filtered against the loaded save's identity before attach).
  }
}

/**
 * Drop checkpoints that cannot belong to the save they are being attached to
 * (see WRONG-LIFE GUARD above):
 * - `weeksLived` beyond the save's own — a checkpoint "from the future" can
 *   only come from a different life or a rolled-back slot, and attaching one
 *   would make rewind a free fast-forward.
 * - a snapshot whose `lifeStartWeek` differs from the save's — a different
 *   life outright. Legacy string snapshots (pre-slimming saves) and pre-v43
 *   saves without `lifeStartWeek` skip this half of the check rather than be
 *   dropped: both sides undefined compares equal.
 * - a snapshot whose `lineageId` or `generationNumber` differs from the
 *   save's (SAVE-2) — every life starting at 18 has `lifeStartWeek` 0, so the
 *   check above alone let another life's checkpoints attach. Skipped when
 *   either side has no minted lineage / no generation.
 */
export function filterCheckpointsForState(
  checkpoints: Checkpoints,
  state: { weeksLived?: number; lifeStartWeek?: number; lineageId?: string; generationNumber?: number }
): Checkpoints {
  const stateWeeks = typeof state.weeksLived === 'number' ? state.weeksLived : undefined;
  const stateLineage = isMintedLineage(state.lineageId) ? state.lineageId : undefined;
  const stateGeneration = typeof state.generationNumber === 'number' ? state.generationNumber : undefined;
  return checkpoints.filter((cp) => {
    if (!cp || typeof cp !== 'object') return false;
    if (
      stateWeeks !== undefined &&
      typeof cp.weeksLived === 'number' &&
      cp.weeksLived > stateWeeks
    ) {
      return false;
    }
    const snapshot = cp.snapshot;
    if (snapshot && typeof snapshot === 'object') {
      const snap = snapshot as { lifeStartWeek?: number; lineageId?: unknown; generationNumber?: unknown };
      if (snap.lifeStartWeek !== state.lifeStartWeek) return false;
      // SAVE-2: two lives that both start at 18 share `lifeStartWeek` 0, so it
      // cannot tell them apart. The lineage can (minted per new life and per
      // reset prestige), and the generation separates an heir from its parent.
      // Compared only when BOTH sides carry a real value: a pre-v54 snapshot
      // still holds the shared template lineage and is judged as before.
      if (stateLineage !== undefined && isMintedLineage(snap.lineageId) && snap.lineageId !== stateLineage) {
        return false;
      }
      if (
        stateGeneration !== undefined &&
        typeof snap.generationNumber === 'number' &&
        snap.generationNumber !== stateGeneration
      ) {
        return false;
      }
    }
    return true;
  });
}

/** A lineage that identifies one life: a non-empty string other than the pre-v54 template. */
function isMintedLineage(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value !== 'initial-lineage';
}
