/**
 * The week's land (Immersive 2, IM1-04 / IM1-02): after a COMMITTED week, the
 * one reaction for the Home stage and the one land beat. Shared by the HUD's
 * Next Week button and the jail's "Serve a Week", so every path that advances
 * a week answers the same way. Presentation only: committed state in, a cue
 * out; never call it inside an updater or the tick.
 */
import type { GameState } from '@/contexts/game/types';
import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import { duration } from '@/lib/config/theme';
import { weekReaction } from '@/lib/home/weekReaction';
import { cue } from '@/utils/cue';
import { logger } from '@/utils/logger';
import { flashRing, type PreviewVital } from '@/utils/ringPreview';
import { emitWeekPulse } from '@/utils/weekPulse';

/**
 * After a committed week: emit the ONE reaction for the Home stage now, and
 * fire the land cue (`light` haptic) once the numbers have landed. If a vital
 * crossed into critical this week, the land fires `warning` instead and that
 * ring flashes once (IM1-02). The `week`
 * SOUND is not played here: `GameAudioBridge` already plays it for every
 * committed week, so the cue is asked for its haptic only (`soundEnabled:
 * false`) rather than playing the sound twice. Keyed on the week, so the cue's
 * de-dupe can never fire it twice for one week. Reduce Motion: the numbers
 * jump, so the land is immediate (haptic unchanged). Exported for tests.
 */
export function announceWeekLanded(
  before: GameState,
  committed: GameState,
  reducedMotion: boolean,
  landRef: { current: ReturnType<typeof setTimeout> | null },
  since: GameState | null = null,
): void {
  try {
    // `since`: the last LANDED state, so changes made between weeks (a raise,
    // a move) still count as this week's change (Stage B, IM3-02).
    emitWeekPulse(weekReaction(before, committed, since));
  } catch (error) {
    // Decoration: a reaction must never break the week flow.
    logger.debug('week reaction unavailable', { error });
  }
  const crossed = criticalCrossing(before, committed);
  const land = () => {
    landRef.current = null;
    const key = `week:${committed.lineageId}:${committed.weeksLived}`;
    if (crossed) {
      // A vital crossed into critical this week (IM1-02 `warning`): the land's
      // one haptic is the warning instead of the light tap, and that ring
      // flashes once. Still one beat: the `week` sound is GameAudioBridge's,
      // so this cue's own sound stays off. Keyed on the week and the vital,
      // so it fires once per crossing and never repeats while it stays low.
      cue('warning', { soundEnabled: false, key: `${key}:${crossed}` });
      flashRing(crossed);
      return;
    }
    // Sound off here on purpose: GameAudioBridge plays `week` at this same
    // land moment and is its one player (no double play).
    cue('weekAdvance', { soundEnabled: false, key });
  };
  if (reducedMotion) {
    land();
    return;
  }
  landRef.current = setTimeout(land, duration.reveal);
}

/**
 * The vital this week pushed INTO the critical band (above `CRITICAL_VITAL`
 * before, at or under it after), or null. Several at once: the lowest. A vital
 * that was already critical is not a crossing, so a low week does not warn
 * again. Committed state only. Exported for tests.
 */
export function criticalCrossing(before: GameState, committed: GameState): PreviewVital | null {
  const vitals: PreviewVital[] = ['health', 'energy', 'happiness'];
  let worst: { vital: PreviewVital; value: number } | null = null;
  for (const vital of vitals) {
    const was = before.stats?.[vital];
    const now = committed.stats?.[vital];
    if (typeof was !== 'number' || typeof now !== 'number') continue;
    if (was > CRITICAL_VITAL && now <= CRITICAL_VITAL && (!worst || now < worst.value)) {
      worst = { vital, value: now };
    }
  }
  return worst ? worst.vital : null;
}

/**
 * Advance one week and, if a week actually committed, land it. For callers
 * that advance a week outside the HUD button (the jail's "Serve a Week"), so
 * the week still has its one beat. A rejected or no-op tick lands nothing.
 * Rejections from `nextWeek` propagate to the caller, which owns the error.
 */
export async function advanceWeekAndLand(
  nextWeek: () => Promise<unknown> | unknown,
  getState: () => GameState,
  reducedMotion: boolean,
  landRef: { current: ReturnType<typeof setTimeout> | null },
): Promise<boolean> {
  const before = getState();
  await nextWeek();
  const committed = getState();
  if (committed.weeksLived !== before.weeksLived + 1) return false;
  announceWeekLanded(before, committed, reducedMotion, landRef, before);
  return true;
}
