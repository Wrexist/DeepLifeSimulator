/**
 * The family portrait (immersive Stage 6, S2 §2 L3): who stands on the Family
 * stage, in what order, how tall, and which single family action is the one
 * the screen offers as its tier-1 card.
 *
 * Presentation only. Nothing here decides whether an action is allowed: the
 * caller passes every action with the lock reason the EXISTING gate produced
 * (`FamilyTab`'s score constants, `familyPlanningBlock`), and this module only
 * picks which unlocked one to lead with. A new gate belongs in the action
 * module that enforces it, never here.
 */
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { closeCircle } from '@/lib/social/closeness';

/** Smallest figure, as a share of an adult's, for a newborn. */
export const MIN_CHILD_SCALE = 0.5;
/** Age at which a child stands as tall as an adult on the stage. */
export const FULL_HEIGHT_AGE = 18;

/**
 * A child's figure size relative to an adult's: 0.5 at birth, growing
 * linearly to 1.0 at 18. Derived from the age alone, so a birthday is the
 * only thing that changes it.
 */
export function childFigureScale(age: number | undefined | null): number {
  const a = typeof age === 'number' && Number.isFinite(age) ? Math.max(0, age) : 0;
  const share = Math.min(a, FULL_HEIGHT_AGE) / FULL_HEIGHT_AGE;
  return MIN_CHILD_SCALE + (1 - MIN_CHILD_SCALE) * share;
}

/** Children front-row order: oldest first (tallest at the back-left, youngest last). Stable on ties. */
export function orderChildrenByAge<T extends Pick<ChildInfo, 'id' | 'age'>>(children: readonly T[]): T[] {
  return children
    .map((child, index) => ({ child, index }))
    .sort((a, b) => (b.child.age ?? 0) - (a.child.age ?? 0) || a.index - b.index)
    .map(({ child }) => child);
}

export type PortraitRole = 'player' | 'partner' | 'child';

export interface PortraitFigure {
  /** Stable key: the relationship / child id ('player' for the player). */
  key: string;
  role: PortraitRole;
  /** 1 for adults, `childFigureScale(age)` for children. */
  scale: number;
}

/**
 * Everyone on the stage, in reading order: the player, the partner or spouse
 * beside them, then the children by age. Keyed by id so React keeps each
 * figure's identity across arrivals and departures.
 */
export function portraitFigures(
  partner: Pick<Relationship, 'id'> | null | undefined,
  children: readonly Pick<ChildInfo, 'id' | 'age'>[],
): PortraitFigure[] {
  const out: PortraitFigure[] = [{ key: 'player', role: 'player', scale: 1 }];
  if (partner) out.push({ key: partner.id, role: 'partner', scale: 1 });
  for (const child of orderChildrenByAge(children)) {
    out.push({ key: child.id, role: 'child', scale: childFigureScale(child.age) });
  }
  return out;
}

/**
 * The lamp: warm light on the stage when anybody in the life is close - the
 * same `closeCircle` rule that lights Home's lamp, so the two places agree.
 */
export function familyLampOn(state: GameState | null | undefined): boolean {
  return closeCircle(state).length > 0;
}

export type FamilyActionId = 'plan_wedding' | 'propose' | 'move_in' | 'try_for_baby';

export interface FamilyActionOption {
  id: FamilyActionId;
  /** The existing gate's answer: a reason when locked, null when available. */
  lockedReason: string | null;
}

/**
 * Which action leads, in the order a relationship moves: the wedding that is
 * already agreed, then the proposal, then moving in, then a baby. This is the
 * order the old card drew its "primary" rows in; it ranks, it never gates.
 */
export const FAMILY_ACTION_PRIORITY: readonly FamilyActionId[] = [
  'plan_wedding',
  'propose',
  'move_in',
  'try_for_baby',
];

/**
 * The one action the tier-1 card offers: the first AVAILABLE option by
 * priority. When every option is locked, the first locked one is returned so
 * the card can say what the next step needs (`available: false`). Null when
 * there is nothing to offer at all.
 */
export function pickFamilyAction(
  options: readonly FamilyActionOption[],
): { option: FamilyActionOption; available: boolean } | null {
  const ranked = [...options].sort(
    (a, b) => FAMILY_ACTION_PRIORITY.indexOf(a.id) - FAMILY_ACTION_PRIORITY.indexOf(b.id),
  );
  const open = ranked.find((o) => !o.lockedReason);
  if (open) return { option: open, available: true };
  return ranked.length > 0 ? { option: ranked[0], available: false } : null;
}
