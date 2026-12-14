/**
 * Which ONE thing the world reacts to when a week lands (immersive Stage 5,
 * SYSTEM §3.8, S1 §4 "Next Week target"; Immersive 2 IM3-02 "light what
 * changed, not what repeats").
 *
 * The HUD calls this with the committed state from before and after a real
 * tick and emits the answer as a week pulse (`utils/weekPulse.ts`); the Home
 * stage lights (or, for a crisis, dims) the one glow region it names.
 *
 * Light means state, so the light marks a CHANGE. A routine week, the same pay
 * as last week and the same rent paid again, is quiet. Several changes can
 * land in one week, so the most consequential wins, in this order:
 *
 *   1. a crisis
 *      arrears opened     `overdueBalance` went from <= 0 to > 0   -> window, cold
 *      rent fell behind   `rental.missedWeeks` went from 0 to > 0   -> window, cold
 *      job lost           a held job before, none now               -> screen, cold
 *   2. pay changed        paid work landed AND it is a first payday,
 *                         a new job, or a higher rung pay (a raise
 *                         or a promotion)                           -> screen, warm
 *   3. a new home         the first rent of a new tenancy, or moving
 *                         into a home you bought                    -> window, warm
 *   4. a bond             a new partner, spouse or child, or
 *                         somebody moving up into close or above     -> lamp, warm
 *   otherwise             a quiet week                              -> null
 *
 * `since` is the committed state when the PREVIOUS week landed (the HUD keeps
 * it). Promotions, raises, moving house and a wedding happen between weeks, by
 * the player's hand, so they are already in `prev`; comparing pay and housing
 * against `since` is what lets the week that follows show them. Without it,
 * `prev` stands in, which still catches everything the tick itself changes.
 *
 * Pure and presentation only: reads committed state, never writes it, never
 * rolls anything. Payday is read from `lifetimeStatistics.careerHistory`,
 * which the tick (`applyLifetimeStatistics`) credits with the week's career
 * or political pay and nothing else, so a lucky bonus or a dividend does not
 * read as a payslip.
 */
import type { CareerHistoryEntry, GameState, Relationship } from '@/contexts/game/types';
import { BOND, bondTier, type BondTier } from '@/lib/social/closeness';
import { currentCareerOf } from '@/lib/careers/promotionState';
import type { WeekReaction } from '@/utils/weekPulse';

export type { WeekReaction } from '@/utils/weekPulse';

export type ReactionState = Pick<
  GameState,
  | 'overdueBalance'
  | 'lifetimeStatistics'
  | 'rental'
  | 'relationships'
  | 'careers'
  | 'currentJob'
  | 'realEstate'
  | 'family'
>;

const QUIET: WeekReaction = { region: null, tone: 'warm' };

