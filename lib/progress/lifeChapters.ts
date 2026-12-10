/**
 * Life Chapters — Themed goal groups that unlock based on weeksLived.
 *
 * Replaces the linear goal system with parallel, chunked objectives
 * that give players clear direction and a sense of narrative progression.
 *
 * Psychology: Chunking goals into "chapters" makes grinding feel like
 * leveling up instead of chasing a distant number.
 */

import type { GameState } from '@/contexts/game/types';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { netWorth } from '@/lib/progress/achievements';
import { ADULTHOOD_AGE } from '@/lib/config/gameConstants';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { outstandingDebt } from '@/lib/progress/wealthRatchet';
// Chapter 10's non-monetary capstone. Leaf module (types + constants only), so
// no cycle back into lib/progress.
import { lifeQuality } from '@/lib/legacy/lifeQuality';
// `playstyle` imports only `@/contexts/game/types` (type-only), so this edge
// cannot form a runtime cycle — and sharing the predicate is the point: the
// chapter goal and the goal engine must not disagree about what "close" means.
import { strongRelationshipCount } from '@/lib/goals/playstyle';
import { logger } from '@/utils/logger';
import { ageFromWeeksLived, weeksSinceLifeStart } from '@/utils/weekCounters';

const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;

/**
 * True when the player GRADUATED a programme in this life.
 *
 * `completed` alone cannot answer that: every grant path writes a completed
 * entry too - the scenario seed (`gameStateBuilder`, "Start with a college
 * education"), the Legacy Shop heir bonus and the prestige "all educations"
 * unlocks. What tells them apart is the shape the weekly tick leaves behind.
 * Graduation happens in exactly one place, `applyEducationProgression`, which
 * counts `weeksRemaining` down and flips `completed` when it reaches 0, so an
 * earned degree carries `weeksRemaining: 0`. Every grant writes
 * `weeksRemaining: undefined` (the not-tickable shape), so a seeded degree
 * never matches. Derived from what the save already holds - no new field.
 */
export function earnedEducationThisLife(state: Pick<GameState, 'educations'>): boolean {
  return earnedEducationCount(state) > 0;
}

/** How many programmes were GRADUATED in this life (see `earnedEducationThisLife`). */
export function earnedEducationCount(state: Pick<GameState, 'educations'>): number {
  return (state.educations ?? []).filter((e) => !!e && e.completed === true && e.weeksRemaining === 0).length;
}

/** One log line per session for a throwing `netWorth` — see `wealthMark`. */
let netWorthFailureLogged = false;

/**
 * The wealth figure the chapter goals and the unlock tiers both read.
 *
 * Every money goal here used to be `stats.money + bankSavings` — the CURRENT
 * liquid balance — under a title that promised something cumulative ("Earn
 * $500", "Net Worth $50K"). Two things went wrong with that:
 *
 *   1. It is not monotonic. `applyChapterProgress` completes a chapter only
 *      when EVERY goal is true in the same tick, so a player who spends as
 *      they earn can pass each goal in a different week and never complete the
 *      chapter. The same figure feeds `unlockTier`'s milestone fallback, where
 *      the consequence is worse: buying a $200k property drops the balance and
 *      PADLOCKS the Real Estate app that manages it, which is exactly the
 *      takeaway `featureUnlocks.ts` Rule 2 says can never happen.
 *   2. It ignores assets outright. A player holding $1M in stocks with an empty
 *      current account read as broke.
 *
 * The high-water mark fixes both. `lifetimeStatistics.peakNetWorth` is already
 * persisted and already `max(previous, thisWeek)` in `applyLifetimeStatistics`,
 * so this stays DERIVED, with no new field and no migration. Live net worth is
 * folded in so a purchase made this week counts before the next tick stamps the
 * peak, and the liquid balance is kept so a save whose statistics have not been
 * written yet still tiers up.
 *
 * All three terms are net of outstanding loans. They did not use to be: the
 * liquid one was a raw balance, and `LoanActions` credits the whole principal to
 * `stats.money`, so borrowing read as getting richer. It satisfied "Save $2,000"
 * outright and bought unlock tiers — and once the ratchet made the mark
 * permanent, it bought them for good.
 *
 * Note what the `max` does and does not give you. Only the `peak` term is
 * monotonic, so the result is monotonic only DOWN TO `peak` — while a live term
 * is the maximum, spending still lowers this figure. That was the whole of the
 * 2026-08-14 report: the tick stamped `peak` once a week from the balance at the
 * start of the tick, so money earned and spent in between was never marked, and
 * a player who bought a computer dropped a tier. `peak` is now also stamped on
 * every state write by `lib/progress/wealthRatchet.ts`, which is what makes the
 * floor track the balance instead of sampling it.
 *
 * Each term is sanitised independently: `Math.max` propagates NaN, and a single
 * corrupt field must not zero the whole signal.
 */
