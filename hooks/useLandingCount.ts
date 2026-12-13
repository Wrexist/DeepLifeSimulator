/**
 * `useLandingCount` - when a shown number should COUNT to its new value rather
 * than snap, and the tap that skips the count (Immersive 2 IM3-07).
 *
 * The count itself is `NumberHero`'s (`countUp` + `from`, the one sanctioned
 * JS-driven text animation, SYSTEM 5.4); this hook only decides when one runs:
 *
 *   - `counts(from, to, stepped)` says whether a change is worth a count
 *     (`stepped`: the `step` - e.g. `weeksLived` - advanced by exactly one,
 *     i.e. a week landed). Anything else snaps.
 *   - Reduce Motion: never counts; the value is simply there.
 *   - `skip()` lands the count at once (a tap on a counting number). It never
 *     consumes the tap: the caller still runs its own action, so a count can
 *     never block input.
 *   - The count ends by itself after `durationMs`.
 *
 * Derived during render (the "previous prop" pattern, as `HudCash` does), so
 * the first frame after a change already knows whether it is counting.
 */
import { useCallback, useEffect, useState } from 'react';

export interface LandingCount {
  /** A count is running: render `NumberHero countUp from={from}`. */
  counting: boolean;
  /** Where the running count starts. */
  from: number;
  /** Increments per count; use as a key to restart a count cleanly. */
  seq: number;
  /** Land the count now. Safe to call when not counting. */
  skip: () => void;
}

export interface LandingCountOptions {
  value: number;
  /** A monotonic step (the game week), or a constant when any change may count. */
  step: number;
  counts: (from: number, to: number, stepped: boolean) => boolean;
  reducedMotion: boolean;
  durationMs: number;
}

export function useLandingCount({ value, step, counts, reducedMotion, durationMs }: LandingCountOptions): LandingCount {
  const safe = Number.isFinite(value) ? value : 0;
  const [track, setTrack] = useState({ value: safe, step, from: safe, seq: 0, counting: false });
  if (track.value !== safe || track.step !== step) {
    const changed = track.value !== safe;
    const run = !reducedMotion && changed && counts(track.value, safe, step === track.step + 1);
    setTrack({
      value: safe,
      step,
      from: track.value,
      seq: run ? track.seq + 1 : track.seq,
      counting: run,
    });
  }
  const counting = track.counting && !reducedMotion;
  const seq = track.seq;

  useEffect(() => {
    if (!counting) return undefined;
    const done = setTimeout(() => setTrack((t) => (t.seq === seq ? { ...t, counting: false } : t)), durationMs);
    return () => clearTimeout(done);
  }, [counting, seq, durationMs]);

  const skip = useCallback(() => {
    setTrack((t) => (t.counting ? { ...t, counting: false } : t));
  }, []);

  return { counting, from: track.from, seq, skip };
}

/** Net worth / cash: count when a week moved it by at least `share` of where it was (any move from <= 0). */
export function weekShareCounts(share: number) {
  return (from: number, to: number, stepped: boolean): boolean => {
    if (!stepped) return false;
    const change = Math.abs(to - from);
    if (!Number.isFinite(change) || change < 1) return false;
    if (!(Math.abs(from) > 0)) return true;
    return change / Math.abs(from) >= share;
  };
}

/** Gems count on a gain of at least this many (a claim, an achievement mint). */
export const GEM_COUNT_MIN = 5;

/**
 * Gems: count a GAIN of `GEM_COUNT_MIN` or more, at any time (gems arrive off
 * the week: claims, mints, purchases). A spend snaps: a balance that is still
 * counting down after a purchase would show gems the player no longer has.
 */
export function gemGainCounts(from: number, to: number): boolean {
  return Number.isFinite(from) && Number.isFinite(to) && to - from >= GEM_COUNT_MIN;
}
