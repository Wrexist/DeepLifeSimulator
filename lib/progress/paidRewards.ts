/**
 * The account's record of one-time GEM rewards that have already been paid
 * (save v60, `prestige.paidRewardIds`). Owner decision 1, swarm 3 (SOC-5):
 * chapter gems and the first-prestige scenario gems pay ONCE per account.
 *
 * Gems are account-level: they cross every life boundary (Restart Game, the
 * death screen's fresh start, prestige, heirs). The guards that made these two
 * rewards one-time did not: `completedChapters` resets with every life, and
 * `prestige.totalPrestiges` resets with Restart Game. So Restart Game re-paid
 * Chapter 1's 35 gems every ~6 weeks, and the scenario bonus on the next
 * "first" prestige. This record is the ledger that travels with the gems.
 *
 * Two kinds of id live here:
 * - `chapter:<chapterId>` - that chapter's GEMS were paid in an earlier life.
 *   Its cash still pays in every life: cash belongs to the run and does not
 *   cross a boundary, so paying it again prints nothing.
 * - `first-prestige` - the account's first prestige has happened, so the
 *   first-prestige scenario gems have had their one chance.
 *
 * WHEN IT IS WRITTEN: at the life boundary, not on the tick. Within a life,
 * `completedChapters` already refuses a second payment (and the Time Machine
 * unions it on a rewind), so the ledger only has to absorb the outgoing life
 * at each transition: `executePrestige`, `continueAsChild` and the new-life
 * carry-over (`utils/newLifeCarryOver.ts`).
 *
 * ABSENCE RESOLVES (the v50 / v58 shape): a save without the field reads as
 * "the chapters this life completed, plus the first prestige if one has
 * happened" - both facts the save already holds - so an existing save loses
 * nothing it earned and is never paid again for what this life already paid.
 * Chapters an earlier life completed before v60 left no record and can pay
 * their gems one more time; the opposite guess would deny gems never paid.
 */

import type { GameState } from '@/contexts/game/types';

/** The id stamped once the account's first prestige has happened. */
export const FIRST_PRESTIGE_REWARD_ID = 'first-prestige';

/** The ledger id of a chapter's one-time gem reward. */
export function chapterRewardId(chapterId: string): string {
  return `chapter:${chapterId}`;
}

function stringIds(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
}

/**
 * The full paid record for `state`: the stored ledger, plus what the current
 * life proves was paid (its completed chapters and, once any prestige has
 * happened, the first-prestige bonus). Pure; never throws; deduplicated.
 */
export function paidRewardIdsOf(state: GameState | null | undefined): string[] {
  const out = new Set<string>(stringIds(state?.prestige?.paidRewardIds));
  for (const chapterId of stringIds(state?.completedChapters)) out.add(chapterRewardId(chapterId));
  const prestiges = state?.prestige?.totalPrestiges;
  if (typeof prestiges === 'number' && prestiges > 0) out.add(FIRST_PRESTIGE_REWARD_ID);
  return Array.from(out);
}

/** True when the reward `id` has already been paid on this account. */
export function isRewardPaid(state: GameState | null | undefined, id: string): boolean {
  return paidRewardIdsOf(state).includes(id);
}

/** `ledger` with `extra` added, deduplicated, keeping first-seen order. */
export function unionRewardIds(ledger: unknown, extra: unknown): string[] {
  return Array.from(new Set([...stringIds(ledger), ...stringIds(extra)]));
}

/**
 * What completing `chapter` pays in `state`: the full cash, and the gems only
 * if this account has never been paid them. The tick and the chapter card both
 * read this, so the card cannot advertise gems the tick will not pay.
 */
export function chapterRewardFor(
  state: GameState | null | undefined,
  chapter: {
    id: string;
    goals: readonly unknown[];
    completionReward: { money: number; gems: number };
    perGoalReward: { money: number; gems: number };
  },
): { money: number; gems: number; gemsAlreadyPaid: boolean } {
  const totalGoals = chapter.goals.length;
  const money = chapter.completionReward.money + chapter.perGoalReward.money * totalGoals;
  const fullGems = chapter.completionReward.gems + chapter.perGoalReward.gems * totalGoals;
  const gemsAlreadyPaid = stringIds(state?.prestige?.paidRewardIds).includes(chapterRewardId(chapter.id));
  return { money, gems: gemsAlreadyPaid ? 0 : fullGems, gemsAlreadyPaid };
}
