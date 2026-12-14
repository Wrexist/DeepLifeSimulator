/**
 * Arrest and release, watched from one place (Immersive 2 Stage C cleanup,
 * IM3-06). Presentation only: nothing here reads or writes the save beyond
 * the snapshot it is handed. The record is module memory, like
 * `./lifeMilestones.ts`, so it dies with the JS runtime and a relaunch never
 * replays an arrest the save already holds.
 *
 * The app-level host (`components/jail/JailWatcher.tsx`) hands every committed
 * state to `jailTransition` as a small snapshot. Only a step of 0 weeks (a
 * street job, a dark web buy, a bail tapped this week) or exactly +1 (a week
 * that landed: an event arrest, the last week served) in the SAME life is
 * diffed. A load, a rewind, a jump of weeks or a new life re-baselines
 * without showing anything.
 *
 * Callers that know more than the state does leave a note, keyed on the life
 * and the week, for the host to read when the transition lands:
 *   - the Work tab's street job names the job (its workplace is the art);
 *   - JailScreen names the bail it charged (the release says "Bail posted").
 */
import type { GameState } from '@/contexts/game/types';
import { lifeKeyOf } from './sessionMoments';

export interface JailSnapshot {
  /** `lineageId:generationNumber:lifeStartWeek`: a Restart or heir is a new life. */
  lifeKey: string;
  weeksLived: number;
  jailWeeks: number;
}

export type JailTransition = 'arrest' | 'release' | null;

function finite(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

export function jailLifeKey(state: Pick<GameState, 'lineageId' | 'generationNumber' | 'lifeStartWeek'> | null | undefined): string {
  return `${lifeKeyOf(state)}:${finite(state?.lifeStartWeek)}`;
}

export function jailSnapshot(state: GameState): JailSnapshot {
  return {
    lifeKey: jailLifeKey(state),
    weeksLived: finite(state?.weeksLived),
    jailWeeks: Math.max(0, finite(state?.jailWeeks)),
  };
}

export function sameJailSnapshot(a: JailSnapshot, b: JailSnapshot): boolean {
  return a.lifeKey === b.lifeKey && a.weeksLived === b.weeksLived && a.jailWeeks === b.jailWeeks;
}

/**
 * What happened between two committed snapshots: an arrest (0 -> >0), a
 * release (>0 -> 0), or nothing. Nothing for a different life, a rewind or a
 * jump of more than one week.
 */
export function jailTransition(prev: JailSnapshot, next: JailSnapshot): JailTransition {
  if (prev.lifeKey !== next.lifeKey) return null;
  const step = next.weeksLived - prev.weeksLived;
  if (step !== 0 && step !== 1) return null;
  if (prev.jailWeeks <= 0 && next.jailWeeks > 0) return 'arrest';
  if (prev.jailWeeks > 0 && next.jailWeeks <= 0) return 'release';
  return null;
}

// ---------------------------------------------------------------------------
// Notes from the call sites
// ---------------------------------------------------------------------------

export interface ArrestCause {
  jobId?: string;
  jobName?: string;
}

interface Note<T> {
  lifeKey: string;
  week: number;
  value: T;
}

let arrestNote: Note<ArrestCause> | null = null;
let bailNote: Note<number> | null = null;

/** The street job that ended in an arrest, for the arrest's art and title. */
export function noteArrestCause(lifeKey: string, week: number, cause: ArrestCause): void {
  arrestNote = { lifeKey, week, value: cause };
}

/** The bail JailScreen charged, so the release reads "Bail posted". */
export function noteBailPosted(lifeKey: string, week: number, cost: number): void {
  bailNote = { lifeKey, week, value: cost };
}

function take<T>(note: Note<T> | null, lifeKey: string, week: number): T | null {
  return note && note.lifeKey === lifeKey && note.week === week ? note.value : null;
}

/** Read and clear the arrest note, if it belongs to this life and week. */
export function takeArrestCause(lifeKey: string, week: number): ArrestCause | null {
  const v = take(arrestNote, lifeKey, week);
  arrestNote = null;
  return v;
}

/** Read and clear the bail note, if it belongs to this life and week. */
export function takeBailPosted(lifeKey: string, week: number): number | null {
  const v = take(bailNote, lifeKey, week);
  bailNote = null;
  return v;
}

// ---------------------------------------------------------------------------
// Is the arrest sheet up (the Work tab keeps the jail view behind it)
// ---------------------------------------------------------------------------

let arrestSheetOpen = false;
const listeners = new Set<() => void>();

export function setArrestSheetOpen(open: boolean): void {
  if (arrestSheetOpen === open) return;
  arrestSheetOpen = open;
  listeners.forEach((fn) => fn());
}

export function isArrestSheetOpen(): boolean {
  return arrestSheetOpen;
}

export function subscribeArrestSheet(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Tests only. */
export function resetJailMoments(): void {
  arrestNote = null;
  bailNote = null;
  setArrestSheetOpen(false);
}
