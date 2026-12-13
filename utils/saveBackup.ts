import { logger } from './logger';
import { saveLoadMutex, type MutexToken } from './saveLoadMutex';
import {
  doubleBufferSave,
  calculateHmacSignature,
  calculateChecksum,
  createSaveEnvelope,
  decodePersistedSaveEnvelope,
  shouldAllowUnsignedLegacySaves,
  verifySaveData,
  verifySaveEnvelopeData,
} from './saveValidation';
import { safeSetItem, safeSetItemResult, safeGetItem, safeRemoveItem, safeMultiRemove, safeGetAllKeys } from './safeStorage';

const BACKUP_PREFIX = 'save_backup_';
const PROTECTED_STATE_PREFIX = 'protected_state_';
const MAX_BACKUPS_PER_SLOT = 5; // Increased from 3 to 5 for better recovery options
/** Recent rotatable backups always kept, whatever their age. */
const KEEP_NEWEST_BACKUPS = 3;
/**
 * Age bands for generational retention: the newest backup at least this old
 * survives rotation. Bounds the total at KEEP_NEWEST_BACKUPS + 3 per slot while
 * guaranteeing a copy that predates the current play session.
 */
const GENERATIONAL_BACKUP_BANDS = [
  60 * 60 * 1000, // 1 hour
  24 * 60 * 60 * 1000, // 1 day
  7 * 24 * 60 * 60 * 1000, // 1 week
];
const MAX_TOTAL_BACKUP_SIZE = 10 * 1024 * 1024; // 10MB total backup storage limit
const MIN_BACKUP_INTERVAL_MS = 60 * 1000; // Minimum 1 minute between manual backups
const LAST_BACKUP_PREFIX = 'last_backup_time_';

/**
 * Why a restore is being performed.
 * - `recovery`: the player is repairing a broken or lost save. Progression
 *   protections are skipped — they would block the case they exist to survive.
 * - `rewind`: an in-run rollback. Full anti-exploit checks apply.
 */
export type RestoreIntent = 'recovery' | 'rewind';

export type BackupReason = 'manual' | 'auto_save' | 'delete_save' | 'corruption_recovery' | 'before_update' | 'background_save' | 'app_resume' | 'emergency_save' | 'before_week' | 'before_overwrite' | 'before_prestige' | 'before_restore';

/**
 * Backups that rotation may never evict.
 *
 * The ring is `MAX_BACKUPS_PER_SLOT` deep and the 2-minute autosave writes into
 * it unconditionally, so a flat newest-5 policy meant the entire recovery window
 * was about ten minutes of play. A snapshot taken because something irreversible
 * was ABOUT to happen is the one copy a player actually needs, and it was the
 * first thing evicted. These are kept regardless of age or count.
 */
const PROTECTED_BACKUP_REASONS: ReadonlySet<string> = new Set<string>([
  'manual',
  'before_overwrite',
  'before_prestige',
  'before_restore',
  'delete_save',
]);

/**
 * Protected backups kept per REASON per slot (SAVE-4). "Regardless of count"
 * above was literal: rotation never touched a protected backup, so every
 * overwrite, prestige and restore added one forever and the slot's backup
 * footprint grew without bound - straight into the storage quota whose
 * cleanup then did the opposite and deleted ALL of them but the newest one.
 * Both paths now share `backupsToEvict`: the newest three of each protected
 * reason always survive, the rest go.
 */
export const KEEP_PROTECTED_PER_REASON = 3;

/**
 * Which of one slot's backups to delete. Pure; the ONE retention policy for
 * normal rotation and for quota cleanup (SAVE-4).
 *
 *   - Protected reasons: the newest `KEEP_PROTECTED_PER_REASON` of EACH reason
 *     survive in both modes.
 *   - Rotatable, `'rotate'`: the newest `KEEP_NEWEST_BACKUPS`, plus the newest
 *     survivor in each generational age band.
 *   - Rotatable, `'quota'`: only the newest one - storage is short, and the
 *     autosave ring is the cheapest thing to give back.
 *
 * Order-independent: sorts by timestamp itself rather than trusting the caller.
 */
export function backupsToEvict(
  backups: readonly Pick<BackupMetadata, 'id' | 'timestamp' | 'reason'>[],
  now: number,
  mode: 'rotate' | 'quota',
): string[] {
  const newestFirst = [...backups].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  const keep = new Set<string>();

  const keptPerReason = new Map<string, number>();
  for (const b of newestFirst) {
    if (!PROTECTED_BACKUP_REASONS.has(b.reason)) continue;
    const n = keptPerReason.get(b.reason) ?? 0;
    if (n < KEEP_PROTECTED_PER_REASON) {
      keep.add(b.id);
      keptPerReason.set(b.reason, n + 1);
    }
  }

  const rotatable = newestFirst.filter((b) => !PROTECTED_BACKUP_REASONS.has(b.reason));
  if (mode === 'quota') {
    if (rotatable[0]) keep.add(rotatable[0].id);
  } else {
    for (const b of rotatable.slice(0, KEEP_NEWEST_BACKUPS)) keep.add(b.id);
    for (const minAgeMs of GENERATIONAL_BACKUP_BANDS) {
      const survivor = rotatable.find((b) => now - b.timestamp >= minAgeMs);
      if (survivor) keep.add(survivor.id);
    }
  }

  return newestFirst.filter((b) => !keep.has(b.id)).map((b) => b.id);
}

export interface BackupGameInfo {
  characterName: string;
  age: number;
  money: number;
  weeksLived: number;
  /** PLAY-6: weeksLived when this life began, so the sheet can show weeks in this life. */
  lifeStartWeek?: number;
}

export interface BackupMetadata {
  id: string;
  slot: number;
  timestamp: number;
  size: number;
  reason: BackupReason | string;
  label?: string;
  gameInfo?: BackupGameInfo;
}

export interface BackupStorageInfo {
  totalSize: number;
  maxSize: number;
  backupsBySlot: { [slot: number]: { count: number; size: number } };
}

/**
 * Protected State - Critical game state that cannot be reversed via backups
 * This prevents exploits like death reversal, jail escape, etc.
 */
export interface ProtectedState {
  slot: number;
  // Death tracking - once dead, cannot restore to alive state
  isDead: boolean;
  deathTimestamp?: number;
  deathReason?: string;
  generationNumber: number;
  // Jail tracking - cannot escape jail via restore
  isInJail: boolean;
  jailStartTimestamp?: number;
  jailWeeksRemaining?: number;
  // Criminal record - permanent, cannot be erased
  highestWantedLevel: number;
  totalCrimesCommitted: number;
  totalJailTime: number;
  // Age tracking - cannot become younger
  highestAgeReached: number;
  // Premium currency protection
  totalGemsSpent: number;
  // Achievements that grant permanent benefits
  permanentAchievements: string[];
  // Timestamp of last update
  lastUpdated: number;
}

/**
 * Exploit detection result
 */