/**
 * Weeks lived in THIS life, not since age 18.
 *
 * `weeksLived` is absolute and seeded from the starting age
 * (`computeWeeksLived` = `(age - 18) * 52`), so an age-20 character begins at
 * 104 and an age-25 one at 364. Comparing it to a small number asks "is this
 * character over 18 by more than N weeks", which is true at birth for every
 * scenario except the age-18 ones — the goal below read complete on week 1.
 *
 * `lifeStartWeek` (v43) is stamped when the life is built. Absent on older
 * saves, where 0 keeps exactly the behaviour they already have.
 *
 * The arithmetic lives in `utils/weekCounters.ts` so call sites that only hold
 * the two raw counters (components subscribing through `useGameSelector`) can
 * reach it without importing this module's graph. This remains the canonical
 * form whenever a `GameState` is in hand.
 */
export function weeksInThisLife(state: GameState | undefined | null): number {
  return weeksSinceLifeStart(state?.weeksLived, state?.lifeStartWeek);
}

/**
 * The player's age in whole years. THE canonical reader — M10.
 *
 * §4.2 in a second variable. `weeksLived` is the absolute counter; `date.age`
 * is a SECOND, stored copy of the same fact, advanced by `+1/52` on every tick
 * in the week loop. Four modules kept a private `getAge` off `date.age` while
 * the story generator derived from `weeksLived`, so the game answered "how old
 * am I?" two different ways at once:
 *
 *   - `+1/52` is not representable in binary floating point, so 52 additions do
 *     not make exactly 1. The stored value drifts a hair below the true age and
 *     `Math.floor` turns that into a whole year lost — permanently, since the
 *     skew compounds. The counter cannot drift: it is an integer increment.
 *   - One corrupt or absent `date.age` reset the player to 18 for the death
 *     roll, the pension gates and every age-conditioned event, while the story
 *     engine still reported their true age.
 *
 * The derivation is exact: every path that starts a life seeds `weeksLived`
 * with `computeWeeksLived(startingAge)` = `(startingAge - 18) * 52` —
 * onboarding (`gameStateBuilder`) and BOTH prestige paths (reset-to-18 and
 * heir), which RESET the counter rather than letting it run on across the
 * generation. So `18 + weeksLived / 52` is the age in every life, and because
 * `lifeStartWeek` (v43) is stamped to that same seed, the "this life" form
 * `startingAge + weeksInThisLife / 52` is algebraically the same number.
 *
 * FALLBACK for legacy saves. A save with no `lifeStartWeek` predates v43, and
 * the heir path before it left `weeksLived` at 0 while writing the child's real
 * `age` — the very inconsistency `aiIntegrityChecks` flags. Deriving there
 * would report 18 for a 20-year-old heir, so those saves keep reading
 * `date.age`, exactly the behaviour they have today. New lives are stamped, so
 * this branch shrinks to nothing over time.
 *
 * `date.age` stays the DISPLAY value (and the legacy fallback). Do not read it
 * for logic; call this.
 */
export function getAge(state: GameState | undefined | null): number {
  const stored = Math.floor(num(state?.date?.age));
  const storedAge = stored >= ADULTHOOD_AGE ? stored : ADULTHOOD_AGE;

  // Pre-v43 save: no baseline was ever stamped, so `weeksLived` may not agree
  // with the age the player has been shown. Keep their current behaviour.
  if (typeof state?.lifeStartWeek !== 'number' || !Number.isFinite(state.lifeStartWeek)) {
    return storedAge;
  }

  // v57: weeks a Youth Pill took off (CMP-11). `weeksLived` is absolute and
  // never moves back, so the pill records an offset instead of rewriting the
  // counter; every reader of the age (pension, Elder card, chapter age goals,
  // old-age events) sees the pill because they all come through here.
  return ageFromWeeksLived(num(state.weeksLived) - ageOffsetWeeks(state));
}

/**
 * The weeks a Youth Pill has taken off this life's age (v57 carve-out:
 * absent = 0). Clamped to `[0, weeksLived]` so a corrupt value can never make
 * the character younger than 18 or older than the counter says.
 */
export function ageOffsetWeeks(state: GameState | undefined | null): number {
  const offset = num(state?.ageOffsetWeeks);
  if (offset <= 0) return 0;
  return Math.min(offset, Math.max(0, num(state?.weeksLived)));
}

/** Money EARNED in this life. Starts at 0 every life; only increases. */
export function earnedThisLife(state: GameState | undefined | null): number {
  const earned = Number(state?.lifetimeStatistics?.totalMoneyEarned);
  return Number.isFinite(earned) && earned > 0 ? earned : 0;
}

