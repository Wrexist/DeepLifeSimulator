/**
 * What the launcher has already SHOWN this session (audit/S3.md §L1, owner
 * decision 3).
 *
 * Two presentation moments need memory of what the player has seen:
 *
 *   - the install ring: an app that sat LOCKED on the grid earlier this
 *     session and is open now "installs" (ring fills, then full colour);
 *   - the laptop screen: the computer host's stage lights its laptop screen
 *     over 400 ms the first time the tab is opened, then stays lit.
 *
 * Neither may touch the save format (owner decision 3), so both live here, in
 * module memory: they reset when the JS runtime does. The cost is known and
 * accepted: after a relaunch the laptop lights once more, and an app unlocked
 * while the app was closed opens without its ring (nothing saw it locked).
 * Nothing here reads or writes game state, and nothing here changes what an
 * app does or whether it opens - `unlockTier` alone decides that.
 */

/** Apps the player has seen locked on a grid this session, by catalogue id. */
const seenLocked = new Set<string>();
let computerScreenLit = false;
/**
 * The life the record belongs to (`lineageId:generationNumber`). Loading a
 * different save or starting the next generation is a different life: what a
 * previous life saw locked must not make this one's apps "install" (Stage 7D
 * review S1, where a fresh save then an advanced one rang every app at once).
 */
let recordLife: string | null = null;

function forLife(lifeKey: string): void {
  if (recordLife !== lifeKey) {
    seenLocked.clear();
    recordLife = lifeKey;
  }
}

/** Record the ids that are locked on screen right now, for this life. */
export function noteLockedApps(ids: Iterable<string>, lifeKey: string): void {
  forLife(lifeKey);
  for (const id of ids) seenLocked.add(id);
}

/**
 * The open ids that were seen locked earlier this session. Each one is handed
 * out ONCE (it leaves the record), so the ring plays once per unlock even with
 * both launcher hosts mounted.
 */
export function takeNewlyUnlocked(openIds: Iterable<string>, lifeKey: string): string[] {
  forLife(lifeKey);
  const fresh: string[] = [];
  for (const id of openIds) {
    if (seenLocked.delete(id)) fresh.push(id);
  }
  return fresh;
}

/** Whether the computer host has already lit its laptop screen this session. */
export function hasLitComputerScreen(): boolean {
  return computerScreenLit;
}

export function markComputerScreenLit(): void {
  computerScreenLit = true;
}

/** Tests only: forget the session. */
export function resetLauncherSession(): void {
  seenLocked.clear();
  computerScreenLit = false;
  recordLife = null;
}
