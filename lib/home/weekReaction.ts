/**
 * Which ONE thing the world reacts to when a week lands (immersive Stage 5,
 * SYSTEM §3.8, S1 §4 "Next Week target").
 *
 * The HUD calls this with the committed state from before and after a real
 * tick and emits the answer as a week pulse (`utils/weekPulse.ts`); the Home
 * stage lights the one glow region it names. Several things can happen in a
 * week, so the most consequential wins, in this order:
 *
 *   1. arrears opened   `overdueBalance` went from <= 0 to > 0  -> window, cold
 *   2. payday           paid work landed (careerHistory earnings grew) -> screen
 *   3. rent cleared     a tenancy and no arrears                -> window, warm
 *   4. a bond rose      somebody moved up into close or above   -> lamp
 *   otherwise           a quiet week                            -> null
 *
 * Pure and presentation only: reads committed state, never writes it, never
 * rolls anything. Payday is read from `lifetimeStatistics.careerHistory`,
 * which the tick (`applyLifetimeStatistics`) credits with the week's career
 * or political pay and nothing else, so a lucky bonus or a dividend does not
 * read as a payslip.
 */
import type { GameState, Relationship } from '@/contexts/game/types';
import { BOND, bondTier, type BondTier } from '@/lib/social/closeness';
import type { WeekReaction } from '@/utils/weekPulse';

export type { WeekReaction } from '@/utils/weekPulse';

type ReactionState = Pick<GameState, 'overdueBalance' | 'lifetimeStatistics' | 'rental' | 'relationships'>;

const QUIET: WeekReaction = { region: null, tone: 'warm' };

function finite(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/** Arrears opened THIS week: none before, some now. */
export function arrearsOpened(prev: ReactionState, next: ReactionState): boolean {
  return finite(prev.overdueBalance) <= 0 && finite(next.overdueBalance) > 0;
}

function careerEarnings(state: ReactionState): number {
  const history = state.lifetimeStatistics?.careerHistory;
  if (!Array.isArray(history)) return 0;
  return history.reduce((sum, entry) => sum + Math.max(0, finite(entry?.earnings)), 0);
}

/** Paid work landed this week (career or political pay). */
export function paydayLanded(prev: ReactionState, next: ReactionState): boolean {
  return careerEarnings(next) > careerEarnings(prev);
}

/** A tenancy that is paid up: the rent went out and nothing is owed. */
export function rentCleared(next: ReactionState): boolean {
  return !!next.rental && finite(next.overdueBalance) <= 0;
}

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

/** The one reaction for the week from `prev` to `next`. */
export function weekReaction(prev: ReactionState, next: ReactionState): WeekReaction {
  if (arrearsOpened(prev, next)) return { region: 'window', tone: 'cold' };
  if (paydayLanded(prev, next)) return { region: 'screen', tone: 'warm' };
  if (rentCleared(next)) return { region: 'window', tone: 'warm' };
  if (bondRose(prev, next)) return { region: 'lamp', tone: 'warm' };
  return { ...QUIET };
}