export interface ExploitCheckResult {
  allowed: boolean;
  reason?: string;
  exploitType?: 'death_reversal' | 'jail_escape' | 'age_regression' | 'criminal_reset' | 'rate_limit' | 'invalid_state';
}

interface NormalizedBackupPayload {
  state: any;
  canonicalSaveData: string;
}

function normalizeBackupPayload(rawSaveData: string): NormalizedBackupPayload {
  const decoded = decodePersistedSaveEnvelope(rawSaveData, { allowLegacy: shouldAllowUnsignedLegacySaves() });
  if (!decoded.valid || typeof decoded.data !== 'string') {
    throw new Error(decoded.error || 'Failed to decode save payload');
  }

  const state = JSON.parse(decoded.data);
  const canonicalSaveData = createSaveEnvelope(decoded.data);
  return { state, canonicalSaveData };
}

// ANTI-EXPLOIT: Redundant storage key for protected state.
// Even if a player deletes the primary key, the redundant copy still protects.
const PROTECTED_STATE_REDUNDANT_PREFIX = 'ps_mirror_';

/**
 * Get protected state for a slot.
 * ANTI-EXPLOIT: Reads from both primary and redundant storage keys.
 * Returns the MORE restrictive state (higher age, isDead=true wins, etc.)
 * to prevent bypass by deleting one key.
 */
export async function getProtectedState(slot: number): Promise<ProtectedState | null> {
  try {
    const primaryKey = `${PROTECTED_STATE_PREFIX}${slot}`;
    const redundantKey = `${PROTECTED_STATE_REDUNDANT_PREFIX}${slot}`;

    let primary: ProtectedState | null = null;
    let redundant: ProtectedState | null = null;

    const [primaryData, redundantData] = await Promise.all([
      safeGetItem(primaryKey),
      safeGetItem(redundantKey),
    ]);

    if (primaryData) {
      try { primary = JSON.parse(primaryData); } catch { /* corrupted */ }
    }
    if (redundantData) {
      try { redundant = JSON.parse(redundantData); } catch { /* corrupted */ }
    }

    if (!primary && !redundant) return null;
    if (!primary) return redundant;
    if (!redundant) return primary;

    // Merge: take the MORE restrictive value for each field
    return {
      slot,
      isDead: primary.isDead || redundant.isDead,
      deathTimestamp: primary.deathTimestamp || redundant.deathTimestamp,
      deathReason: primary.deathReason || redundant.deathReason,
      generationNumber: Math.max(primary.generationNumber || 1, redundant.generationNumber || 1),
      isInJail: primary.isInJail || redundant.isInJail,
      jailStartTimestamp: primary.jailStartTimestamp || redundant.jailStartTimestamp,
      jailWeeksRemaining: Math.max(primary.jailWeeksRemaining || 0, redundant.jailWeeksRemaining || 0),
      highestWantedLevel: Math.max(primary.highestWantedLevel || 0, redundant.highestWantedLevel || 0),
      totalCrimesCommitted: Math.max(primary.totalCrimesCommitted || 0, redundant.totalCrimesCommitted || 0),
      totalJailTime: Math.max(primary.totalJailTime || 0, redundant.totalJailTime || 0),
      highestAgeReached: Math.max(primary.highestAgeReached || 0, redundant.highestAgeReached || 0),
      totalGemsSpent: Math.max(primary.totalGemsSpent || 0, redundant.totalGemsSpent || 0),
      permanentAchievements: [
        ...(primary.permanentAchievements || []),
        ...(redundant.permanentAchievements || []),
      ].filter((v, i, a) => a.indexOf(v) === i),
      lastUpdated: Math.max(primary.lastUpdated || 0, redundant.lastUpdated || 0),
    };
  } catch (error) {
    logger.error(`Failed to get protected state for slot ${slot}`, error);
    return null;
  }
}

/**
 * Update protected state for a slot
 * This should be called whenever critical state changes occur
 */
export async function updateProtectedState(slot: number, gameState: any): Promise<void> {
  try {
    const existing = await getProtectedState(slot);
    const now = Date.now();
    
    const newProtected: ProtectedState = {
      slot,
      // Death state - once set, cannot be unset
      isDead: existing?.isDead || gameState.showDeathPopup || !!gameState.deathReason,
      deathTimestamp: existing?.deathTimestamp || (gameState.showDeathPopup ? now : undefined),
      deathReason: existing?.deathReason || gameState.deathReason,
      generationNumber: Math.max(existing?.generationNumber || 1, gameState.generationNumber || 1),
      // Jail state
      isInJail: gameState.jailWeeks > 0,
      jailStartTimestamp: gameState.jailWeeks > 0 ? (existing?.jailStartTimestamp || now) : undefined,
      jailWeeksRemaining: gameState.jailWeeks || 0,
      // Criminal record - only increases
      highestWantedLevel: Math.max(existing?.highestWantedLevel || 0, gameState.wantedLevel || 0),
      totalCrimesCommitted: Math.max(existing?.totalCrimesCommitted || 0, gameState.streetJobsCompleted || 0),
      totalJailTime: (existing?.totalJailTime || 0) + (existing?.isInJail && !gameState.jailWeeks ? (existing.jailWeeksRemaining || 0) : 0),
      // Age - can only increase
      highestAgeReached: Math.max(existing?.highestAgeReached || 0, gameState.date?.age || 0),
      // Gems spent - can only increase
      totalGemsSpent: Math.max(existing?.totalGemsSpent || 0, gameState.stats?.gemsSpent || 0),
      // Permanent achievements
      permanentAchievements: [
        ...(existing?.permanentAchievements || []),
        // Live claimed store; the `completed` flag is never set in play, so this
        // list was always empty. GP-3.
        ...((gameState as { claimedProgressAchievements?: string[] }).claimedProgressAchievements || []),
      ].filter((v, i, a) => a.indexOf(v) === i), // Unique
      lastUpdated: now,
    };
    
    // ANTI-EXPLOIT: Write to both primary and redundant keys
    // Player must delete BOTH keys to bypass protection
    const primaryKey = `${PROTECTED_STATE_PREFIX}${slot}`;
    const redundantKey = `${PROTECTED_STATE_REDUNDANT_PREFIX}${slot}`;
    const serialized = JSON.stringify(newProtected);
    await Promise.all([
      safeSetItem(primaryKey, serialized),
      safeSetItem(redundantKey, serialized),
    ]);
    logger.debug(`Updated protected state for slot ${slot}`);
  } catch (error) {
    logger.error(`Failed to update protected state for slot ${slot}`, error);
  }
}

/**
 * Clear protected state for a slot (only when starting a completely new game)
 */
export async function clearProtectedState(slot: number): Promise<void> {
  try {
    const primaryKey = `${PROTECTED_STATE_PREFIX}${slot}`;
    const redundantKey = `${PROTECTED_STATE_REDUNDANT_PREFIX}${slot}`;
    await Promise.all([
      safeRemoveItem(primaryKey),
      safeRemoveItem(redundantKey),
    ]);
    logger.info(`Cleared protected state for slot ${slot}`);
  } catch (error) {
    logger.error(`Failed to clear protected state for slot ${slot}`, error);
  }
}

