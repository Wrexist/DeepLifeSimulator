/**
 * Which big moments this app SESSION has already seen (immersive Stage 8,
 * audit/S2.md §6 M6 "Birth").
 *
 * Presentation only. Nothing here reads or writes the save: the record lives
 * in module memory and resets when the JS runtime does (the
 * `components/launcher/launcherSession.ts` idea). That is what makes a
 * relaunch safe: a moment only exists for something that HAPPENED while this
 * session was watching, so loading a save never replays its history (the v50
 * "pop ups of events that have already happened" bug class).
 *
 *   Birth (tick, queued). The first time a life is seen, its `weeksLived` is
 *   the baseline. A child born after it (`birthWeeksLived > baseline`) whose
 *   id has not been dismissed is pending. The record is kept PER LIFE, so a
 *   birth deferred by the weekly interruption budget is still pending on a
 *   later week, and a trip to another save and back does not lose it.
 *   Children born the same week (twins) are one group: one sheet names both.
 *
 *   (M10 "New home" is not here: the rent and buy flows already open their
 *   own `AcquireSheet` for a step up, so a second watcher would show the
 *   same moment twice.)
 *
 * Pure apart from that module memory: no React, no clock, no randomness.
 */
import type { GameState } from '@/contexts/game/types';

/** One life: `lineageId:generationNumber` (the `lifeSalt` spelling). */
export function lifeKeyOf(state: Pick<GameState, 'lineageId' | 'generationNumber'> | null | undefined): string {
  const lineage = typeof state?.lineageId === 'string' && state.lineageId ? state.lineageId : 'unknown-lineage';
  const generation =
    typeof state?.generationNumber === 'number' && Number.isFinite(state.generationNumber)
      ? state.generationNumber
      : 1;
  return `${lineage}:${generation}`;
}

// ---------------------------------------------------------------------------
// Birth
// ---------------------------------------------------------------------------

/** What the birth record needs from a child. */
export interface BornChild {
  id: string;
  birthWeeksLived?: number;
}

interface BirthRecord {
  baseline: number;
  seen: Set<string>;
}

const births = new Map<string, BirthRecord>();

function finiteOr(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

/**
 * The children waiting for their birth moment, in this life, right now: the
 * EARLIEST unseen birth week after the baseline, all of that week's children
 * (twins), ordered by id. Empty when nothing is pending. The first call for a
 * life records its baseline, so it returns nothing for births already in the
 * save.
 */
export function pendingBirths(lifeKey: string, weeksLived: number, children: readonly BornChild[]): string[] {
  let record = births.get(lifeKey);
  if (!record) {
    record = { baseline: finiteOr(weeksLived, 0), seen: new Set() };
    births.set(lifeKey, record);
  }
  const { baseline, seen } = record;
  let week: number | null = null;
  let ids: string[] = [];
  for (const child of children) {
    if (!child || typeof child.id !== 'string' || seen.has(child.id)) continue;
    const born = child.birthWeeksLived;
    if (typeof born !== 'number' || !Number.isFinite(born) || born <= baseline) continue;
    if (week === null || born < week) {
      week = born;
      ids = [child.id];
    } else if (born === week) {
      ids.push(child.id);
    }
  }
  return ids.sort();
}

/** The player dismissed these births' moment: never show them again this session. */
export function markBirthsSeen(lifeKey: string, ids: readonly string[]): void {
  const record = births.get(lifeKey);
  if (!record) return;
  for (const id of ids) record.seen.add(id);
}

/** Tests only: forget the session. */
export function resetSessionMoments(): void {
  births.clear();
}