export function wealthMark(state: GameState | undefined | null): number {
  if (!state) return 0;

  // Net of outstanding loans. `LoanActions` credits the full principal to
  // `stats.money`, so a raw balance counted borrowed cash as progress: a loan
  // satisfied "Save $2,000" and bought unlock tiers outright. The other two
  // terms were already debt-adjusted — `netWorth` subtracts the same
  // `remaining ?? principal` figure, and the ratchet now does too — so this was
  // the last place borrowed money read as wealth.
  const liquid = Math.max(0, num(state.stats?.money) + num(state.bankSavings) - outstandingDebt(state));
  const peak = num(state.lifetimeStatistics?.peakNetWorth);

  // `netWorth` walks holdings, property, luxury and debt. It is pure, but this
  // runs on the app-grid render path, where a throw would blank the grid rather
  // than degrade one number.
  //
  // Degrading is not the same as hiding. A throw here silently lowers chapter
  // progress and the unlock tier, which is indistinguishable from a player who
  // simply has less money — the exact class of bug this whole change exists to
  // fix — so it is logged. Once per session: the caller runs on every render of
  // the app grid, and a state that throws would throw every time.
  let live = 0;
  try {
    live = num(netWorth(state));
  } catch (err) {
    if (!netWorthFailureLogged) {
      netWorthFailureLogged = true;
      logger.error('[wealthMark] netWorth threw; treating live wealth as 0', err);
    }
    live = 0;
  }

  return Math.max(liquid, live, peak);
}

export interface ChapterGoal {
  id: string;
  title: string;
  description: string;
  checkComplete: (state: GameState) => boolean;
  checkProgress: (state: GameState) => number; // 0-1
}

export interface LifeChapter {
  id: string;
  title: string;
  subtitle: string;
  weekRange: [number, number]; // [minWeeksLived, maxWeeksLived]
  goals: ChapterGoal[];
  completionReward: { money: number; gems: number };
  perGoalReward: { money: number; gems: number };
}

/**
 * Bond at which a relationship counts as one the player actually keeps up with.
 * The same number `strongRelationshipCount` (`lib/goals/playstyle.ts`) uses, so
 * the chapter goal and the goal engine agree on what "close" means.
 */
/**
 * The stats "Perfect Stat" (Chapter 5) reads. Energy is left out on purpose -
 * a rest fills it - and reputation is not a body stat. The goal's description
 * is built from this list so the copy names exactly what is checked (UX-10).
 */
export const PERFECT_STAT_KEYS = ['health', 'happiness', 'fitness'] as const;
type PerfectStatKey = (typeof PERFECT_STAT_KEYS)[number];

const perfectStatValue = (s: GameState, key: PerfectStatKey): number => {
  const v = Number(s.stats?.[key]);
  return Number.isFinite(v) ? v : 0;
};

/**
 * The state the week tick should judge chapter goals on, given the stats the
 * player STARTED the week with (LIFE-10).
 *
 * The tick judges chapters after the week's stat decay, so a player who sees
 * "Perfect Stat" ticked on the card at 100 health presses Next Week, loses
 * ~1 health to decay, and the chapter does not complete. Taking, for the
 * Perfect Stat keys only, the higher of the start-of-week and end-of-week
 * value makes the tick agree with what the card showed when the player
 * pressed the button. Nothing else in the chapter catalogue reads these keys.
 */
export function withStartOfWeekPeakStats<T extends GameState>(
  tickState: T,
  startStats: Partial<Record<PerfectStatKey, number>> | undefined | null,
): T {
  if (!startStats || !tickState?.stats) return tickState;
  const stats = { ...tickState.stats };
  for (const key of PERFECT_STAT_KEYS) {
    const start = Number(startStats[key]);
    if (Number.isFinite(start) && start > perfectStatValue(tickState, key)) stats[key] = start;
  }
  return { ...tickState, stats };
}

const listWithOr = (items: readonly string[]): string =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;

export const STRONG_BOND = 60;

/** The strongest bond in the life, 0 when there is nobody. */
export function bestRelationshipScore(s: GameState): number {
  return (s.relationships ?? []).reduce(
    (max, r) => Math.max(max, typeof r?.relationshipScore === 'number' ? r.relationshipScore : 0),
    0,
  );
}

/** A romantic partner or a spouse, from either place the game records one. */
export function hasPartner(s: GameState): boolean {
  if (s.family?.spouse) return true;
  return (s.relationships ?? []).some((r) => r?.type === 'partner' || r?.type === 'spouse');
}

