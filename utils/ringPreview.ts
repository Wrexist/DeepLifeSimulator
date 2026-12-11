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

/** Test seam. */
export function __resetRingPreviewForTests(): void {
  current = EMPTY;
  listeners.clear();
}