/**
 * Check if creating a backup is allowed (anti-exploit)
 */
export async function canCreateBackup(slot: number, gameState: any): Promise<ExploitCheckResult> {
  try {
    // Check 1: Cannot backup if character is dead
    if (gameState.showDeathPopup || gameState.deathReason) {
      return {
        allowed: false,
        reason: 'Cannot create backup while character is dead. Complete the death process first.',
        exploitType: 'death_reversal',
      };
    }
    
    // Check 2: Cannot backup if in jail (prevents jail escape exploit)
    if (gameState.jailWeeks > 0) {
      return {
        allowed: false,
        reason: 'Cannot create backup while in jail. Serve your time first.',
        exploitType: 'jail_escape',
      };
    }
    
    // Check 3: Rate limiting - prevent spam backups
    const lastBackupKey = `${LAST_BACKUP_PREFIX}${slot}`;
    const lastBackupTime = await safeGetItem(lastBackupKey);
    if (lastBackupTime) {
      const timeSinceLastBackup = Date.now() - parseInt(lastBackupTime, 10);
      if (timeSinceLastBackup < MIN_BACKUP_INTERVAL_MS) {
        const waitSeconds = Math.ceil((MIN_BACKUP_INTERVAL_MS - timeSinceLastBackup) / 1000);
        return {
          allowed: false,
          reason: `Please wait ${waitSeconds} seconds before creating another backup.`,
          exploitType: 'rate_limit',
        };
      }
    }
    
    return { allowed: true };
  } catch (error) {
    logger.error('Error checking backup permission', error);
    return {
      allowed: false,
      reason: 'Unable to verify backup safety. Please try again.',
      exploitType: 'invalid_state',
    };
  }
}

/**
 * Check if restoring a backup is allowed (anti-exploit)
 */
export async function canRestoreBackup(
  slot: number,
  backupState: any,
  currentState: any,
  intent: RestoreIntent = 'rewind'
): Promise<ExploitCheckResult> {
  try {
    // A RECOVERY restore is the player getting their own save back after
    // something went wrong. Progression-protection checks exist to stop a
    // player rewinding past a bad outcome mid-run; applied to a recovery they
    // do the opposite of their job. Concretely: `continueAsChild` bumps
    // generationNumber, so check 4 made every backup from the run that just
    // ended permanently unrestorable - including one taken seconds earlier -
    // and the autosave keeps running while dead, so check 1 filled the ring
    // with dead-state backups that became the only legal restores.
    const isRecovery = intent === 'recovery';

    const protectedState = await getProtectedState(slot);
    
    // Also check current state directly (in case protected state isn't up to date)
    const currentIsDead = currentState?.showDeathPopup || currentState?.deathReason;
    const currentInJail = (currentState?.jailWeeks || 0) > 0;
    const currentGeneration = currentState?.generationNumber || 1;
    
    // Check 1: Death reversal - cannot restore to alive state if player has died
    const playerIsDead = !isRecovery && (protectedState?.isDead || currentIsDead);
    if (playerIsDead) {
      const backupIsDead = backupState.showDeathPopup || backupState.deathReason;
      if (!backupIsDead) {
        return {
          allowed: false,
          reason: 'Cannot restore to a backup from before your character died. Your character has passed away permanently.',
          exploitType: 'death_reversal',
        };
      }
    }
    
    // Check 2: Jail escape - cannot restore to escape jail
    const playerInJail = (protectedState?.isInJail && (protectedState.jailWeeksRemaining ?? 0) > 0) || currentInJail;
    if (playerInJail) {
      const backupInJail = backupState.jailWeeks > 0;
      if (!backupInJail) {
        return {
          allowed: false,
          reason: 'Cannot restore to escape from jail. You must serve your sentence.',
          exploitType: 'jail_escape',
        };
      }
    }
    
    // Check 3: Age regression - cannot become younger than highest age reached.
    //
    // Skipped for a recovery, like checks 1, 4 and 5. The high-water mark is a
    // per-SLOT number that three legitimate paths leave behind the life now in
    // play: continuing as an heir and prestige both start an 18-year-old in
    // the same slot without clearing it (only the new-game path does), a Youth
    // Pill puts `date.age` back to 18, and a Time Machine rewind moves it back
    // up to three years. After any of them every backup of the life the player
    // is actually living reads as "younger than age N", so a corrupted save was
    // unrecoverable - the restore sheet refused all of them and offered only
    // the previous character's. A recovery already bypasses the death check,
    // so the age check guarded nothing on that path. (2026-10-23 audit SAVE2-1)
    const highestAge = isRecovery ? 0 : Math.max(
      protectedState?.highestAgeReached || 0,
      currentState?.date?.age || 0
    );
    if (highestAge > 0) {
      const backupAge = backupState.date?.age || 0;
      // Allow 1 year tolerance for minor discrepancies
      if (backupAge < highestAge - 1) {
        return {
          allowed: false,
          reason: `Cannot restore to age ${Math.floor(backupAge)}. You have already reached age ${Math.floor(highestAge)}.`,
          exploitType: 'age_regression',
        };
      }
    }
    
    // Check 4: Generation mismatch - cannot go back to previous generation.
    // Skipped for a recovery, and otherwise off-by-one so the immediately
    // preceding generation stays restorable: continuing your legacy must not
    // make the life you just finished unrecoverable.
    const highestGeneration = Math.max(
      protectedState?.generationNumber || 1, 
      currentGeneration
    );
    const backupGeneration = backupState.generationNumber || 1;
    if (!isRecovery && backupGeneration < highestGeneration - 1) {
      return {
        allowed: false,
        reason: 'Cannot restore to a previous generation. Your lineage has moved on.',
        exploitType: 'death_reversal',
      };
    }
    
    // Check 5: Criminal record protection - cannot reduce criminal history significantly
    const totalCrimes = Math.max(
      protectedState?.totalCrimesCommitted || 0,
      currentState?.streetJobsCompleted || 0
    );
    if (!isRecovery && totalCrimes > 10) {
      const backupCrimes = backupState.streetJobsCompleted || 0;
      // Allow some tolerance but not significant reduction (50%)
      if (backupCrimes < totalCrimes * 0.5) {
        return {
          allowed: false,
          reason: 'Cannot restore to erase your criminal history.',
          exploitType: 'criminal_reset',
        };
      }
    }
    
    return { allowed: true };
  } catch (error) {
    // Fail OPEN. This used to fail closed "for security", which trades a
    // single-player progression exploit against permanent, unrecoverable data
    // loss for a player whose save is already broken - an exception in the
    // permission check is exactly the moment they need the restore most.
    logger.error('Error checking restore permission - allowing restore', error);
    return { allowed: true };
  }
}