export const LIFE_CHAPTERS: LifeChapter[] = [
  {
    id: 'ch1_fresh_start',
    title: 'Chapter 1',
    subtitle: 'Fresh Start',
    weekRange: [0, 12],
    goals: [
      {
        id: 'ch1_earn_500',
        title: 'Earn $500',
        description: 'Earn $500 of your own',
        // `totalMoneyEarned`, not net worth. Every scenario starts with cash —
        // Food Courier begins on $1,500 — so a wealth check was satisfied
        // before the player did anything, and the tutorial chapter opened at
        // 2 of 3 with a reward already banked. This counter starts at 0 for
        // every life and only ever increases, the same property that makes
        // Legacy Contracts safe to leave unstored (CLAUDE.md §7, v33).
        checkComplete: (s) => earnedThisLife(s) >= 500,
        checkProgress: (s) => Math.min(1, earnedThisLife(s) / 500),
      },
      {
        id: 'ch1_get_job',
        title: 'Get Hired',
        description: 'Get accepted into a career',
        checkComplete: (s) => !!s.currentJob,
        checkProgress: (s) => s.currentJob ? 1 : (s.careers?.some((c: any) => c.applied) ? 0.5 : 0),
      },
      {
        id: 'ch1_survive',
        title: 'Survive 4 Weeks',
        description: 'Live for 4 weeks',
        checkComplete: (s) => weeksInThisLife(s) >= 4,
        checkProgress: (s) => Math.min(1, weeksInThisLife(s) / 4),
      },
    ],
    completionReward: { money: 500, gems: 20 },
    perGoalReward: { money: 100, gems: 5 },
  },
  {
    id: 'ch2_settling_in',
    title: 'Chapter 2',
    subtitle: 'Settling In',
    weekRange: [5, 25],
    goals: [
      {
        id: 'ch2_promotion',
        title: 'Get Promoted',
        description: 'Reach career level 2',
        checkComplete: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          return (career?.level || 0) >= 1;
        },
        checkProgress: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          if (!career) return 0;
          return career.level >= 1 ? 1 : (career.progress || 0) / 100;
        },
      },
      {
        id: 'ch2_save_2k',
        title: 'Save $2,000',
        description: 'Have $2,000 more than you owe',
        checkComplete: (s) => wealthMark(s) >= 2000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 2000),
      },
      {
        /**
         * Was "Buy a Smartphone" (`hasPhone`), then briefly "Buy a Bed".
         *
         * The phone was complete on frame one for eight of fifteen scenarios,
         * so its $200 share of the chapter bundle was paid for nothing
         * (Program 8). The bed was never seeded, but measured over 100 weeks
         * every simulated persona that never visited the Market stalled on
         * this one purchase: Chapter 2 open at week 100 with $43k in the
         * bank, Chapter 3 never active, and the chapter spine - which is what
         * opens the app grid - frozen behind a single item (Program 9).
         *
         * A home is the goal the early game already teaches: every scenario
         * starts with nowhere to live, the "Nowhere to live" notice prices the
         * $45 room and names Market → Housing, and renting is the recovery
         * path Program 7 measured. It is never pre-ticked, it is affordable
         * from frame one, and it is the decision a settling-in chapter is
         * about. Owning counts too. The id is new so a save that had the
         * earlier goal ticked is not read as housed.
         */
        id: 'ch2_get_a_home',
        title: 'Get a Roof Over Your Head',
        description: 'Rent a room or buy a home - somewhere that is yours each week',
        checkComplete: (s) => !computeHousingWellbeing(s).homeless,
        checkProgress: (s) => (computeHousingWellbeing(s).homeless ? 0 : 1),
      },
      {
        id: 'ch2_someone_close',
        title: 'Someone in Your Corner',
        /**
         * Asks for ONE relationship at 60 — the same threshold
         * `strongRelationshipCount` uses, so "a bond you actually keep up
         * with" has one definition in the codebase.
         *
         * Three earlier shapes, and why this is the one:
         *
         * It was `relationships.length > 0`, satisfied by the two seeded
         * parents, so it was complete on frame one for every life and paid its
         * share of the chapter bundle for a state nobody earned. That
         * permissiveness was LOAD-BEARING, not lazy: the only producers of a
         * chosen relationship were Spark (tier 2) and the `intro` favour on a
         * `business` contact (tier 3), and finishing this chapter is what
         * unlocks Spark — so tightening it to "a chosen relationship" would
         * have made chapter 2 need the app chapter 2 unlocks (rule 3 in
         * `featureUnlocks.ts`, and the trap a player was stranded in on
         * 2026-08-13).
         *
         * Program 11 opened a tier-1 door (`lib/social/meetPeople.ts`, on the
         * Contacts app), which makes "meet somebody" reachable — but measuring
         * it on the real tick showed the cost: a LONER, an archetype the brief
         * explicitly supports, never completes chapter 2 and the whole chapter
         * spine freezes behind it. That is Program 9's bed all over again, and
         * "do not punish players for being single" is a rule, not a preference.
         *
         * So the goal asks for CONNECTION rather than COLLECTION. A player who
         * meets someone and gets to know them passes. A player who never meets
         * anybody and simply calls their mother passes too — parents start at
         * 50 and a weekly Call is +3 plus the want bonus, so it is three or
         * four weeks of caring about somebody who is already there. Nothing is
         * pre-ticked, nothing needs a tier-2 app, and no relationship is
         * mandatory.
         *
         * Pinned by `__tests__/onboarding/wealthRatchet.test.ts` and
         * `__tests__/social/meetPeople.test.ts`.
         */
        description: 'Build one relationship to 60 - call or spend time (Apps > Contacts)',
        checkComplete: (s) => strongRelationshipCount(s) >= 1,
        checkProgress: (s) => Math.min(1, bestRelationshipScore(s) / STRONG_BOND),
      },
    ],
    completionReward: { money: 2000, gems: 50 },
    perGoalReward: { money: 200, gems: 10 },
  },
  {
    id: 'ch3_on_the_rise',
    title: 'Chapter 3',
    subtitle: 'On the Rise',
    weekRange: [15, 50],
    goals: [
      {
        id: 'ch3_save_10k',
        title: 'Save $10,000',
        description: 'Accumulate $10,000 in wealth',
        checkComplete: (s) => wealthMark(s) >= 10000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 10000),
      },
      {
        /**
         * Was "Find a Partner": a romance or a spouse, nothing else. That broke
         * the rule `ch2_someone_close` states above (do not punish singles),
         * and measured on the persona simulator none of 21 personas finished
         * Chapter 3, so every reward and unlock behind it was out of reach for
         * a single life (jury pass 2, E4).
         *
         * A partner still passes. So do TWO bonds at `STRONG_BOND` - the same
         * "close" `ch2_someone_close` asks for one of - which a single player
         * reaches by keeping up with the parents every life is seeded with.
         *
         * The id is kept on purpose. Nothing is stored per goal (progress is
         * recomputed from state, and the reward is paid once per CHAPTER id
         * through `completedChapters` in `applyChapterProgress`), so a looser
         * check needs no migration, cannot un-complete anything, and cannot
         * pay twice.
         */
        id: 'ch3_partner',
        title: 'Someone in Your Life',
        description: 'Find a partner, or build two relationships to 60 (Apps > Contacts)',
        checkComplete: (s) => hasPartner(s) || strongRelationshipCount(s) >= 2,
        checkProgress: (s) => (hasPartner(s) ? 1 : Math.min(1, strongRelationshipCount(s) / 2)),
      },
      {
        id: 'ch3_invest',
        title: 'First Investment',
        description: 'Buy your first stock or property',
        checkComplete: (s) => (s.stocks?.holdings?.length || 0) > 0 || s.realEstate?.some((p: any) => p.owned),
        checkProgress: (s) => ((s.stocks?.holdings?.length || 0) > 0 || s.realEstate?.some((p: any) => p.owned)) ? 1 : 0,
      },
      {
        id: 'ch3_career_3',
        title: 'Career Level 3',
        description: 'Reach career level 3',
        checkComplete: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          return (career?.level || 0) >= 2;
        },
        checkProgress: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          if (!career) return 0;
          if (career.level >= 2) return 1;
          return Math.min(1, (career.level + (career.progress || 0) / 100) / 2);
        },
      },
    ],
    completionReward: { money: 5000, gems: 75 },
    perGoalReward: { money: 500, gems: 15 },
  },
  {
    id: 'ch4_building_empire',
    title: 'Chapter 4',
    subtitle: 'Building an Empire',
    weekRange: [30, 100],
    goals: [
      {
        id: 'ch4_net_50k',
        title: 'Net Worth $50K',
        description: 'Reach $50,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 50000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 50000),
      },
      {
        id: 'ch4_business',
        title: 'Start a Business',
        description: 'Own a company',
        checkComplete: (s) => (s.companies?.length || 0) > 0,
        checkProgress: (s) => (s.companies?.length || 0) > 0 ? 1 : 0,
      },
      {
        id: 'ch4_education',
        title: 'Get Educated',
        description: 'Complete an education program',
        // Only a programme GRADUATED in this life counts. A scenario that
        // starts with a degree (Corporate Intern, Trust Fund Baby, Medical
        // Student) used to complete this on day one and pay its per-goal
        // reward for nothing. See `earnedEducationThisLife`.
        checkComplete: (s) => earnedEducationThisLife(s),
        checkProgress: (s) => {
          const active = s.educations?.find((e) => !e.completed && !e.paused);
          if (earnedEducationThisLife(s)) return 1;
          if (!active) return 0;
          return 1 - (active.weeksRemaining || active.duration || 1) / (active.duration || 1);
        },
      },
      {
        id: 'ch4_career_5',
        title: 'Career Level 5',
        description: 'Reach career level 5',
        checkComplete: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          return (career?.level || 0) >= 4;
        },
        checkProgress: (s) => {
          const career = s.careers?.find((c: any) => c.id === s.currentJob);
          if (!career) return 0;
          if (career.level >= 4) return 1;
          return Math.min(1, (career.level + (career.progress || 0) / 100) / 4);
        },
      },
    ],
    completionReward: { money: 10000, gems: 100 },
    perGoalReward: { money: 1000, gems: 20 },
  },
  {
    id: 'ch5_legacy',
    title: 'Chapter 5',
    subtitle: 'Legacy',
    weekRange: [60, 999],
    goals: [
      {
        id: 'ch5_net_200k',
        title: 'Net Worth $200K',
        description: 'Reach $200,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 200000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 200000),
      },
      {
        id: 'ch5_max_stat',
        title: 'Perfect Stat',
        description: `Reach 100 ${listWithOr(PERFECT_STAT_KEYS)}`,
        checkComplete: (s) => PERFECT_STAT_KEYS.some((k) => perfectStatValue(s, k) >= 100),
        checkProgress: (s) => Math.min(1, Math.max(0, ...PERFECT_STAT_KEYS.map((k) => perfectStatValue(s, k))) / 100),
      },
      {
        id: 'ch5_family',
        title: 'Start a Family',
        description: 'Have a child',
        checkComplete: (s) => (s.family?.children?.length || 0) > 0,
        checkProgress: (s) => (s.family?.children?.length || 0) > 0 ? 1 : (s.family?.spouse ? 0.5 : 0),
      },
      {
        id: 'ch5_prestige_ready',
        title: 'Prestige Ready',
        description: 'Reach prestige eligibility',
        // DERIVED, not read from a stored flag. `prestigeAvailable` is only ever
        // written FALSE (prestigeExecution resets it; nothing sets it true
        // outside DevTools), so this goal could never complete, its reward was
        // permanently unclaimable, and the home PrestigeButton behind the same
        // flag was dead. Deriving it from the same threshold the prestige system
        // itself uses is what makes it true. 2026-07-28 audit UX-1.
        checkComplete: (s) =>
          !!s.prestigeAvailable || prestigeNetWorth(s) >= getPrestigeThreshold(s.prestige?.prestigeLevel ?? 0),
        checkProgress: (s) => {
          if (s.prestigeAvailable) return 1;
          const threshold = getPrestigeThreshold(s.prestige?.prestigeLevel ?? 0);
          if (!(threshold > 0)) return 0;
          // The old formula divided by a hardcoded $100M — 10x the real $10M
          // threshold — and capped at 0.9, so the bar could never fill either.
          // LATE-1: the same figure executePrestige gates on (no inherited businesses).
          return Math.max(0, Math.min(1, prestigeNetWorth(s) / threshold));
        },
      },
    ],
    completionReward: { money: 25000, gems: 200 },
    perGoalReward: { money: 2500, gems: 30 },
  },
  // ── Chapters 6-7 (2026-08-24) ─────────────────────────────────────────────
  // The ladder used to end at chapter 5, and lib/legacy/contracts.ts records
  // the consequence: "the Life Chapter ladder is exhausted by week ~100".
  // These two carry goal-driven direction through the long middle and late
  // life. Goal sources follow the file's own rules: money through the
  // ratcheted `wealthMark`, counters that only grow (`claimedProgressAchievements`,
  // age), and one held-count goal (companies) on the ch3_invest precedent —
  // holdings CAN be sold back below target, which reads as "keep the empire
  // together", not a deadlock.
  {
    id: 'ch6_established',
    title: 'Chapter 6',
    subtitle: 'Established',
    weekRange: [100, 9999],
    goals: [
      {
        id: 'ch6_net_1m',
        title: 'Net Worth $1M',
        description: 'Reach $1,000,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 1_000_000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 1_000_000),
      },
      {
        id: 'ch6_career_top',
        title: 'Top of the Ladder',
        description: 'Reach the top level of any career',
        checkComplete: (s) =>
          (s.careers ?? []).some(
            (c) => c?.accepted && Array.isArray(c.levels) && c.levels.length > 1 && c.level >= c.levels.length - 1
          ),
        checkProgress: (s) => {
          const best = (s.careers ?? [])
            .filter((c) => c?.accepted && Array.isArray(c.levels) && c.levels.length > 1)
            .reduce((max, c) => Math.max(max, c.level / (c.levels.length - 1)), 0);
          return Math.min(1, best);
        },
      },
      {
        id: 'ch6_achievements_20',
        title: 'Decorated',
        description: 'Claim 20 achievements',
        checkComplete: (s) => (s.claimedProgressAchievements ?? []).length >= 20,
        checkProgress: (s) => Math.min(1, (s.claimedProgressAchievements ?? []).length / 20),
      },
      {
        id: 'ch6_age_40',
        title: 'Turn 40',
        description: 'Reach your fortieth birthday',
        checkComplete: (s) => getAge(s) >= 40,
        checkProgress: (s) => Math.min(1, Math.max(0, (getAge(s) - ADULTHOOD_AGE) / (40 - ADULTHOOD_AGE))),
      },
    ],
    completionReward: { money: 60000, gems: 250 },
    perGoalReward: { money: 4000, gems: 35 },
  },
  {
    id: 'ch7_life_sealed',
    title: 'Chapter 7',
    subtitle: 'A Life Sealed',
    weekRange: [250, 9999],
    goals: [
      {
        id: 'ch7_net_10m',
        title: 'Net Worth $10M',
        description: 'Reach $10,000,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 10_000_000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 10_000_000),
      },
      {
        id: 'ch7_achievements_40',
        title: 'A Full Cabinet',
        description: 'Claim 40 achievements',
        checkComplete: (s) => (s.claimedProgressAchievements ?? []).length >= 40,
        checkProgress: (s) => Math.min(1, (s.claimedProgressAchievements ?? []).length / 40),
      },
      {
        id: 'ch7_empire',
        title: 'Business Empire',
        description: 'Hold 3 companies at once',
        checkComplete: (s) => (s.companies ?? []).length >= 3,
        checkProgress: (s) => Math.min(1, (s.companies ?? []).length / 3),
      },
      {
        id: 'ch7_age_60',
        title: 'Turn 60',
        description: 'Reach your sixtieth birthday',
        checkComplete: (s) => getAge(s) >= 60,
        checkProgress: (s) => Math.min(1, Math.max(0, (getAge(s) - ADULTHOOD_AGE) / (60 - ADULTHOOD_AGE))),
      },
    ],
    completionReward: { money: 150000, gems: 300 },
    perGoalReward: { money: 8000, gems: 40 },
  },

  // ── Chapters 8-10 (2026-08-25, endgame depth round) ───────────────────────
  // Chapter 7 completes at $10M / age 60, which is roughly the prestige gate —
  // so the direction system and the prestige gate used to expire at the same
  // moment, leaving a marathon single life with no ladder at all. These three
  // carry it to the end of a natural lifespan.
  //
  // REACHABILITY (tasks/lessons.md 2026-08-10 — two content goals shipped
  // unreachable). Chapters pay only on FULL completion, so every goal here has
  // to be co-achievable in one life:
  //   • Age stops at 85. `LONGEVITY_PIVOT_MAX` caps life expectancy at 96 (92
  //     before jury E1, 2026-12-10; most lives sit at 92-96), so an age-90
  //     goal would be a coin-flip on the mortality tail and chapter
  //     10 deliberately has NO age goal — a capstone must not be gated on
  //     outliving the curve.
  //   • 100 of the 159 shipped achievements is demanding, not impossible.
  //   • $10B sits inside the economy's own vocabulary: the Dynasty Seat's last
  //     wing already costs $5B and the Archive contract names $1T.
  // Escalation continues the ch6→ch7 ratio (x10 wealth, x2 achievements), and
  // goal SOURCES follow the rules chapters 6-7 set: the ratcheted `wealthMark`,
  // counters that only grow, and held-count goals on the ch3_invest precedent.
  {
    id: 'ch8_long_reign',
    title: 'Chapter 8',
    subtitle: 'The Long Reign',
    weekRange: [400, 9999],
    goals: [
      {
        id: 'ch8_net_100m',
        title: 'Net Worth $100M',
        description: 'Reach $100,000,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 100_000_000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 100_000_000),
      },
      {
        id: 'ch8_achievements_60',
        title: 'Decorated',
        description: 'Claim 60 achievements',
        checkComplete: (s) => (s.claimedProgressAchievements ?? []).length >= 60,
        checkProgress: (s) => Math.min(1, (s.claimedProgressAchievements ?? []).length / 60),
      },
      {
        id: 'ch8_conglomerate',
        title: 'Conglomerate',
        description: 'Hold 5 companies at once',
        checkComplete: (s) => (s.companies ?? []).length >= 5,
        checkProgress: (s) => Math.min(1, (s.companies ?? []).length / 5),
      },
      {
        id: 'ch8_age_75',
        title: 'Turn 75',
        description: 'Reach your seventy-fifth birthday',
        checkComplete: (s) => getAge(s) >= 75,
        checkProgress: (s) => Math.min(1, Math.max(0, (getAge(s) - ADULTHOOD_AGE) / (75 - ADULTHOOD_AGE))),
      },
    ],
    completionReward: { money: 400000, gems: 400 },
    perGoalReward: { money: 20000, gems: 50 },
  },
  {
    id: 'ch9_great_house',
    title: 'Chapter 9',
    subtitle: 'The Great House',
    weekRange: [600, 9999],
    goals: [
      {
        id: 'ch9_net_1b',
        title: 'Net Worth $1B',
        description: 'Reach $1,000,000,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 1_000_000_000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 1_000_000_000),
      },
      {
        id: 'ch9_achievements_80',
        title: 'Renowned',
        description: 'Claim 80 achievements',
        checkComplete: (s) => (s.claimedProgressAchievements ?? []).length >= 80,
        checkProgress: (s) => Math.min(1, (s.claimedProgressAchievements ?? []).length / 80),
      },
      {
        id: 'ch9_estate',
        title: 'The Estate',
        description: 'Own 8 properties at once',
        checkComplete: (s) => (s.realEstate ?? []).filter((p) => p?.owned).length >= 8,
        checkProgress: (s) => Math.min(1, (s.realEstate ?? []).filter((p) => p?.owned).length / 8),
      },
      {
        id: 'ch9_age_85',
        title: 'Turn 85',
        description: 'Reach your eighty-fifth birthday',
        checkComplete: (s) => getAge(s) >= 85,
        checkProgress: (s) => Math.min(1, Math.max(0, (getAge(s) - ADULTHOOD_AGE) / (85 - ADULTHOOD_AGE))),
      },
    ],
    completionReward: { money: 1200000, gems: 500 },
    perGoalReward: { money: 60000, gems: 60 },
  },
  {
    id: 'ch10_written_in_stone',
    title: 'Chapter 10',
    subtitle: 'Written in Stone',
    weekRange: [900, 9999],
    goals: [
      {
        id: 'ch10_net_10b',
        title: 'Net Worth $10B',
        description: 'Reach $10,000,000,000 net worth',
        checkComplete: (s) => wealthMark(s) >= 10_000_000_000,
        checkProgress: (s) => Math.min(1, wealthMark(s) / 10_000_000_000),
      },
      {
        id: 'ch10_achievements_100',
        title: 'The Full Record',
        description: 'Claim 100 achievements',
        checkComplete: (s) => (s.claimedProgressAchievements ?? []).length >= 100,
        checkProgress: (s) => Math.min(1, (s.claimedProgressAchievements ?? []).length / 100),
      },
      {
        id: 'ch10_empire_10',
        title: 'Ten Houses',
        description: 'Hold 10 companies at once',
        checkComplete: (s) => (s.companies ?? []).length >= 10,
        checkProgress: (s) => Math.min(1, (s.companies ?? []).length / 10),
      },
      {
        // The one goal in the ladder no amount of money can buy: the obituary
        // score weights family, career, relationships and condition alongside
        // wealth, so a capstone that reads 85 there cannot be bought outright.
        id: 'ch10_life_quality',
        title: 'A Life Well Lived',
        description: 'Reach a life quality score of 85',
        checkComplete: (s) => lifeQuality(s).score >= 85,
        checkProgress: (s) => Math.min(1, lifeQuality(s).score / 85),
      },
    ],
    completionReward: { money: 4000000, gems: 700 },
    perGoalReward: { money: 200000, gems: 80 },
  },
];

