/**
 * The tick's life milestones as moments (Immersive 2 Stage C, IM3-01).
 *
 * Presentation only. Nothing here reads or writes the save beyond the state it
 * is handed, and the record lives in module memory, like the birth and
 * handover records in `./sessionMoments.ts`: it resets with the JS runtime, so
 * a relaunch or a load never replays a milestone the save already holds.
 *
 * How it works. The UI (never the tick, never an updater) hands every
 * committed state to `observeLifeMilestones` as a small snapshot. Per life
 * (`lifeKeyOf`: `lineageId:generationNumber`) the first snapshot is the
 * baseline and never fires. After that, only a step of EXACTLY one week
 * (`weeksLived` + 1, a week that landed) is diffed against the snapshot taken
 * just before it. Anything else re-baselines without firing:
 *   - a step back (Time Machine rewind, an older backup of the same life);
 *   - a jump of more than one week (a later save of the same life loaded);
 *   - a new life key (a load from another slot, a new life, an heir, a
 *     prestige: each mints a new key and so starts from a fresh baseline).
 * A milestone id is shown at most once per life per session, so replaying a
 * week after a rewind cannot show the same moment again.
 *
 * Owner decision (IM3 §6.1): at most ONE tick moment per game week. When a
 * week produces several, the highest by `LIFE_MILESTONE_RANK` becomes the
 * sheet and the others stay what they are today, the tick's banners:
 *
 *   1. first-million  once a life, the rarest of the five
 *   2. graduation     a degree is years of play ending
 *   3. hired          a first job, or a move to a better-paid job
 *   4. ambition       the life ambition's payout
 *   5. chapter        a chapter of the life story complete
 *
 * This is IM3's recommended order (first-ever > degree > job > ambition >
 * chapter). A moment deferred by the interruption budget stays pending (one at
 * a time) and holds that week's place; a later week's milestones keep their
 * banners while it waits.
 *
 * Pure apart from that module memory: no React, no clock, no randomness.
 */
