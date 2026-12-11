/**
 * nextStepCareers - the Work tab's career list, shrunk to what matters for
 * this life (immersive Stage 6, S2 §1 "Work target": "the list shrinks with
 * the life").
 *
 * A PRESENTATION filter over facts the game already computes. Every gate is
 * read from the helper the Apply button and `applyForJob` already use
 * (`checkCareerRequirements`, `evaluateHiring`, `isCareerUnlocked`,
 * `applicationBlockReason`); every number from the payroll helpers
 * (`paidWeeklyCareerSalary`, `paidWeeklySalaryForLevel`, `paidCareerCeiling`).
 * Nothing here decides whether a player MAY apply - the board still gates
 * each row exactly as before. It only decides which rows lead.
 *
 *   next  up to `NEXT_STEP_LIMIT` careers: an application already pending;
 *         then careers whose requirements are all met and that start above
 *         today's pay (best ceiling first); then careers held back by exactly
 *         ONE requirement whose ceiling beats today's pay (closest first), so
 *         a player at the top of a ladder sees the nearest higher rung and
 *         what it asks.
 *   rest  everything else, one "Switch careers (N)" disclosure, sorted by
 *         where each ladder tops out.
 *   blockNote  the state gate every row shares (employed / retired / an
 *         application pending), said ONCE instead of on every row.
 *
 * The visible set is the board's: the held job is the stage, not a row;
 * entry-tier careers show only while on the rotating board (or applied /
 * accepted); advanced careers always show, the player's own record when they
 * hold one.
 */
