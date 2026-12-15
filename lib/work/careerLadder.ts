/**
 * The Work tab's ladder strip and career ribbon (Immersive 2 IM4-06).
 *
 * Read-only views over data the save already holds: the held career's
 * `levels` (pay through `paidWeeklySalaryForLevel`, the function payroll and
 * the stage's headline already use), the gates `getPromotionEligibility`
 * checks, and `lifetimeStatistics.careerHistory` (with the v42 `title`).
 * Nothing here is stored and nothing is invented: a history entry with no
 * title falls back to the career's name, as the obituary and the timeline do.
 */
import type { Career, CareerHistoryEntry, GameState } from '@/contexts/game/types';
import { paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { formatMoney } from '@/utils/moneyFormatting';

export interface LadderRung {
  index: number;
  name: string;
  /** Weekly pay at this rung, as payroll would pay it. */
  weeklyPay: number;
  held: boolean;
  /** At or below the held rung. */
  reached: boolean;
}

export interface CareerLadderView {
  rungs: LadderRung[];
  heldIndex: number;
  atTop: boolean;
  /** The one muted line under the strip. */
  nextLine: string;
}

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * The held career's ladder. Null without a ladder (no job, or a career with
 * no levels).
 */
export function careerLadder(state: GameState, career: Career | null | undefined): CareerLadderView | null {
  const levels = career?.levels;
  if (!career || !Array.isArray(levels) || levels.length === 0) return null;
  const heldIndex = Math.max(0, Math.min(Math.round(finite(career.level)), levels.length - 1));
  const rungs: LadderRung[] = levels.map((lvl, i) => ({
    index: i,
    name: lvl?.name || `Level ${i + 1}`,
    weeklyPay: paidWeeklySalaryForLevel(state, career, i),
    held: i === heldIndex,
    reached: i <= heldIndex,
  }));
  const atTop = heldIndex >= levels.length - 1;
  const held = rungs[heldIndex];
  let nextLine: string;
  if (atTop) {
    nextLine = `Top of the ladder · ${formatMoney(held.weeklyPay)}/wk`;
  } else {
    const next = rungs[heldIndex + 1];
    const weeks = finite(levels[heldIndex + 1]?.experienceRequired);
    const tenure = weeks > 0 ? ` and ${Math.round(weeks)} weeks in this career` : '';
    nextLine = `Next: ${next.name}, ${formatMoney(next.weeklyPay)}/wk. Needs full promotion progress${tenure}.`;
  }
  return { rungs, heldIndex, atTop, nextLine };
}

export interface CareerRibbonSegment {
  key: string;
  title: string;
  weeks: number;
  earnings: number;
  /** Share of all listed weeks, 0-1, for the segment's width. */
  share: number;
  /** The job still open (no end week). */
  current: boolean;
}

/**
 * One segment per `careerHistory` entry, oldest first. Entries with no
 * weeks worked are left out (a hire that never drew a paycheck is not a
 * stretch of a career). The title is the v42 stamp when present, else the
 * career's name for that id, else the id.
 */
export function careerRibbon(
  history: readonly CareerHistoryEntry[] | null | undefined,
  careers: readonly Career[] | null | undefined,
): CareerRibbonSegment[] {
  if (!Array.isArray(history)) return [];
  const nameFor = (id: string): string => {
    const c = (careers ?? []).find((x) => x?.id === id);
    const lvl = c?.levels?.[Math.max(0, Math.min(finite(c.level), (c.levels?.length ?? 1) - 1))];
    return lvl?.name || id;
  };
  const rows = history
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => !!e && typeof e.job === 'string' && e.job.length > 0 && finite(e.weeks) > 0)
    .sort((a, b) => finite(a.e.startWeek) - finite(b.e.startWeek) || a.i - b.i);
  const total = rows.reduce((acc, { e }) => acc + finite(e.weeks), 0);
  return rows.map(({ e, i }) => ({
    key: `${e.job}:${finite(e.startWeek)}:${i}`,
    title: e.title || nameFor(e.job),
    weeks: Math.round(finite(e.weeks)),
    earnings: Math.round(finite(e.earnings)),
    share: total > 0 ? finite(e.weeks) / total : 0,
    current: e.endWeek == null,
  }));
}
