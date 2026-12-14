/**
 * Slider feel (IM1-06): the pure half of the detents and hold-to-repeat
 * steppers that `AmountSlider` and `AccountTransferPanel` share.
 *
 * Presentation only. Nothing here reads or writes game state.
 */

/** The stops a drag ticks on: the same stops the chips offer, plus 0. */
export const SLIDER_DETENTS = [0, 0.25, 0.5, 0.75, 1] as const;

/** The thumb's scale while a finger holds it. Reduce Motion: stays at 1. */
export const THUMB_HELD_SCALE = 1.2;

/** A hold on a stepper waits this long before it starts repeating. */
export const HOLD_REPEAT_DELAY_MS = 300;
/** The first repeat interval, and the fastest it accelerates to (the cap). */
export const HOLD_REPEAT_START_MS = 160;
export const HOLD_REPEAT_MIN_MS = 80;
/** Each repeat shortens the next interval by this factor, down to the cap. */
const HOLD_REPEAT_ACCEL = 0.8;

const EPS = 1e-9;

/**
 * True when a move from ratio `prev` to ratio `next` passes over a detent or
 * lands on one. Leaving a detent does not count, and a move that stays put
 * does not count, so a drag ticks once per stop crossed and never on jitter.
 */
export function crossesDetent(
  prev: number,
  next: number,
  detents: readonly number[] = SLIDER_DETENTS,
): boolean {
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return false;
  if (Math.abs(next - prev) < EPS) return false;
  const lo = Math.min(prev, next);
  const hi = Math.max(prev, next);
  return detents.some((d) => {
    if (Math.abs(d - next) < EPS) return true; // landed on it
    if (Math.abs(d - prev) < EPS) return false; // left it
    return d > lo && d < hi; // passed over it
  });
}

/** The interval after `ms`: faster each repeat, never under the cap. */
export function nextHoldInterval(ms: number): number {
  return Math.max(HOLD_REPEAT_MIN_MS, Math.round(ms * HOLD_REPEAT_ACCEL));
}