/** Get the currently active chapter for a game state */
export function getActiveChapter(state: GameState): LifeChapter | undefined {
  // `weekRange` is measured in weeks INTO THIS LIFE — chapter 1 opens at 0 and
  // chapter 5 at 60. Compared against the raw absolute `weeksLived`, an age-25
  // start (364) cleared every range on frame one and the loop handed back
  // chapter 5 to a brand-new character. See CLAUDE.md §4.2.
  const weeksLived = weeksInThisLife(state);
  const completedChapters = state.completedChapters || [];

  // Find the first incomplete chapter whose week range includes current time
  for (const chapter of LIFE_CHAPTERS) {
    if (completedChapters.includes(chapter.id)) continue;
    if (weeksLived >= chapter.weekRange[0]) {
      return chapter;
    }
  }
  return undefined;
}

/**
 * The next chapter when none is active yet because its week has not come.
 *
 * Each chapter opens at a minimum week of the life (`weekRange[0]`): chapter 3
 * at 15, chapter 4 at 30. A player who finished chapter 2 before week 15 got
 * `getActiveChapter() === undefined`, and every chapter surface simply
 * vanished - "once I get to chapter 2 it just disappears" (player report,
 * 2026-10-11). This names the waiting chapter and how long until it opens, so
 * the card can say so instead. Undefined when a chapter IS active, or when
 * every chapter is done.
 */