/**
 * Is an automatic backup throttled right now? Cheap enough to call FIRST.
 *
 * The 60-second throttle used to be the first statement inside `createBackup` -
 * i.e. after `createBackupFromState` had already run `JSON.stringify(state)`,
 * a CRC32 over the whole string and a pure-JS HMAC-SHA256 over it again. With
 * 155 `saveGame` call sites, every save within a minute of the last backup paid
 * that entire cost and then threw the result away. On a late-game save that is
 * hundreds of milliseconds of JS-thread work per discarded backup.
 *
 * It also read the newest timestamp via `listBackups`, which `safeGetItem`s and
 * `JSON.parse`s EVERY backup blob for the slot (up to 5, each holding a full
 * save envelope) just to look at `metadata.timestamp`. This reads one small
 * key instead, and only falls back to `listBackups` when that key is absent -
 * a save from before this key was maintained. 2026-07-30 audit PERF-1.
 */
async function isAutoBackupThrottled(slot: number): Promise<boolean> {
  try {
    const stamp = await safeGetItem(`${LAST_BACKUP_PREFIX}${slot}`);
    if (stamp) {
      const last = parseInt(stamp, 10);
      if (Number.isFinite(last)) return Date.now() - last < MIN_BACKUP_INTERVAL_MS;
    }
    const [newest] = await listBackups(slot);
    return !!newest && Date.now() - newest.timestamp < MIN_BACKUP_INTERVAL_MS;
  } catch {
    // Never let the throttle check itself block a backup.
    return false;
  }
}

/**
 * Record backup creation time for rate limiting
 */
async function recordBackupTime(slot: number): Promise<void> {
  try {
    const key = `${LAST_BACKUP_PREFIX}${slot}`;
    await safeSetItem(key, Date.now().toString());
  } catch (error) {
    logger.error('Failed to record backup time', error);
  }
}

/**
 * Extract game info from a state object for backup metadata
 */
