/**
 * Is the prestige sheet up? A presentation flag only (immersive Stage 8).
 *
 * `executePrestige` commits the new life BEFORE it awaits the save, and
 * `PrestigeModal` closes only once the save lands (it stays open on a failed
 * save with "Retry save"). So the new life is visible to the generation
 * handover while the sheet is still on screen, and iOS strands a Modal
 * presented during another's exit. `PrestigeModal` raises this flag while it
 * is visible; `GenerationHandover` holds while it is up, plus
 * `MODAL_HANDOFF_MS` after it drops.
 *
 * Module memory, never the save: nothing here can change a prestige, an
 * inheritance or a purchase.
 */
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export function setPrestigeSheetOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

export function isPrestigeSheetOpen(): boolean {
  return open;
}

export function subscribePrestigeSheet(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-renders when the prestige sheet opens or closes. */
export function usePrestigeSheetOpen(): boolean {
  return useSyncExternalStore(subscribePrestigeSheet, isPrestigeSheetOpen, isPrestigeSheetOpen);
}
