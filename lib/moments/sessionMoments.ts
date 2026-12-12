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
 *   Generation handover (S2 M2 "On commit" / M3 "Land"). The life key is
 *   watched as it changes. The first life seen is a baseline and never fires.
 *   A change fires ONLY when it is a generation step this session watched
 *   happen, proven three ways at once:
 *     - same save slot (a load or slot switch never fires);
 *     - the KIND of step: the heir path keeps `lineageId` and raises
 *       `generationNumber` by exactly one; a fresh prestige mints a new
 *       `lineageId` and raises `prestige.totalPrestiges` by exactly one
 *       (`executePrestige` is the only writer that increments it; the death
 *       -> heir path `continueAsChild` never does, which is how the two cues
 *       are told apart);
 *     - the new life's `previousLives` ends with the life we last saw: both
 *       prestige paths and the heir path append `buildLifeRecord(oldState)`,
 *       whose `generation`, `weeksLivedAtEnd` (weeks played) and `name` must
 *       match our last sighting of the old life. A save loaded from another
 *       slot cannot carry a record of a life this session was just watching.
 *   One handover pending at a time; a newer step replaces an unseen one.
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

// ---------------------------------------------------------------------------
// Generation handover
// ---------------------------------------------------------------------------

/** The last entry of a life's `previousLives`, as far as the proof needs it. */
export interface PreviousLifeSighting {
  name?: string;
  generation?: number;
  weeksLivedAtEnd?: number;
}

/** One sighting of a life: everything the handover proof reads. */
export interface GenerationSighting {
  lineageId: string;
  generationNumber: number;
  /** `prestige.totalPrestiges` (0 when absent). */
  totalPrestiges: number;
  /** The save slot (`getSlotSnapshot`), or null when unknown. */
  slot: number | null;
  /** The player's display name, when the save has one. */
  name?: string;
  /** Weeks played in this life (`weeksSinceLifeStart`). */
  weeksPlayed: number;
  /** The last `previousLives` entry, if any. */
  lastPreviousLife?: PreviousLifeSighting | null;
}

export type GenerationStepKind = 'heir' | 'prestige';

export interface GenerationHandover {
  /** The new life's key: the record's id. */
  id: string;
  /** `heir`: same lineage, the next generation. `prestige`: a fresh life. */
  kind: GenerationStepKind;
  /** The step went through `executePrestige` (its count rose). */
  viaPrestige: boolean;
  fromGeneration: number;
  toGeneration: number;
  /** The life we last saw, when its save named it. Never invented. */
  previousName?: string;
}

let lastSighting: GenerationSighting | null = null;
let pendingHandover: GenerationHandover | null = null;
const seenHandovers = new Set<string>();

function sightingKey(s: Pick<GenerationSighting, 'lineageId' | 'generationNumber'>): string {
  return lifeKeyOf(s);
}

/** The new life's record of the old one matches what we last saw of it. */
function recordsPreviousLife(prev: GenerationSighting, next: GenerationSighting): boolean {
  const rec = next.lastPreviousLife;
  if (!rec || typeof rec !== 'object') return false;
  if (rec.generation !== prev.generationNumber) return false;
  if (typeof rec.weeksLivedAtEnd === 'number' && rec.weeksLivedAtEnd !== prev.weeksPlayed) return false;
  if (typeof rec.name === 'string' && rec.name && prev.name && rec.name !== prev.name) return false;
  return true;
}

/** Which step `prev -> next` is, or null when it is not a handover this session watched. */
export function classifyGenerationStep(
  prev: GenerationSighting,
  next: GenerationSighting,
): GenerationStepKind | null {
  if (sightingKey(prev) === sightingKey(next)) return null;
  if (prev.slot !== null && next.slot !== null && prev.slot !== next.slot) return null;
  if (!recordsPreviousLife(prev, next)) return null;
  const sameLineage = prev.lineageId === next.lineageId;
  if (sameLineage && next.generationNumber === prev.generationNumber + 1) return 'heir';
  if (!sameLineage && next.totalPrestiges === prev.totalPrestiges + 1) return 'prestige';
  return null;
}

/**
 * Record a sighting of the current life (idempotent: call it every render).
 * When the life key changed since the last sighting and the change is a
 * proven generation step, that handover becomes pending. The first sighting
 * of the session is the baseline.
 */
export function observeGeneration(sighting: GenerationSighting): void {
  const prev = lastSighting;
  lastSighting = { ...sighting };
  if (!prev || sightingKey(prev) === sightingKey(sighting)) return;
  const kind = classifyGenerationStep(prev, sighting);
  if (!kind) return;
  const id = sightingKey(sighting);
  if (seenHandovers.has(id)) return;
  pendingHandover = {
    id,
    kind,
    viaPrestige: sighting.totalPrestiges === prev.totalPrestiges + 1,
    fromGeneration: prev.generationNumber,
    toGeneration: sighting.generationNumber,
    ...(prev.name ? { previousName: prev.name } : {}),
  };
}

/** The handover waiting to be shown, or null. */
export function pendingGenerationHandover(): GenerationHandover | null {
  return pendingHandover;
}

/** The player closed this handover: never show it again this session. */
export function markGenerationHandoverSeen(id: string): void {
  seenHandovers.add(id);
  if (pendingHandover?.id === id) pendingHandover = null;
}

/** Tests only: forget the session. */
export function resetSessionMoments(): void {
  births.clear();
  lastSighting = null;
  pendingHandover = null;
  seenHandovers.clear();
}
