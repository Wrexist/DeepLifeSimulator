/**
 * "Is a promotion ready?" - answered once (PLAY-2).
 *
 * The Work tab already got this right: its hero card reads `currentJobAtMax`
 * and shows "Top of the ladder" with no button. Home's contextual tip, the
 * weekly recap badge and the in-app review beat each re-derived the signal as
 * `progress >= 100` with no level check, and progress stays at 100 on the
 * last rung. So a Fleet Manager (Lv 6/6) was told "Promotion ready. Collect it
 * in the Work tab." every week for the rest of the life, pointing at a button
 * that does not exist.
 *
 * Every surface that says "promotion ready" reads one of these instead.
 */
import type { Career, GameState } from '@/contexts/game/types';
import { getPromotionEligibility } from '@/lib/careers/promotionGating';

type CareerLike = Pick<Career, 'level' | 'levels'> | null | undefined;

/** The held career, or undefined. Same lookup the Work hero uses. */
export function currentCareerOf(
  state: Pick<GameState, 'careers' | 'currentJob'> | null | undefined,
): Career | undefined {
  if (!state?.currentJob) return undefined;
  return (state.careers ?? []).find((c) => c?.id === state.currentJob && c.accepted);
}

/** True on the last rung of a ladder (or a ladder with no rungs). */
export function isAtTopOfLadder(career: CareerLike): boolean {
  if (!career) return false;
  const levels = Array.isArray(career.levels) ? career.levels : [];
  return levels.length === 0 || career.level >= levels.length - 1;
}

/**
 * The exact condition under which the Work hero offers a Promote button
 * (`currentJobCanPromote` in app/(tabs)/work.tsx): accepted, progress 100,
 * not on the last rung, and the review / tenure gates pass.
 */
export function isPromotionReady(career: Career | null | undefined, weeksLived: number | undefined): boolean {
  return getPromotionEligibility(career, weeksLived).eligible;
}

/** `isPromotionReady` for the player's current job. */
export function currentPromotionReady(
  state: Pick<GameState, 'careers' | 'currentJob' | 'weeksLived'> | null | undefined,
): boolean {
  return isPromotionReady(currentCareerOf(state), state?.weeksLived);
}

/**
 * What the weekly recap may say about the career, from the tick's stored
 * progress plus the live ladder position.
 *
 *  - 'none'     nothing to say (no progress, or already at the top - there is
 *               no next rung, so neither "Promotion N%" nor "ready" is true)
 *  - 'ready'    progress 100 and a rung above
 *  - 'progress' part-way to the next rung
 */
export type RecapPromotionBadge = 'none' | 'ready' | 'progress';

export function recapPromotionBadge(progressPercent: number, career: CareerLike): RecapPromotionBadge {
  const pct = Number.isFinite(progressPercent) ? progressPercent : 0;
  if (pct <= 0) return 'none';
  if (isAtTopOfLadder(career)) return 'none';
  return pct >= 100 ? 'ready' : 'progress';
}

/**
 * The value the tick should store as `weekResult.careerProgressPercent`: the
 * career's progress, or 0 on the last rung (there is nothing left to progress
 * toward). Consumers gate on the ladder themselves as well, so this is belt
 * and braces for any reader that only sees the number.
 */
export function recapCareerProgressPercent(career: (CareerLike & { progress?: number }) | null | undefined): number {
  if (!career || isAtTopOfLadder(career)) return 0;
  return typeof career.progress === 'number' && Number.isFinite(career.progress) ? career.progress : 0;
}