function finite(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

function history(state: ReactionState): CareerHistoryEntry[] {
  const list = state.lifetimeStatistics?.careerHistory;
  return Array.isArray(list) ? list.filter((e): e is CareerHistoryEntry => !!e && typeof e === 'object') : [];
}

function entryKey(entry: CareerHistoryEntry): string {
  return `${entry.job}@${finite(entry.startWeek)}`;
}

function careerEarnings(state: ReactionState): number {
  return history(state).reduce((sum, entry) => sum + Math.max(0, finite(entry.earnings)), 0);
}

// ---------------------------------------------------------------- crises

/** Arrears opened THIS week: none before, some now. */
export function arrearsOpened(prev: ReactionState, next: ReactionState): boolean {
  return finite(prev.overdueBalance) <= 0 && finite(next.overdueBalance) > 0;
}

/** The tenancy fell behind THIS week: no missed weeks before, some now. */
export function rentFellBehind(prev: ReactionState, next: ReactionState): boolean {
  if (!next.rental) return false;
  return finite(prev.rental?.missedWeeks) <= 0 && finite(next.rental.missedWeeks) > 0;
}

/** A job was held before the week and is gone after it (fired, laid off, quit by the tick). */
export function jobLost(prev: ReactionState, next: ReactionState): boolean {
  return !!currentCareerOf(prev) && !currentCareerOf(next);
}

// ---------------------------------------------------------------- pay

/** Paid work landed this week (career or political pay). */
export function paydayLanded(prev: ReactionState, next: ReactionState): boolean {
  return careerEarnings(next) > careerEarnings(prev);
}

/** The held job and what its rung pays a week (salary x negotiated raise), or null. */
function rungPay(state: ReactionState): { id: string; pay: number } | null {
  const career = currentCareerOf(state);
  if (!career) return null;
  const rung = Array.isArray(career.levels) ? career.levels[career.level] : undefined;
  const multiplier = finite(career.raiseMultiplier) > 0 ? finite(career.raiseMultiplier) : 1;
  return { id: career.id, pay: finite(rung?.salary) * multiplier };
}

/**
 * This week's pay is news, not routine: the first pay of the life, the first
 * pay from a job (a history entry that was not paid before), or a job whose
 * rung pays more than it did when the last week landed (a raise or a
 * promotion). A pay CUT is not lit: the light is warm, and a cut is not warm.
 */
export function payChanged(prev: ReactionState, next: ReactionState, since: ReactionState = prev): boolean {
  if (!paydayLanded(prev, next)) return false;
  if (careerEarnings(prev) <= 0) return true;
  const paidBefore = new Map<string, number>();
  for (const entry of history(prev)) paidBefore.set(entryKey(entry), Math.max(0, finite(entry.earnings)));
  const newlyPaid = history(next).some(
    (entry) => finite(entry.earnings) > 0 && (paidBefore.get(entryKey(entry)) ?? 0) <= 0,
  );
  if (newlyPaid) return true;
  const before = rungPay(since);
  const after = rungPay(next);
  if (!after) return false;
  if (!before || before.id !== after.id) return true;
  return after.pay > before.pay;
}

// ---------------------------------------------------------------- home

/** The residence the life lives in, by id, or null. */
function residenceId(state: ReactionState): string | null {
  const home = (state.realEstate ?? []).find((p) => p?.owned && p.currentResidence === true);
  return home ? home.id : null;
}

/**
 * A new home this week: the first rent of a tenancy that was not there when
 * the last week landed (a new tier or a new start week), paid with nothing
 * owed, or living in a bought home that was not home last week. A renter's
 * ordinary rent week is routine and stays quiet.
 */
export function newHome(prev: ReactionState, next: ReactionState, since: ReactionState = prev): boolean {
  if (finite(next.overdueBalance) > 0) return false;
  const owned = residenceId(next);
  if (owned) return owned !== residenceId(since);
  const rental = next.rental;
  if (!rental) return false;
  if (finite(rental.missedWeeks) > 0) return false;
  const old = since.rental;
  return !old || old.tierId !== rental.tierId || finite(old.startedWeek) !== finite(rental.startedWeek);
}

// ---------------------------------------------------------------- bonds

const TIER_RANK: Record<BondTier, number> = {
  estranged: 0,
  known: 1,
  close: 2,
  trusted: 3,
  confidant: 4,
};

/**
 * Somebody already in the life moved UP a band, landing at close or above.
 * Children are left out for the reason `closeCircle` gives (they start high by
 * construction), and so is anybody new this week: meeting someone is not a
 * bond rising.
 */
export function bondRose(prev: ReactionState, next: ReactionState): boolean {
  const before = new Map<string, Relationship>();
  for (const rel of prev.relationships ?? []) {
    if (rel && typeof rel.id === 'string') before.set(rel.id, rel);
  }
  return (next.relationships ?? []).some((rel) => {
    if (!rel || rel.type === 'child') return false;
    const old = before.get(rel.id);
    if (!old) return false;
    const now = finite(rel.relationshipScore);
    if (now < BOND.close) return false;
    return TIER_RANK[bondTier(now)] > TIER_RANK[bondTier(old.relationshipScore)];
  });
}

/** The household's members as `role:id` (partner, spouse, child), for the new-bond diff. */
function household(state: ReactionState): Set<string> {
  const out = new Set<string>();
  for (const rel of state.relationships ?? []) {
    if (!rel || typeof rel.id !== 'string') continue;
    if (rel.type === 'partner' || rel.type === 'spouse' || rel.type === 'child') out.add(`${rel.type}:${rel.id}`);
  }
  for (const child of state.family?.children ?? []) {
    if (child && typeof child.id === 'string') out.add(`child:${child.id}`);
  }
  return out;
}

/**
 * A new bond this week: somebody became a partner, a spouse (the same person
 * marrying counts: `partner:x` -> `spouse:x`) or a child of the life since the
 * last week landed. Meeting an acquaintance is not one.
 */
export function newBond(prev: ReactionState, next: ReactionState, since: ReactionState = prev): boolean {
  const before = household(since);
  for (const member of household(prev)) before.add(member);
  for (const member of household(next)) {
    if (!before.has(member)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- the one

/** The one reaction for the week from `prev` to `next` (`since`: the state at the last land). */
export function weekReaction(prev: ReactionState, next: ReactionState, since?: ReactionState | null): WeekReaction {
  const base = since ?? prev;
  if (arrearsOpened(prev, next) || rentFellBehind(prev, next)) return { region: 'window', tone: 'cold' };
  if (jobLost(prev, next)) return { region: 'screen', tone: 'cold' };
  if (payChanged(prev, next, base)) return { region: 'screen', tone: 'warm' };
  if (newHome(prev, next, base)) return { region: 'window', tone: 'warm' };
  if (newBond(prev, next, base) || bondRose(prev, next)) return { region: 'lamp', tone: 'warm' };
  return { ...QUIET };
}
