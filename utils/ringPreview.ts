/**
 * Press-to-preview for event choices (immersive Stage 5, S1 N5 target,
 * REFERENCES 11 "Reigns"). While the player presses in on a choice, the HUD
 * vitals rings that choice will touch light up (`glow.active`). Releasing
 * clears it.
 *
 * Producer: the event and life-moment sheets (`setRingPreview` on press in,
 * `setRingPreview(null)` on press out, unmount and choice). Consumer: the HUD
 * (`useRingPreview`). Presentation only; a module store because the two sit
 * under different providers.
 */
import { useEffect, useState } from 'react';

export type PreviewVital = 'health' | 'happiness' | 'energy';

type Listener = (vitals: readonly PreviewVital[]) => void;

const EMPTY: readonly PreviewVital[] = Object.freeze([]);
let current: readonly PreviewVital[] = EMPTY;
const listeners = new Set<Listener>();

/** Light these rings, or clear with null / []. Duplicates are dropped. */
export function setRingPreview(vitals: readonly PreviewVital[] | null): void {
  const next = vitals && vitals.length > 0 ? Object.freeze(Array.from(new Set(vitals))) : EMPTY;
  if (next.length === current.length && next.every((v, i) => v === current[i])) return;
  current = next;
  for (const listener of Array.from(listeners)) {
    try {
      listener(current);
    } catch {
      // Decoration: never let a listener break a choice.
    }
  }
}

export function getRingPreview(): readonly PreviewVital[] {
  return current;
}

export function useRingPreview(): readonly PreviewVital[] {
  const [vitals, setVitals] = useState<readonly PreviewVital[]>(current);
  useEffect(() => {
    setVitals(current);
    listeners.add(setVitals);
    return () => {
      listeners.delete(setVitals);
    };
  }, []);
  return vitals;
}

// ---------------------------------------------------------------------------
// The one-shot flash (Immersive 2, IM1-02)
// ---------------------------------------------------------------------------
//
// The same channel's second voice: when a gate refuses for want of a vital
// (`refuse`), or a week lands with a vital newly in the critical band
// (`warning`), that ring flashes ONCE on a `glow.critical` halo, then goes
// dark. A flash is not a hold: it clears itself after `RING_FLASH_MS`, so it
// can never become a loop or outlive the moment it marks.

/** How long a flashed ring stays lit. `duration.reveal`, kept literal so this module imports nothing. */
export const RING_FLASH_MS = 400;

export interface RingFlash {
  vital: PreviewVital;
  tone: 'critical';
  /** Increments per flash, so the same ring flashed twice re-renders. */
  seq: number;
}

type FlashListener = (flash: RingFlash | null) => void;

let flash: RingFlash | null = null;
let flashSeq = 0;
let flashTimer: ReturnType<typeof setTimeout> | null = null;
const flashListeners = new Set<FlashListener>();

function emitFlash(): void {
  for (const listener of Array.from(flashListeners)) {
    try {
      listener(flash);
    } catch {
      // Decoration: never let a listener break the action that flashed.
    }
  }
}

/** Flash one ring once. A second flash replaces the first and restarts the clock. */
export function flashRing(vital: PreviewVital): void {
  if (flashTimer !== null) clearTimeout(flashTimer);
  flashSeq += 1;
  flash = { vital, tone: 'critical', seq: flashSeq };
  emitFlash();
  flashTimer = setTimeout(() => {
    flashTimer = null;
    flash = null;
    emitFlash();
  }, RING_FLASH_MS);
}

export function getRingFlash(): RingFlash | null {
  return flash;
}

export function useRingFlash(): RingFlash | null {
  const [value, setValue] = useState<RingFlash | null>(flash);
  useEffect(() => {
    setValue(flash);
    flashListeners.add(setValue);
    return () => {
      flashListeners.delete(setValue);
    };
  }, []);
  return value;
}

/** Test seam. */
export function __resetRingPreviewForTests(): void {
  current = EMPTY;
  listeners.clear();
  if (flashTimer !== null) clearTimeout(flashTimer);
  flashTimer = null;
  flash = null;
  flashListeners.clear();
}