export function getUpcomingChapter(state: GameState): {
  chapter: LifeChapter;
  number: number;
  weeksUntil: number;
} | undefined {
  if (getActiveChapter(state)) return undefined;
  const completed = state.completedChapters || [];
  const index = LIFE_CHAPTERS.findIndex((c) => !completed.includes(c.id));
  if (index < 0) return undefined;
  const chapter = LIFE_CHAPTERS[index];
  const weeksUntil = Math.max(1, Math.ceil(chapter.weekRange[0] - weeksInThisLife(state)));
  return { chapter, number: index + 1, weeksUntil };
}

/** Get progress for a chapter (number of completed goals out of total) */
export function getChapterProgress(chapter: LifeChapter, state: GameState): {
  completedGoals: number;
  totalGoals: number;
  isComplete: boolean;
  goals: { id: string; title: string; complete: boolean; progress: number }[];
} {
  const goals = chapter.goals.map(g => ({
    id: g.id,
    title: g.title,
    complete: g.checkComplete(state),
    progress: g.checkProgress(state),
  }));
  const completedGoals = goals.filter(g => g.complete).length;
  return {
    completedGoals,
    totalGoals: chapter.goals.length,
    isComplete: completedGoals >= chapter.goals.length,
    goals,
  };
}

/**
 * True while the close-bond goal is the ONLY thing left between the player and
 * the end of Chapter 2 (jury pass 2, E4).
 *
 * The goal copy already says "Apps > Contacts", but nothing on Home routed
 * there, and on the persona simulator most lives that stalled in Chapter 2
 * stalled on exactly this goal. The Home goal card reads this to show a
 * "call someone" nudge. Derived from state on every read: no stored field, no
 * timer, nothing to migrate.
 */
export function isCloseBondLastChapterTwoGoal(state: GameState): boolean {
  const active = getActiveChapter(state);
  if (!active || active.id !== 'ch2_settling_in') return false;
  const open = getChapterProgress(active, state).goals.filter((g) => !g.complete);
  return open.length === 1 && open[0].id === 'ch2_someone_close';
}