import type { GameState } from '@/contexts/game/types';
import { buildMilestones } from '@/lib/statistics/milestones';
import { paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { lifeKeyOf } from './sessionMoments';

export type LifeMilestoneKind = 'first-million' | 'graduation' | 'hired' | 'ambition' | 'chapter';

/** Highest first. See the file header for why. */
export const LIFE_MILESTONE_RANK: readonly LifeMilestoneKind[] = [
  'first-million',
  'graduation',
  'hired',
  'ambition',
  'chapter',
];

/** Everything the diff reads from one committed state. */
export interface LifeMilestoneSnapshot {
  lifeKey: string;
  weeksLived: number;
  /** Ids of programmes graduated in this life, sorted. */
  degrees: readonly string[];
  jobId: string | null;
  /** Weekly pay of `jobId` as payroll pays it (0 without a job). */
  jobPay: number;
  /** `buildMilestones` lists `first-million`. */
  millionaire: boolean;
  ambitionId: string | null;
  /** The ambition's one-time payoff has been granted. */
  ambitionDone: boolean;
  /** `completedChapters`, sorted. */
  chapters: readonly string[];
}

/** One milestone a landed week produced. */
export interface LifeMilestoneCandidate {
  kind: LifeMilestoneKind;
  /** Unique per life: what the session record keys "already shown" on. */
  id: string;
  /** The education, career, ambition or chapter id, when there is one. */
  refId: string | null;
  /** `weeksLived` of the week that produced it. */
  week: number;
}

function finite(n: unknown, fallback = 0): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function sortedStrings(list: readonly unknown[] | undefined | null): string[] {
  return (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === 'string' && x.length > 0).sort();
}

/** The snapshot of one state. Cheap: safe to run as a store selector. */
export function lifeMilestoneSnapshot(state: GameState): LifeMilestoneSnapshot {
  const educations = Array.isArray(state?.educations) ? state.educations : [];
  // Graduated in THIS life: the `earnedEducationCount` rule
  // (`lib/progress/lifeChapters.ts`), so a scenario's starting degree is not a
  // graduation.
  const degrees = educations
    .filter((e) => !!e && typeof e.id === 'string' && e.completed === true && e.weeksRemaining === 0)
    .map((e) => e.id)
    .sort();
  const jobId = typeof state?.currentJob === 'string' && state.currentJob ? state.currentJob : null;
  const career = jobId ? (state.careers ?? []).find((c) => !!c && c.id === jobId) : undefined;
  let jobPay = 0;
  if (career) {
    try {
      jobPay = finite(paidWeeklySalaryForLevel(state, career, career.level));
    } catch {
      jobPay = 0;
    }
  }
  let millionaire = false;
  try {
    millionaire = buildMilestones(state).some((m) => m.id === 'first-million');
  } catch {
    millionaire = false;
  }
  return {
    lifeKey: lifeKeyOf(state),
    weeksLived: finite(state?.weeksLived),
    degrees,
    jobId,
    jobPay,
    millionaire,
    ambitionId: typeof state?.ambitionId === 'string' && state.ambitionId ? state.ambitionId : null,
    ambitionDone: state?.ambitionRewardClaimed === true,
    chapters: sortedStrings(state?.completedChapters),
  };
}

/** Selector equality for snapshots. */
export function sameLifeMilestoneSnapshot(a: LifeMilestoneSnapshot, b: LifeMilestoneSnapshot): boolean {
  return (
    a.lifeKey === b.lifeKey &&
    a.weeksLived === b.weeksLived &&
    a.jobId === b.jobId &&
    a.jobPay === b.jobPay &&
    a.millionaire === b.millionaire &&
    a.ambitionId === b.ambitionId &&
    a.ambitionDone === b.ambitionDone &&
    a.degrees.join('|') === b.degrees.join('|') &&
    a.chapters.join('|') === b.chapters.join('|')
  );
}

/**
 * The milestones between two snapshots of the same life one week apart.
 * Empty for any other pair (a different life, a rewind, a jump).
 */
export function diffLifeMilestones(prev: LifeMilestoneSnapshot, next: LifeMilestoneSnapshot): LifeMilestoneCandidate[] {
  if (prev.lifeKey !== next.lifeKey) return [];
  if (next.weeksLived !== prev.weeksLived + 1) return [];
  const week = next.weeksLived;
  const out: LifeMilestoneCandidate[] = [];

  if (!prev.millionaire && next.millionaire) {
    out.push({ kind: 'first-million', id: 'first-million', refId: null, week });
  }
  for (const id of next.degrees) {
    if (!prev.degrees.includes(id)) out.push({ kind: 'graduation', id: `graduation:${id}`, refId: id, week });
  }
  if (next.jobId && next.jobId !== prev.jobId && (prev.jobId === null || next.jobPay > prev.jobPay)) {
    // Keyed on the week too: leaving a job and being hired back later is a
    // second hire, while a replay of the same week after a rewind is not.
    out.push({ kind: 'hired', id: `hired:${next.jobId}:${week}`, refId: next.jobId, week });
  }
  if (!prev.ambitionDone && next.ambitionDone && next.ambitionId) {
    out.push({ kind: 'ambition', id: `ambition:${next.ambitionId}`, refId: next.ambitionId, week });
  }
  for (const id of next.chapters) {
    if (!prev.chapters.includes(id)) out.push({ kind: 'chapter', id: `chapter:${id}`, refId: id, week });
  }
  return out;
}

function rankOf(kind: LifeMilestoneKind): number {
  const i = LIFE_MILESTONE_RANK.indexOf(kind);
  return i < 0 ? LIFE_MILESTONE_RANK.length : i;
}

/** The one moment a week gets: highest rank, then the smallest id. Null when empty. */
export function pickWeeklyLifeMilestone(candidates: readonly LifeMilestoneCandidate[]): LifeMilestoneCandidate | null {
  let best: LifeMilestoneCandidate | null = null;
  for (const c of candidates) {
    if (!c) continue;
    if (
      best === null ||
      rankOf(c.kind) < rankOf(best.kind) ||
      (rankOf(c.kind) === rankOf(best.kind) && c.id < best.id)
    ) {
      best = c;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Session record
// ---------------------------------------------------------------------------

interface LifeRecord {
  last: LifeMilestoneSnapshot;
  /** Milestone ids shown (or dropped) this session. */
  seen: Set<string>;
  /** Weeks that already produced their one moment. */
  weeksWithMoment: Set<number>;
  pending: LifeMilestoneCandidate | null;
  /** The week `pending` landed in (the week its banners belong to). */
  pendingWeek: number;
  /**
   * Week -> the banner ids its sheet stands in for. Written only once the
   * sheet actually holds the interruption slot (`recordLifeMilestonePresented`),
   * never when the moment merely becomes pending: a sheet deferred by the
   * budget, or dropped before it ever showed (a rewind, a death, a new life),
   * must leave its banner in place, or the player never hears about the
   * milestone at all. Kept past the dismissal, because the banners flush after
   * the week lands (the tick's 100 ms flush, the smart ticker's 1.6 s) and may
   * read it after the sheet has closed.
   */
  folded: Map<number, Set<string>>;
}

const records = new Map<string, LifeRecord>();

/**
 * Record one committed state (idempotent for the same snapshot: call it every
 * render). The first sighting of a life is its baseline.
 */
export function observeLifeMilestones(snap: LifeMilestoneSnapshot): void {
  const record = records.get(snap.lifeKey);
  if (!record) {
    records.set(snap.lifeKey, { last: snap, seen: new Set(), weeksWithMoment: new Set(), pending: null, pendingWeek: -1, folded: new Map() });
    return;
  }
  const prev = record.last;
  record.last = snap;
  const step = snap.weeksLived - prev.weeksLived;
  if (step === 0) return;
  if (step !== 1) {
    // Rewind or jump: the life is not where the pending moment happened.
    // Drop it for good, so replaying that week cannot show it again.
    if (record.pending) record.seen.add(record.pending.id);
    record.pending = null;
    return;
  }
  if (record.pending) return;
  if (record.weeksWithMoment.has(snap.weeksLived)) return;
  const top = pickWeeklyLifeMilestone(diffLifeMilestones(prev, snap).filter((c) => !record.seen.has(c.id)));
  if (!top) return;
  record.pending = top;
  record.pendingWeek = snap.weeksLived;
  record.weeksWithMoment.add(snap.weeksLived);
}

/**
 * The UI side: the sheet for `id` now holds the interruption slot and is on
 * screen. From here it stands in for its banners, so they fold. Only for the
 * moment still pending in this life, and only for the week it landed in: a
 * sheet granted on a later week (it waited out the budget) folds the old
 * week's ids, which have long since flushed, so the banners it waited behind
 * were shown. Idempotent: call it every render while granted.
 */
export function recordLifeMilestonePresented(lifeKey: string, id: string): void {
  const record = records.get(lifeKey);
  if (!record || !record.pending || record.pending.id !== id) return;
  if (record.folded.has(record.pendingWeek)) return;
  record.folded.set(record.pendingWeek, new Set(milestoneBannerIds(record.pending)));
}

/**
 * The banner ids that announce the same milestone as `c`: the tick's
 * notification ids (`education-complete-`, `hired-`, `ambition-fulfilled-`,
 * `chapter-complete-`) and the smart ticker's `first_million`. The sheet
 * stands in for them, so the week shows one announcement, not two.
 */
export function milestoneBannerIds(c: LifeMilestoneCandidate): string[] {
  switch (c.kind) {
    case 'first-million':
      return ['first_million'];
    case 'graduation':
      return c.refId ? [`education-complete-${c.refId}`] : [];
    case 'hired':
      return c.refId ? [`hired-${c.refId}`] : [];
    case 'ambition':
      return c.refId ? [`ambition-fulfilled-${c.refId}`] : [];
    case 'chapter':
      return c.refId ? [`chapter-complete-${c.refId}`] : [];
    default:
      return [];
  }
}

/**
 * True when the milestone sheet for `week` in this life stands in for the
 * banner `bannerId`, so the banner is dropped. Read-only: a life the watcher
 * has never observed (the host not mounted), or a sheet that has not been
 * granted the slot (deferred, held, dropped), folds nothing, so no
 * announcement is ever lost, at worst duplicated.
 */
export function lifeMilestoneFoldsBanner(lifeKey: string, week: number, bannerId: string): boolean {
  return records.get(lifeKey)?.folded.get(week)?.has(bannerId) ?? false;
}

/** The moment waiting to be shown in this life, or null. */
export function pendingLifeMilestone(lifeKey: string): LifeMilestoneCandidate | null {
  return records.get(lifeKey)?.pending ?? null;
}

/** The player closed this moment: never show it again this session. */
export function markLifeMilestoneSeen(lifeKey: string, id: string): void {
  const record = records.get(lifeKey);
  if (!record) return;
  record.seen.add(id);
  if (record.pending?.id === id) record.pending = null;
}

/** Tests only: forget the session. */
export function resetLifeMilestones(): void {
  records.clear();
}