function extractGameInfo(state: any): BackupGameInfo | undefined {
  try {
    if (!state) return undefined;
    
    const firstName = state.userProfile?.firstName || '';
    const lastName = state.userProfile?.lastName || '';
    const characterName = `${firstName} ${lastName}`.trim() || 'Unknown';
    
    return {
      characterName,
      // PLAY-6: whole years, like every other age readout (ceil showed 21 as 22).
      age: Math.floor(state.date?.age || 0),
      money: state.stats?.money || 0,
      weeksLived: state.weeksLived || 0,
      lifeStartWeek: typeof state.lifeStartWeek === 'number' ? state.lifeStartWeek : undefined,
    };
  } catch (error) {
    logger.warn('Failed to extract game info for backup', { error: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

/**
 * Create a backup of a save slot.
 *
 * `data` is a PERSISTED save payload - a v2 envelope, or a legacy raw payload
 * on builds that still accept those. Callers holding a live GameState must use
 * `createBackupFromState`, which wraps it first: handing a raw state string in
 * here is rejected by the envelope decode on every signed build (see the
 * comment on that function).
 *
 * `preparsed` lets a caller that already holds both the state object and the
 * canonical envelope skip the decode + re-encode round trip entirely.
 */
/**
 * Monotonic suffix so two backups written in the same millisecond cannot
 * collide.
 *
 * The id was `save_backup_${slot}_${Date.now()}`, so a backup created in the
 * same millisecond as another silently OVERWROTE it - including its `reason`.
 * That is how a rotation-exempt snapshot (`before_overwrite`, `before_prestige`)
 * could be replaced by a routine one and then evicted: exactly the copy the
 * generational-retention work exists to protect. CI caught it as a flaky
 * assertion; the flake was the bug.
 */
let backupIdSequence = 0;

function nextBackupId(slot: number, timestamp: number): string {
  backupIdSequence = (backupIdSequence + 1) % 1_000_000;
  return `${BACKUP_PREFIX}${slot}_${timestamp}_${backupIdSequence.toString(36)}`;
}

export async function createBackup(
  slot: number,
  data: string,
  reason: BackupReason | string = 'auto_save',
  preparsed?: NormalizedBackupPayload,
): Promise<string | null> {
  try {
    // Rate-limit the automatic ring only. `createBackup` never went through
    // `canCreateBackup`, so every 2-minute autosave - and every one of the 88
    // saveGame call sites - wrote a backup and rotated. Five entries deep, that
    // made the whole recovery history a few minutes long. Deliberate snapshots
    // (manual, before_overwrite, before_prestige…) are never throttled.
    if (reason === 'auto_save' && (await isAutoBackupThrottled(slot))) return null;

    const { state, canonicalSaveData } = preparsed ?? normalizeBackupPayload(data);
    const canonicalChecksum = calculateChecksum(canonicalSaveData);
    const canonicalHmac = calculateHmacSignature(canonicalSaveData);
    const timestamp = Date.now();
    const backupId = nextBackupId(slot, timestamp);
    
    const gameInfo = extractGameInfo(state);
    
    const backupData = {
      data: canonicalSaveData,
      checksum: canonicalChecksum,
      hmac: canonicalHmac,
      metadata: {
        id: backupId,
        slot,
        timestamp,
        size: canonicalSaveData.length,
        reason,
        gameInfo,
      } as BackupMetadata
    };

    // CHECK THE RETURN. `safeSetItem` does NOT throw on a full device - it
    // catches the quota error, tries its own cleanup, and returns `false`. So
    // the quota branch in the catch below was unreachable dead code, and this
    // path did all three of the wrong things on a device that could not store
    // the backup: logged "Created backup", ROTATED (evicting a real, existing
    // backup to make room for nothing), and returned an id for a key that does
    // not exist. The recovery tier reported success while destroying recovery
    // points. Found by the quota-retry regression test.
    const write = await safeSetItemResult(backupId, JSON.stringify(backupData));
    if (!write.ok) {
      // Branch on the CAUSE. The catch below responds to a quota error by
      // deleting backups across EVERY slot down to one apiece; running that
      // after a transient I/O blip destroys recovery points for no reason. Only
      // a confirmed quota failure earns the cleanup-and-retry path - anything
      // else returns null, so the caller learns the backup did not land and
      // rotation never runs.
      if (write.quotaExceeded) {
        const quotaError: Error & { name: string } = new Error(`Storage quota rejected backup ${backupId}`);
        quotaError.name = 'QuotaExceededError';
        throw quotaError;
      }
      logger.error(`Backup for slot ${slot} was rejected by storage; not rotating`);
      return null;
    }
    // Maintain the cheap throttle stamp so `isAutoBackupThrottled` never has to
    // fall back to parsing every backup blob.
    await recordBackupTime(slot);
    logger.info(`Created backup for slot ${slot}: ${backupId} (${reason})`);

    // Rotate backups to keep only the latest ones. Only ever after a CONFIRMED
    // write - rotating for a backup that did not land is a pure net loss.
    await rotateBackups(slot);

    return backupId;
  } catch (error: any) {
    // Handle quota exceeded error by cleaning up old backups and retrying
    if (error?.name === 'QuotaExceededError' || error?.message?.includes('quota')) {
      logger.warn(`Storage quota exceeded when creating backup for slot ${slot}. Attempting cleanup...`);
      
      try {
        // Clean up old backups more aggressively - the quota policy keeps the
        // newest rotatable backup and the newest few of each PROTECTED reason
        // (SAVE-4). It used to keep only the single newest backup of any kind,
        // which deleted the pre-prestige / pre-overwrite copies first.
        const backups = await listBackups(slot);
        const keysToDelete = backupsToEvict(backups, Date.now(), 'quota');
        if (keysToDelete.length > 0) {
          await safeMultiRemove(keysToDelete);
          logger.info(`Cleaned up ${keysToDelete.length} old backups for slot ${slot} due to quota`);
        }
        
        // Also clean up old backups from other slots if needed
        try {
          const allKeys = await safeGetAllKeys();
          const allBackupKeys = allKeys.filter(key => key.startsWith(BACKUP_PREFIX));
          
          // Group by slot
          const backupsBySlot: { [slot: number]: BackupMetadata[] } = {};
          for (const key of allBackupKeys) {
            try {
              const item = await safeGetItem(key);
              if (item) {
                const parsed = JSON.parse(item);
                if (parsed.metadata) {
                  const backupSlot = parsed.metadata.slot;
                  if (!backupsBySlot[backupSlot]) {
                    backupsBySlot[backupSlot] = [];
                  }
                  backupsBySlot[backupSlot].push(parsed.metadata);
                }
              }
            } catch (e) {
              // Skip corrupted entries
            }
          }
          
          // Clean up old backups from all slots, same quota policy per slot.
          let totalCleaned = 0;
          const cleanupNow = Date.now();
          for (const [_slotNum, slotBackups] of Object.entries(backupsBySlot)) {
            const toDelete = backupsToEvict(slotBackups, cleanupNow, 'quota');
            if (toDelete.length > 0) {
              await safeMultiRemove(toDelete);
              totalCleaned += toDelete.length;
            }
          }
          
          if (totalCleaned > 0) {
            logger.info(`Cleaned up ${totalCleaned} old backups across all slots`);
          }
        } catch (cleanupError) {
          logger.error('Error during aggressive backup cleanup:', cleanupError);
        }
        
        // Retry creating the backup after cleanup
        try {
          const retryTimestamp = Date.now();
          // Through `nextBackupId`, not the raw template: this retry runs in the
          // same millisecond as the write that just failed, so a bare
          // `${slot}_${timestamp}` id is the MOST likely of all of them to
          // collide with a live backup and overwrite its `reason`.
          const retryBackupId = nextBackupId(slot, retryTimestamp);

          // Re-derive from the original data parameter (same as outer scope)
          const retryPayload = normalizeBackupPayload(data);
          const retryCanonicalSaveData = retryPayload.canonicalSaveData;
          const retryCanonicalChecksum = calculateChecksum(retryCanonicalSaveData);
          const retryCanonicalHmac = calculateHmacSignature(retryCanonicalSaveData);
          const retryGameInfo = extractGameInfo(retryPayload.state);

          const retryBackupData = {
            data: retryCanonicalSaveData,
            checksum: retryCanonicalChecksum,
            hmac: retryCanonicalHmac,
            metadata: {
              id: retryBackupId,
              slot,
              timestamp: retryTimestamp,
              size: retryCanonicalSaveData.length,
              reason,
              gameInfo: retryGameInfo,
            } as BackupMetadata
          };

          if (!(await safeSetItem(retryBackupId, JSON.stringify(retryBackupData)))) {
            logger.error(`Backup for slot ${slot} still rejected by storage after cleanup`);
            return null;
          }
          // F-13: the retry path skipped BOTH pieces of post-write bookkeeping
          // the happy path does, so a backup that only landed on the second
          // attempt (a) left the throttle stamp stale, which made
          // `isAutoBackupThrottled` fall back to parsing every backup blob on a
          // device that has just proved it is short on storage, and (b) never
          // rotated - the ring grew past its cap on the one device that cannot
          // afford it, making the next quota failure more likely. Same order as
          // above: only ever after a CONFIRMED write.
          await recordBackupTime(slot);
          logger.info(`Created backup for slot ${slot} after cleanup: ${retryBackupId} (${reason})`);
          await rotateBackups(slot);
          return retryBackupId;
        } catch (retryError) {
          logger.error(`Failed to create backup for slot ${slot} even after cleanup`, retryError);
          return null;
        }
      } catch (cleanupError) {
        logger.error(`Failed to cleanup backups for slot ${slot}:`, cleanupError);
        return null;
      }
    }
    
    logger.error(`Failed to create backup for slot ${slot}`, error);
    return null;
  }
}

/**
 * Create a backup directly from a live GameState object.
 *
 * This used to stringify the RAW state and hand it to `createBackup`, whose
 * first step is `normalizeBackupPayload` → `decodePersistedSaveEnvelope`. A raw
 * state has no `v: 2`, so on any build where unsigned legacy saves are refused
 * - which is EVERY shipped build (`shouldAllowUnsignedLegacySaves()` is true
 * only under __DEV__ or an env flag that `scripts/preflightSaveSigning.js`
 * hard-errors on for production) - the decode returned "Unsigned legacy save
 * format is not accepted", `normalizeBackupPayload` threw, and `createBackup`'s
 * catch swallowed it into `return null`. Because it never rejected, the
 * `.catch()` at the call site never fired and the save path reported success:
 * no shipped build has ever written a backup, while dev worked fine. Wrapping
 * the state in a canonical envelope here is the fix (2026-07-28 audit PERF-1).
 *
 * The state object and the envelope are both passed through, so `createBackup`
 * does not decode and re-encode what we just built (PERF-1's sibling PERF-3);
 * the stringify is also deferred by one macrotask so a large save does not
 * block the frame that triggered it.
 */
/**
 * PERF-2: the rolling AUTO backups leave `checkpoints` out, exactly as the slot
 * write does (saveQueue `performSave`). Checkpoints were ~62% of a late-game
 * state (430-470KB of ~700KB measured at week 500) and already live in the
 * slot's signed checkpoint sidecar, so every auto backup re-serialized, CRC'd
 * and HMAC'd them for nothing, and each slot kept five copies on disk.
 *
 * Restoring such a backup writes a payload with no `checkpoints` key into the
 * slot, and `loadGame` then reattaches the sidecar through
 * `filterCheckpointsForState` - the same path every ordinary slot load takes -
 * so a same-life restore keeps every rewind target that predates it.
 *
 * Only `auto_save`: the deliberate one-off snapshots (`before_prestige`,
 * `before_restore`, a manual backup) stay self-contained, because the life
 * they protect is exactly the one whose sidecar is about to be replaced. The
 * three built from SLOT bytes (`before_restore`, `before_overwrite`, manual)
 * get there through `withSidecarCheckpointsInline` - the slot payload itself
 * never carries checkpoints (SAVE-2).
 */
export function stripSidecarCheckpointsForAutoBackup<T>(state: T, reason: string): T {
  if (reason !== 'auto_save' || !state || typeof state !== 'object') return state;
  if (!('checkpoints' in (state as object))) return state;
  const { checkpoints: _sidecarOwned, ...rest } = state as T & { checkpoints?: unknown };
  return rest as T;
}

/**
 * SAVE-2: make a backup built from SLOT bytes self-contained.
 *
 * Every slot write strips `checkpoints` into the signed sidecar, so the slot
 * envelope a manual / `before_overwrite` / `before_restore` backup copies has
 * none. Restoring such a backup then reattached whatever the sidecar held at
 * restore time: nothing, after a new life had replaced the slot, or the wrong
 * years after the same life had played on. Decode the envelope, read the
 * slot's sidecar, keep only what belongs to this save, and re-sign with the
 * checkpoints inline - the same shape `before_prestige` already stores.
 *
 * Falls back to the original bytes whenever anything is off (an envelope that
 * does not verify, inline checkpoints already present, an absent or unreadable
 * sidecar), so a save that no longer verifies is still captured byte-for-byte.
 * Never throws.
 */
async function withSidecarCheckpointsInline(slot: number, envelope: string): Promise<string> {
  try {
    const decoded = decodePersistedSaveEnvelope(envelope, { allowLegacy: shouldAllowUnsignedLegacySaves() });
    if (!decoded.valid || typeof decoded.data !== 'string') return envelope;
    const state: unknown = JSON.parse(decoded.data);
    if (!state || typeof state !== 'object' || Array.isArray(state)) return envelope;
    if ((state as { checkpoints?: unknown }).checkpoints !== undefined) return envelope;
    const { readCheckpointSidecar, filterCheckpointsForState } = await import('@/utils/checkpointSidecar');
    const sidecar = await readCheckpointSidecar(slot);
    if (!sidecar || sidecar.length === 0) return envelope;
    const checkpoints = filterCheckpointsForState(sidecar, state as Parameters<typeof filterCheckpointsForState>[1]);
    if (checkpoints.length === 0) return envelope;
    return createSaveEnvelope(JSON.stringify({ ...(state as object), checkpoints }));
  } catch (error) {
    logger.warn(`Could not inline sidecar checkpoints into a slot ${slot} backup (copied verbatim)`, { error });
    return envelope;
  }
}

export async function createBackupFromState(
  slot: number,
  state: any,
  reason: string
): Promise<string | null> {
  try {
    // THROTTLE FIRST, serialize second. Everything below - stringify, CRC32,
    // HMAC - is wasted work when `createBackup` is about to refuse this backup
    // for being inside the 60-second window. See `isAutoBackupThrottled`.
    if (reason === 'auto_save' && (await isAutoBackupThrottled(slot))) return null;

    // Yield: the caller (auto-save, onboarding) is on the JS thread and does not
    // await the result, so the stringify below should not run in the same frame.
    // Same idiom as the save queue's pre-serialize yield.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const backupState = stripSidecarCheckpointsForAutoBackup(state, reason);
    const stateJson = JSON.stringify(backupState);
    const canonicalSaveData = createSaveEnvelope(stateJson);
    return createBackup(slot, canonicalSaveData, reason, { state: backupState, canonicalSaveData });
  } catch (error) {
    logger.error('Failed to create backup from state', error);
    return null;
  }
}

/**
 * List available backups for a slot
 */
export async function listBackups(slot: number): Promise<BackupMetadata[]> {
  try {
    const keys = await safeGetAllKeys();
    const backupKeys = keys.filter(key => key.startsWith(`${BACKUP_PREFIX}${slot}_`));

    const backups: BackupMetadata[] = [];

    for (const key of backupKeys) {
      try {
        const item = await safeGetItem(key);
        if (item) {
          const parsed = JSON.parse(item);
          if (parsed.metadata) {
            backups.push(parsed.metadata);
          }
        }
      } catch (e) {
        // Skip corrupted backup entries
        logger.warn(`Found corrupted backup entry: ${key}`);
      }
    }
    
    // Sort by timestamp descending (newest first)
    return backups.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    logger.error(`Failed to list backups for slot ${slot}`, error);
    return [];
  }
}

/**
 * Load a specific backup
 */
export async function loadBackup(backupId: string): Promise<{ data: string; checksum: string } | null> {
  try {
    const item = await safeGetItem(backupId);
    if (!item) return null;

    const parsed = JSON.parse(item);
    if (!parsed || typeof parsed.data !== 'string' || typeof parsed.checksum !== 'string') {
      logger.warn(`Backup envelope malformed: ${backupId}`);
      return null;
    }

    const expectedHmac = typeof parsed.hmac === 'string' ? parsed.hmac : undefined;
    const expectedSignature = typeof parsed.signature === 'string' ? parsed.signature : undefined;
    // P1-9: verify backups with the SAME strict envelope check as primary saves -
    // requires HMAC or signature (CRC32 alone is not tamper-evidence). Previously
    // loadBackup used verifySaveData, which accepts checksum-only during the weak
    // migration window, making the recovery path a weaker integrity tier than the
    // main slot loader.
    const valid = verifySaveEnvelopeData(parsed.data, parsed.checksum, expectedSignature, expectedHmac);
    if (!valid) {
      logger.warn(`Backup verification failed (missing/invalid HMAC or signature): ${backupId}`);
      return null;
    }
    return {
      data: parsed.data,
      checksum: parsed.checksum
    };
  } catch (error) {
    logger.error(`Failed to load backup ${backupId}`, error);
    return null;
  }
}

/**
 * Restore a slot from a backup
 * Returns the restored state object if successful, null otherwise
 */
export async function restoreFromBackup(
  slot: number,
  backupId: string,
  intent: RestoreIntent = 'recovery'
): Promise<{ success: boolean; state?: any; error?: string }> {
  // A menu suspension stops new autosaves, not storage I/O already in flight.
  // Serialize the entire read/snapshot/replace sequence with normal saves.
  let token: MutexToken | undefined;
  try {
    token = await saveLoadMutex.acquire('save');
    const backup = await loadBackup(backupId);
    if (!backup) {
      logger.error(`Backup not found: ${backupId}`);
      return { success: false, error: 'Backup not found' };
    }
    
    // Parse backup payload
    let backupState: any;
    let canonicalBackupData = '';
    try {
      const normalized = normalizeBackupPayload(backup.data);
      backupState = normalized.state;
      canonicalBackupData = normalized.canonicalSaveData;
    } catch (e) {
      logger.error(`Backup data corrupted: ${backupId}`);
      return { success: false, error: 'Backup data is corrupted' };
    }
    
    // CRASH FIX (A-1): Read from double-buffer system
    const { readSaveSlot } = await import('@/utils/saveValidation');
    const currentData = await readSaveSlot(slot);
    let currentState: any = {};
    if (currentData) {
      try {
        const decodedCurrent = decodePersistedSaveEnvelope(currentData, { allowLegacy: shouldAllowUnsignedLegacySaves() });
        if (decodedCurrent.valid && typeof decodedCurrent.data === 'string') {
          currentState = JSON.parse(decodedCurrent.data);
        }
      } catch (e) {
        // Current state corrupted, allow restore.
      }
    }
    
    // ANTI-EXPLOIT: Check if restore is allowed
    const exploitCheck = await canRestoreBackup(slot, backupState, currentState, intent);
    if (!exploitCheck.allowed) {
      logger.warn(`Restore blocked: ${exploitCheck.exploitType} - ${exploitCheck.reason}`);
      return { success: false, error: exploitCheck.reason };
    }
    
    // BRC-14: a restore is itself destructive - it discards the state it
    // replaces. Snapshot that first, so picking the wrong entry out of the list
    // is not a one-way door. `currentData` is already a persisted envelope,
    // which is exactly what createBackup takes, so nothing is re-encoded and a
    // save that no longer verifies is still captured byte-for-byte.
    // N6: the inlined copy is larger (up to three checkpoint snapshots). If it
    // does not land, retry with the raw slot bytes rather than dropping the
    // safety copy without a word - a copy without checkpoints beats none.
    if (currentData) {
      const outgoing = await withSidecarCheckpointsInline(slot, currentData);
      const safetyId = await createBackup(slot, outgoing, 'before_restore').catch(() => null);
      if (!safetyId && outgoing !== currentData) {
        logger.warn(`before_restore backup with inline checkpoints failed for slot ${slot}; retrying with the raw slot bytes`);
        await createBackup(slot, currentData, 'before_restore').catch(() => null);
      }
    }

    // Write through the SAME path a real save uses. This used to be
    // `atomicSave`, which writes only the legacy single key `save_slot_N` -
    // but every save since the double-buffer landed writes `_A`/`_B` and sets
    // the `_active` pointer, and `doubleBufferLoad` consults that pointer FIRST,
    // falling through to the legacy key only when the pointer is missing AND
    // both buffers fail (and even then only when `allowLegacy`, which is false
    // on every signed production build). So on any device that had saved even
    // once, a "successful" restore reported success and the next load served
    // the pre-restore buffer - the player was told it worked and got their
    // unrestored save back.
    const mainSaveKey = `save_slot_${slot}`;
    const restoreResult = await doubleBufferSave(mainSaveKey, canonicalBackupData);
    if (!restoreResult.success) {
      logger.error(`Atomic restore failed for slot ${slot}: ${restoreResult.error}`);
      return { success: false, error: restoreResult.error || 'Failed to restore backup atomically' };
    }

    // Drop any stale legacy blob so it can never outrank the restore on a build
    // that does allow legacy reads. Non-critical: the pointer already wins.
    await safeRemoveItem(mainSaveKey).catch(() => {});

    // SAV-4 (swarm 3): queued and journalled writes for this slot belong to
    // the timeline the restore just replaced. The replay's only rollback guard
    // compares against the slot meta, which a restore deletes and which is
    // then regenerated from the OLDER restored blob, so a journalled op from
    // the abandoned timeline always passed it and overwrote the restore on the
    // next launch. Same call `deleteSaveSlot` makes (audit SAVE-8). We hold
    // the save lock, so no write for this slot is in flight. Dynamic import:
    // saveQueue imports this module. Best-effort - the restore has landed.
    try {
      const { saveQueue } = await import('@/utils/saveQueue');
      if (saveQueue && typeof saveQueue.discardSlot === 'function') {
        await saveQueue.discardSlot(slot);
      }
    } catch (discardError) {
      logger.warn(`[restoreFromBackup] Could not discard queued saves for slot ${slot} (non-critical)`, { error: discardError });
    }

    // The slot blob was just OVERWRITTEN with the backup, so the cached per-slot
    // summary is now stale - invalidate it BEFORE reporting success so no caller
    // can navigate to a menu that still reads the pre-restore name/age.
    // ensureSaveSlotMeta regenerates it from the restored blob on the next menu
    // visit. Errors swallowed (invalidation must not fail the restore).
    await import('@/utils/saveSlotMeta').then((m) => m.deleteSaveSlotMeta(slot)).catch(() => {});

    // Update protected state with restored state
    await updateProtectedState(slot, backupState);
    
    logger.info(`Restored slot ${slot} from backup ${backupId}`);
    return { success: true, state: backupState };
  } catch (error) {
    logger.error(`Failed to restore backup ${backupId} to slot ${slot}`, error);
    return { success: false, error: 'Failed to restore backup' };
  } finally {
    if (token !== undefined) saveLoadMutex.release(token);
  }
}

/**
 * Snapshot whatever a slot currently holds, BEFORE something overwrites it.
 *
 * The two production backup call sites both passed the state being WRITTEN: the
 * autosave under 'auto_save', and onboarding under the tag 'before_onboarding'
 * - which reads like a pre-overwrite snapshot and was a snapshot of the thing
 * doing the overwriting. Nothing in the app ever copied the outgoing save, so
 * an overwrite had no rescue copy at all.
 *
 * Reads the persisted envelope and stores it verbatim - no decode, no re-encode,
 * so a save that no longer verifies is still captured byte-for-byte and stays
 * recoverable. Returns the backup id, or null when the slot held nothing.
 * Never throws: this must not be able to block the write it precedes.
 */
export async function snapshotOutgoingSave(
  slot: number,
  reason: BackupReason = 'before_overwrite',
): Promise<string | null> {
  try {
    const { readSaveSlot, shouldAllowUnsignedLegacySaves: allowLegacyFn } = await import(
      '@/utils/saveValidation'
    );
    const existing = await readSaveSlot(slot, undefined, { allowLegacy: allowLegacyFn() });
    if (!existing) return null;
    return await createBackup(slot, await withSidecarCheckpointsInline(slot, existing), reason);
  } catch (error) {
    logger.warn(`Could not snapshot outgoing save for slot ${slot} (non-critical)`, { error });
    return null;
  }
}

/**
 * Delete old backups to save space
 */
async function rotateBackups(slot: number) {
  try {
    const backups = await listBackups(slot);

    // Generational retention over the rotatable ones: the newest few, plus the
    // newest survivor in each older age band. A flat newest-5 spanned roughly
    // ten minutes of play on the 2-minute autosave, so a player who noticed the
    // problem an hour later had nothing left that predated it. This keeps the
    // count bounded while guaranteeing something older than the current session.
    // Protected reasons keep their newest few each (see backupsToEvict).
    const keysToDelete = backupsToEvict(backups, Date.now(), 'rotate');
    if (keysToDelete.length > 0) {
      await safeMultiRemove(keysToDelete);
      logger.info(`Removed ${keysToDelete.length} old backups for slot ${slot}`);
    }
  } catch (error) {
    logger.error(`Failed to rotate backups for slot ${slot}`, error);
  }
}

/**
 * Create a manual backup with optional label
 * This is the one-tap backup function for users
 */
export async function createManualBackup(
  slot: number,
  label?: string
): Promise<{ success: boolean; backupId?: string; error?: string }> {
  try {
    // CRASH FIX (A-1): Read from double-buffer system
    const { readSaveSlot } = await import('@/utils/saveValidation');
    const slotData = await readSaveSlot(slot);
    
    if (!slotData) {
      return { success: false, error: 'No save data found for this slot' };
    }
    const saveData = await withSidecarCheckpointsInline(slot, slotData);
    
    // Parse state to check for exploits and extract game info
    let gameState: any;
    let canonicalSaveData = '';
    let gameInfo: BackupGameInfo | undefined;
    try {
      const normalized = normalizeBackupPayload(saveData);
      gameState = normalized.state;
      canonicalSaveData = normalized.canonicalSaveData;
      gameInfo = extractGameInfo(gameState);
    } catch (e) {
      logger.warn('Could not parse save data for game info extraction');
      return { success: false, error: 'Save data is corrupted' };
    }
    
    // ANTI-EXPLOIT: Check if backup creation is allowed
    const exploitCheck = await canCreateBackup(slot, gameState);
    if (!exploitCheck.allowed) {
      logger.warn(`Backup blocked: ${exploitCheck.exploitType} - ${exploitCheck.reason}`);
      return { success: false, error: exploitCheck.reason };
    }
    
    // Update protected state before creating backup
    await updateProtectedState(slot, gameState);
    
    const checksum = calculateChecksum(canonicalSaveData);
    const hmac = calculateHmacSignature(canonicalSaveData);
    const timestamp = Date.now();
    const backupId = nextBackupId(slot, timestamp);
    
    const backupData = {
      data: canonicalSaveData,
      checksum,
      hmac,
      metadata: {
        id: backupId,
        slot,
        timestamp,
        size: canonicalSaveData.length,
        reason: 'manual' as BackupReason,
        label: label || undefined,
        gameInfo,
      }
    };
    
    // Same unchecked-write bug as `createBackup`, and worse here: this is the
    // player DELIBERATELY asking to protect a moment. It reported success and
    // rotated - evicting a real backup - while storing nothing.
    if (!(await safeSetItem(backupId, JSON.stringify(backupData)))) {
      logger.error(`Manual backup for slot ${slot} was rejected by storage`);
      return { success: false, error: 'Not enough storage space to save this backup. Free up space and try again.' };
    }

    // Record backup time for rate limiting
    await recordBackupTime(slot);
    logger.info(`Created manual backup for slot ${slot}: ${backupId}${label ? ` (${label})` : ''}`);

    // Only after a confirmed write — see createBackup.
    await rotateBackups(slot);

    return { success: true, backupId };
  } catch (error: any) {
    logger.error(`Failed to create manual backup for slot ${slot}`, error);
    return { success: false, error: error?.message || 'Unknown error' };
  }
}

/**
 * Delete a specific backup by ID
 */
export async function deleteBackup(backupId: string): Promise<boolean> {
  try {
    // Verify the backup exists
    const item = await safeGetItem(backupId);
    if (!item) {
      logger.warn(`Backup not found for deletion: ${backupId}`);
      return false;
    }

    await safeRemoveItem(backupId);
    logger.info(`Deleted backup: ${backupId}`);
    return true;
  } catch (error) {
    logger.error(`Failed to delete backup ${backupId}`, error);
    return false;
  }
}

/**
 * Delete all backups for a specific slot
 * Returns the number of backups deleted
 */
export async function deleteAllBackupsForSlot(slot: number): Promise<number> {
  try {
    const backups = await listBackups(slot);
    
    if (backups.length === 0) {
      return 0;
    }
    
    const keysToDelete = backups.map(b => b.id);
    await safeMultiRemove(keysToDelete);

    logger.info(`Deleted all ${keysToDelete.length} backups for slot ${slot}`);
    return keysToDelete.length;
  } catch (error) {
    logger.error(`Failed to delete all backups for slot ${slot}`, error);
    return 0;
  }
}

/**
 * Get storage usage information for all backups
 */
export async function getBackupStorageInfo(): Promise<BackupStorageInfo> {
  try {
    const keys = await safeGetAllKeys();
    const backupKeys = keys.filter(key => key.startsWith(BACKUP_PREFIX));

    let totalSize = 0;
    const backupsBySlot: { [slot: number]: { count: number; size: number } } = {};

    // Initialize slots 1-3
    for (let i = 1; i <= 3; i++) {
      backupsBySlot[i] = { count: 0, size: 0 };
    }

    for (const key of backupKeys) {
      try {
        const item = await safeGetItem(key);
        if (item) {
          const parsed = JSON.parse(item);
          const size = item.length;
          const slot = parsed.metadata?.slot;
          
          totalSize += size;
          
          if (slot && backupsBySlot[slot]) {
            backupsBySlot[slot].count++;
            backupsBySlot[slot].size += size;
          }
        }
      } catch (e) {
        // Skip corrupted entries
      }
    }
    
    return {
      totalSize,
      maxSize: MAX_TOTAL_BACKUP_SIZE,
      backupsBySlot,
    };
  } catch (error) {
    logger.error('Failed to get backup storage info', error);
    return {
      totalSize: 0,
      maxSize: MAX_TOTAL_BACKUP_SIZE,
      backupsBySlot: {
        1: { count: 0, size: 0 },
        2: { count: 0, size: 0 },
        3: { count: 0, size: 0 },
      },
    };
  }
}

/**
 * List all backups across all slots
 */
export async function listAllBackups(): Promise<BackupMetadata[]> {
  try {
    const keys = await safeGetAllKeys();
    const backupKeys = keys.filter(key => key.startsWith(BACKUP_PREFIX));

    const backups: BackupMetadata[] = [];

    for (const key of backupKeys) {
      try {
        const item = await safeGetItem(key);
        if (item) {
          const parsed = JSON.parse(item);
          if (parsed.metadata) {
            backups.push(parsed.metadata);
          }
        }
      } catch (e) {
        logger.warn(`Found corrupted backup entry: ${key}`);
      }
    }
    
    // Sort by timestamp descending (newest first)
    return backups.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    logger.error('Failed to list all backups', error);
    return [];
  }
}

// Compatibility aliases
export const createBackupBeforeMajorAction = createBackupFromState;
export const saveBackupManager = {
  listBackups,
  restoreBackup: restoreFromBackup,
  createManualBackup,
  deleteBackup,
  deleteAllBackupsForSlot,
  getBackupStorageInfo,
  listAllBackups,
  canCreateBackup,
  canRestoreBackup,
  updateProtectedState,
  getProtectedState,
  clearProtectedState,
};
