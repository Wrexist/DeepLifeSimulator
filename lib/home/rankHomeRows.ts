/**
 * Home's zone 3, "Now" (tasks/immersive/audit/S1.md §2, Home target).
 *
 * One ordered list of the compact rows under the lead card, most urgent
 * first. A ranked list needs no section bands, which is why the "This week"
 * and "What you're working toward" labels are gone from Home.
 *
 *   1 arrears        money the week could not pay is standing (`overdueBalance`)
 *                    or the tenancy is behind (`rental.missedWeeks`)
 *   2 decisions      modal events waiting - the SAME count the inbox pill
 *                    shows (`modalEventCount`), so the two never disagree
 *   3 recap          last week's result, when there is one and the Settings
 *                    "Week Summary" switch is on (LastWeekRecap's own gates)
 *   4 nextGoal       the top goal row, only when the goals are NOT the lead
 *                    (otherwise the lead card already is that goal)
 *   5 ambition       the ambition picker, while none is chosen and the picker
 *                    is open (`ambitionPickerReady`, AmbitionPickerCard's gate)
 *   6 elder          retirement, only from the early-retirement age (45), when
 *                    standard retirement is within 52 weeks, or once retired.
 *                    ElderCard's own "opens at 65, in 45 years" line took a
 *                    full card in an age-20 life's first scroll (S1 H1).
 *
 * Presentation only: reads existing fields through the existing pure helpers
 * and decides nothing about the game. A row a component later renders as
 * nothing (a recap with nothing to say) costs nothing.
 */
import type { GameState } from '@/contexts/game/types';
import { modalEventCount } from '@/lib/events/routing';
import { ambitionPickerReady } from '@/lib/ambitions/pickerTiming';
import { getAge } from '@/lib/progress/lifeChapters';
import { EARLY_RETIRE_MIN_AGE, RETIREMENT_AGE } from '@/lib/retirement/constants';

export type HomeRowId = 'arrears' | 'decisions' | 'recap' | 'nextGoal' | 'ambition' | 'elder';

export type HomeLead = 'prestige' | 'tip' | 'goals';

/**
 * Home's lead slot, most consequential first: a vital at 0 is a countdown and
 * leads even over a prestige (PLAY-1); a prestige the game will accept
 * (`prestigeAvailable` MUST come from `isPrestigeAvailable`, the gate
 * `executePrestige` agrees with, LATE-1) beats an ordinary tip; otherwise the
 * goal ladder. Pure so the prestige-gate test can check the decision Home
 * actually makes, not just the card it would draw.
 */
export function pickHomeLead(input: { lethalTip: boolean; prestigeAvailable: boolean; hasTip: boolean }): HomeLead {
  if (input.lethalTip) return 'tip';
  if (input.prestigeAvailable) return 'prestige';
  if (input.hasTip) return 'tip';
  return 'goals';
}

export interface RankHomeRowsOptions {
  /** Which surface took the lead slot. Default `goals`. */
  lead?: HomeLead;
}

/** Weeks of warning before standard retirement opens. */
export const ELDER_LOOKAHEAD_WEEKS = 52;

const WEEKS_PER_YEAR = 52;

function finite(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/** Money the tick could not pay, or a tenancy behind on rent. */
export function hasArrears(state: GameState | null | undefined): boolean {
  if (!state) return false;
  return finite(state.overdueBalance) > 0 || finite(state.rental?.missedWeeks) > 0;
}

/** The recap row's gate: a week has been lived and the summary is switched on. */
export function hasRecap(state: GameState | null | undefined): boolean {
  if (!state) return false;
  if (state.settings?.weeklySummaryEnabled === false) return false;
  return !!state.weekResult && finite(state.weeksLived) >= 1;
}

/** The elder row's gate (see the file header, row 6). */
export function showsElderRow(state: GameState | null | undefined): boolean {
  if (!state) return false;
  if (state.isRetired === true) return true;
  const age = finite(getAge(state));
  if (age >= EARLY_RETIRE_MIN_AGE) return true;
  return (RETIREMENT_AGE - age) * WEEKS_PER_YEAR <= ELDER_LOOKAHEAD_WEEKS;
}

export function rankHomeRows(
  state: GameState | null | undefined,
  options: RankHomeRowsOptions = {},
): HomeRowId[] {
  if (!state) return [];
  const lead = options.lead ?? 'goals';
  const rows: HomeRowId[] = [];
  if (hasArrears(state)) rows.push('arrears');
  if (modalEventCount(state) > 0) rows.push('decisions');
  if (hasRecap(state)) rows.push('recap');
  if (lead !== 'goals') rows.push('nextGoal');
  if (!state.ambitionId && ambitionPickerReady(state)) rows.push('ambition');
  if (showsElderRow(state)) rows.push('elder');
  return rows;
}