import type { Career, GameState } from '@/contexts/game/types';
import { checkCareerRequirements } from '@/lib/careers/careerRequirements';
import { applicationBlockReason } from '@/lib/careers/applicationOdds';
import { evaluateHiring, getEntryJobProfile, getJobBoard, isEntryTierCareer } from '@/lib/careers/jobMarket';
import {
  ADVANCED_CAREERS,
  isAdvancedCareer,
  isCareerUnlocked,
  type AdvancedCareer,
} from '@/lib/careers/advancedCareers';
import { paidCareerCeiling, paidWeeklyCareerSalary, paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { advancedRequirementLabels } from '@/src/features/work/requirementLabels';

/** Rows in "Your next step". */
export const NEXT_STEP_LIMIT = 3;

export interface CareerStep {
  id: string;
  /** `standard` renders the career record; `advanced` the catalogue stub. */
  kind: 'standard' | 'advanced';
  /** Unmet REQUIREMENTS (not state gates), in the board's lock-chain order. */
  gates: string[];
  /** Every requirement met (state gates aside) and not applied / accepted. */
  open: boolean;
  /** Applied, awaiting an answer. */
  pending: boolean;
  /** What payroll would pay on the rung the player would start (or holds). */
  startPay: number;
  /** Where the ladder tops out, in the same paid money. */
  ceiling: number;
}

export interface NextStepPlan {
  next: CareerStep[];
  rest: CareerStep[];
  /** Today's paid weekly career pay (0 without a job). */
  currentPay: number;
  /** The state gate shared by every row, or null. */
  blockNote: string | null;
}

function standardGates(career: Career, state: GameState): string[] {
  const check = checkCareerRequirements(career.requirements, state);
  const gates: string[] = [];
  // Same order as the board's lock chain: education, fitness, reputation,
  // items, then the entry-tier hiring bar.
  if (check.missingEducation.length > 0) gates.push('Complete the required education');
  if (check.fitnessShortfall) gates.push(`Fitness ${check.fitnessShortfall.required}+`);
  if (check.reputationShortfall) gates.push(`Reputation ${check.reputationShortfall.required}+`);
  if (check.missingItems.length > 0) {
    const names = check.missingItems.map((id) => (state.items || []).find((i) => i.id === id)?.name || id);
    gates.push(`Need ${names.join(', ')}`);
  }
  if (isEntryTierCareer(career.id)) gates.push(...evaluateHiring(getEntryJobProfile(career.id), state).missing);
  return gates;
}

type AdvancedGateInput = Parameters<typeof isCareerUnlocked>[1];

/** One gate per unmet requirement, each judged by `isCareerUnlocked` itself. */
function advancedGates(career: AdvancedCareer, input: AdvancedGateInput): string[] {
  const req = career.unlockRequirements ?? {};
  const gates: string[] = [];
  for (const key of Object.keys(req) as (keyof typeof req)[]) {
    if (req[key] === undefined) continue;
    const single = { [key]: req[key] } as typeof req;
    if (!isCareerUnlocked({ ...career, unlockRequirements: single }, input)) {
      gates.push(...advancedRequirementLabels(single));
    }
  }
  return gates;
}

export function nextStepCareers(state: GameState, precomputedNetWorth?: number): NextStepPlan {
  const careers = state.careers || [];
  const currentPay = paidWeeklyCareerSalary(state).total;
  const board = new Set(getJobBoard(state).map((o) => o.careerId));
  const steps: CareerStep[] = [];

  for (const career of careers) {
    if (career.id === state.currentJob || isAdvancedCareer(career.id)) continue;
    const listed = !isEntryTierCareer(career.id) || career.accepted || career.applied || board.has(career.id);
    if (!listed) continue;
    const gates = standardGates(career, state);
    steps.push({
      id: career.id,
      kind: 'standard',
      gates,
      open: gates.length === 0 && !career.applied && !career.accepted,
      pending: !!career.applied && !career.accepted,
      startPay: paidWeeklySalaryForLevel(state, career, career.level),
      ceiling: paidCareerCeiling(state, career),
    });
  }

  const advancedInput: AdvancedGateInput = {
    education: state.educations || [],
    claimedAchievements: state.claimedProgressAchievements || [],
    stats: state.stats,
    vehicles: state.vehicles,
    weeksLived: weeksSinceLifeStart(state.weeksLived, state.lifeStartWeek),
    // One net-worth pass per render (Stage 6 review S5): the Work screen
    // already holds it and passes it in.
    netWorth: precomputedNetWorth ?? calculateNetWorth(state),
  };
  for (const career of ADVANCED_CAREERS as AdvancedCareer[]) {
    if (career.id === state.currentJob) continue;
    const held = careers.find((c) => c.id === career.id);
    if (held) {
      // The player's own record (applied or accepted) is a standard row.
      steps.push({
        id: held.id,
        kind: 'standard',
        gates: [],
        open: false,
        pending: !!held.applied && !held.accepted,
        startPay: paidWeeklySalaryForLevel(state, held, held.level),
        ceiling: paidCareerCeiling(state, held),
      });
      continue;
    }
    const gates = advancedGates(career, advancedInput);
    steps.push({
      id: career.id,
      kind: 'advanced',
      gates,
      open: gates.length === 0,
      pending: false,
      startPay: paidWeeklySalaryForLevel(state, career, 0),
      ceiling: paidCareerCeiling(state, career),
    });
  }

  const pending = steps.filter((s) => s.pending);
  const openUp = steps
    .filter((s) => s.open && s.startPay > currentPay)
    .sort((a, b) => b.ceiling - a.ceiling);
  const oneGate = steps
    .filter((s) => !s.pending && s.gates.length === 1 && s.ceiling > currentPay)
    .sort((a, b) => a.ceiling - b.ceiling);

  const next: CareerStep[] = [];
  for (const s of [...pending, ...openUp, ...oneGate]) {
    if (next.length >= NEXT_STEP_LIMIT) break;
    if (!next.includes(s)) next.push(s);
  }
  const rest = steps
    .filter((s) => !next.includes(s))
    .sort((a, b) => b.ceiling - a.ceiling);

  return { next, rest, currentPay, blockNote: applicationBlockReason(state) };
}
