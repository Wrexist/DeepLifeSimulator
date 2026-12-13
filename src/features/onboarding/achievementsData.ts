import { ImageSourcePropType } from 'react-native';
import { GameState } from '@/contexts/game/types';
import { netWorth } from '@/lib/progress/achievements';
import { financialIndependence } from '@/lib/statistics/fireTracker';
import { weeksInThisLife, earnedThisLife, getAge } from '@/lib/progress/lifeChapters';
import { chosenCompanyOf } from '@/lib/events/socialCircle';
import { isLuxuryLifeComplete, getOwnedLuxuryCount, getTotalLuxuryValue } from '@/lib/luxury';
import { ownsPassport } from '@/lib/travel/passport';
import { highestOfficeHeld } from '@/lib/politics/lifeOperations';
import { totalCreditCardDebt } from '@/lib/banking/operations';

const socialIcon = require('@/assets/images/Achivements/Career Titan.webp');
const familyIcon = require('@/assets/images/Achivements/Generational Wealth.webp');

export interface Achievement {
  id: string;
  title: string;
  description: string;
  progressSpec:
    | { kind: 'boolean'; met: (gs: any) => boolean }
    | { kind: 'counter'; current: (gs: any) => number; goal: number };
  goldReward: number;
  icon?: ImageSourcePropType;
  group?: string;
}

/**
 * Weeks played in THIS life, for a "survive N weeks" achievement.
 *
 * These read the raw `weeksLived` counter, which is ABSOLUTE and seeded from
 * the starting age (`computeWeeksLived` = `(age - 18) * 52`), so an age-20
 * character begins at 104 and an age-25 one at 364 — CLAUDE.md §4.2. "Survive
 * your first month (4 weeks)" and "Survive 10 weeks" were therefore already
 * complete on frame one for 7 of the 8 shipped scenario ages, and "Live for 100
 * weeks" was complete at birth for anyone starting at 20 or later. An
 * early-progression ladder that pays out before the player has done anything is
 * not a ladder; `weeksInThisLife` is the measurement the titles promise.
 *
 * The `goal` short-circuit is what makes this safe to change under existing
 * players. Completion is DERIVED (`achievementProgress` runs the closure on
 * live state); only the CLAIM is stored, in `claimedProgressAchievements`. So
 * a player who already collected the reward would otherwise see the achievement
 * drop back out of the "Completed" count in `AchievementsProgress`, and out of
 * `isAchievementEarned` — which feeds `getSatisfiedAchievementIds`, and through
 * it the perk unlocks and the prestige achievement snapshot. Returning the goal
 * for an id that is already in the per-life claim store keeps every recorded
 * claim honoured, and it cannot hand anything out: the claim button requires
 * `progress >= 1 && !claimed`, so a claimed achievement can never be claimed
 * twice (and the gem mint is separately one-shot per id across all lives via
 * `prestige.claimedAchievementIds`).
 *
 * Per-life is the right scope for the short-circuit because the achievements
 * system itself is per-life: `claimedProgressAchievements` is wiped by prestige
 * (`createResetGameState`), and `lifeStartWeek` is re-stamped at the same
 * moment, so a new life re-earns these against its own week count.
 *
 * A pre-v43 save has no `lifeStartWeek`, so `weeksInThisLife` falls back to the
 * absolute counter and those saves keep exactly the behaviour they have today.
 */
const weeksTowardGoal = (gs: GameState, achievementId: string, goal: number): number => {
  const claimed = gs?.claimedProgressAchievements;
  if (Array.isArray(claimed) && claimed.includes(achievementId)) return goal;
  return weeksInThisLife(gs);
};

/**
 * Prestige points PAID BY PRESTIGES, summed over the recorded history (see
 * `prestige_points_master`). Malformed records count 0, never NaN.
 */
const prestigePointsEarnedByPrestiging = (gs: GameState): number => {
  const history = gs?.prestige?.prestigeHistory;
  if (!Array.isArray(history)) return 0;
  let total = 0;
  for (const record of history) {
    const earned = Number(record?.prestigePointsEarned);
    if (Number.isFinite(earned) && earned > 0) total += earned;
  }
  return total;
};

/**
 * The vaccines a player can receive - the ids `ItemActionsContext` appends to
 * `gs.vaccinations` (its `flu_shot` / `pneumonia_vaccine` branch). Exported so
 * a test can pin it against the clinic's activity list.
 */
export const VACCINE_IDS = ['flu_shot', 'pneumonia_vaccine'] as const;

export const achievements: Achievement[] = [
  // ── Beginner Achievements ─────────────────────────────────────────────
  // Designed to fire in the first 10 weeks so new players get early dopamine hits.
  // Research shows 3-5 achievements in the first session dramatically reduces Day 1 churn.
  {
    id: 'beginner_first_gig',
    title: 'First Gig',
    description: 'Complete your first street job.',
    progressSpec: { kind: 'counter', current: gs => gs.streetJobsCompleted ?? 0, goal: 1 },
    goldReward: 10,
    group: 'beginner',
  },
  {
    id: 'beginner_triple_digits',
    title: 'Triple Digits',
    // EARNED this life, not the cash balance: a balance is satisfied by the
    // starting cash of most scenarios (and by a loan) before the first action.
    description: 'Earn $100 of your own.',
    progressSpec: { kind: 'counter', current: gs => earnedThisLife(gs), goal: 100 },
    goldReward: 5,
    group: 'beginner',
  },
  {
    id: 'beginner_hustler',
    title: 'Hustler',
    // EARNED this life, not the cash balance: a balance is satisfied by the
    // starting cash of most scenarios (and by a loan) before the first action.
    description: 'Earn $500 of your own.',
    progressSpec: { kind: 'counter', current: gs => earnedThisLife(gs), goal: 500 },
    goldReward: 10,
    group: 'beginner',
  },
  {
    id: 'beginner_four_figures',
    title: 'Four Figures',
    // EARNED this life, not the cash balance: a balance is satisfied by the
    // starting cash of most scenarios (and by a loan) before the first action.
    description: 'Earn $1,000 of your own.',
    progressSpec: { kind: 'counter', current: gs => earnedThisLife(gs), goal: 1_000 },
    goldReward: 15,
    group: 'beginner',
  },
  {
    id: 'beginner_five_k',
    title: 'Stacking Up',
    // EARNED this life, not the cash balance: Trust Fund Baby ($50,000) and
    // Real Estate Hustler ($5,000) start with the balance, which completed
    // this - and unlocked the Lucky Charm perk - before the first action.
    description: 'Earn $5,000 of your own.',
    progressSpec: { kind: 'counter', current: gs => earnedThisLife(gs), goal: 5_000 },
    goldReward: 20,
    group: 'beginner',
  },
  {
    id: 'beginner_social_life',
    title: 'Social Life',
    description: 'Make your first friend or connection.',
    // SOC-18: counts the people the player CHOSE. Every life is seeded with
    // Mom and Dad in `relationships`, so the raw length completed this on frame
    // one - the pre-ticked goal Program 11 removed from `ch2_make_friend`.
    progressSpec: { kind: 'counter', current: gs => chosenCompanyOf(gs).length, goal: 1 },
    goldReward: 10,
    group: 'beginner',
  },
  {
    id: 'beginner_connected',
    title: 'Connected',
    description: 'Buy your first smartphone.',
    progressSpec: {
      kind: 'boolean',
      // A life path that starts with a phone gets this one on frame one. That is
      // deliberate (review S1): there is no purchase record to tell a seeded phone
      // from a bought one, and refusing seeded phones made it unearnable on 8 of 15
      // paths and revoked it from saves that had not claimed it yet.
      met: gs => gs.items?.some((i: any) => i.owned && i.id === 'smartphone') ?? false,
    },
    goldReward: 10,
    group: 'beginner',
  },
  {
    id: 'beginner_survivor',
    title: 'Survivor',
    description: 'Survive your first month (4 weeks).',
    progressSpec: { kind: 'counter', current: gs => weeksTowardGoal(gs, 'beginner_survivor', 4), goal: 4 },
    goldReward: 5,
    group: 'beginner',
  },
  {
    id: 'beginner_getting_started',
    title: 'Getting Started',
    description: 'Survive 10 weeks.',
    progressSpec: { kind: 'counter', current: gs => weeksTowardGoal(gs, 'beginner_getting_started', 10), goal: 10 },
    goldReward: 10,
    group: 'beginner',
  },
  {
    id: 'beginner_grinder',
    title: 'Grinder',
    description: 'Complete 10 street jobs.',
    progressSpec: { kind: 'counter', current: gs => gs.streetJobsCompleted ?? 0, goal: 10 },
    goldReward: 15,
    group: 'beginner',
  },
  {
    id: 'wealth_1m',
    title: 'Seven Figures',
    description: 'Accumulate $1,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 1_000_000 },
    goldReward: 50,
    group: 'wealth',
  },
  {
    id: 'wealth_10m',
    title: 'Eight Figures',
    description: 'Accumulate $10,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 10_000_000 },
    goldReward: 100,
    group: 'wealth',
  },
  {
    id: 'wealth_100m',
    title: 'Nine Figures',
    description: 'Accumulate $100,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 100_000_000 },
    goldReward: 200,
    group: 'wealth',
  },
  {
    id: 'wealth_1b',
    title: 'Billionaire',
    description: 'Accumulate $1,000,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 1_000_000_000 },
    goldReward: 300,
    group: 'wealth',
  },
  {
    id: 'wealth_10b',
    title: 'Deca-Billionaire',
    description: 'Accumulate $10,000,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 10_000_000_000 },
    goldReward: 500,
    group: 'wealth',
  },
  {
    id: 'wealth_100b',
    title: 'Centibillionaire',
    description: 'Accumulate $100,000,000,000 in cash.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.money ?? 0, goal: 100_000_000_000 },
    goldReward: 1000,
    group: 'wealth',
  },
  {
    id: 'gold_hoarder',
    title: 'Gem Hoarder',
          description: 'Hold 100 gems at once.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.gems ?? 0, goal: 100 },
    goldReward: 100,
    group: 'gold',
  },
  {
    id: 'gold_collector',
    title: 'Gem Collector',
          description: 'Hold 500 gems at once.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.gems ?? 0, goal: 500 },
    goldReward: 250,
    group: 'gold',
  },
  {
    id: 'gold_magnate',
    title: 'Gem Magnate',
          description: 'Hold 1,000 gems at once.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.gems ?? 0, goal: 1_000 },
    goldReward: 500,
    group: 'gold',
  },
  {
    id: 'gold_tycoon',
    title: 'Gem Tycoon',
          description: 'Hold 5,000 gems at once.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.gems ?? 0, goal: 5_000 },
    goldReward: 1000,
    group: 'gold',
  },
  {
    id: 'gold_empire',
    title: 'Gem Empire',
          description: 'Hold 10,000 gems at once.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.gems ?? 0, goal: 10_000 },
    goldReward: 2000,
    group: 'gold',
  },
  {
    id: 'longevity_50',
    title: 'Midlife Milestone',
    description: 'Reach age 50.',
    progressSpec: { kind: 'counter', current: gs => getAge(gs), goal: 50 },
    goldReward: 20,
    group: 'longevity',
  },
  {
    id: 'longevity_75',
    title: 'Three Quarters',
    description: 'Reach age 75.',
    progressSpec: { kind: 'counter', current: gs => getAge(gs), goal: 75 },
    goldReward: 40,
    group: 'longevity',
  },
  {
    id: 'longevity_100',
    title: 'Centenarian',
    description: 'Reach age 100.',
    progressSpec: { kind: 'counter', current: gs => getAge(gs), goal: 100 },
    goldReward: 80,
    group: 'longevity',
  },
  {
    id: 'longevity_120',
    title: 'Legendary Life',
    description: 'Reach age 120.',
    progressSpec: { kind: 'counter', current: gs => getAge(gs), goal: 120 },
    goldReward: 120,
    group: 'longevity',
  },
  {
    id: 'longevity_150',
    title: 'Immortal',
    description: 'Reach age 150.',
    progressSpec: { kind: 'counter', current: gs => getAge(gs), goal: 150 },
    goldReward: 200,
    group: 'longevity',
  },
  {
    id: 'company_owner',
    title: 'Entrepreneur',
    description: 'Own 1 company.',
    progressSpec: { kind: 'counter', current: gs => gs.companies?.length ?? 0, goal: 1 },
    goldReward: 25,
    group: 'company',
  },
  {
    id: 'company_mogul',
    title: 'Business Mogul',
    description: 'Own 5 companies.',
    progressSpec: { kind: 'counter', current: gs => gs.companies?.length ?? 0, goal: 5 },
    goldReward: 75,
    group: 'company',
  },
  {
    id: 'company_magnate',
    title: 'Corporate Magnate',
    description: 'Own 10 companies.',
    progressSpec: { kind: 'counter', current: gs => gs.companies?.length ?? 0, goal: 10 },
    goldReward: 150,
    group: 'company',
  },
  {
    id: 'company_emperor',
    title: 'Company Emperor',
    /**
     * 15, not 20 — 20 was unreachable.
     *
     * PLAYER REPORT (BBQ, 2026-08-11): "There are achievements that state you
     * could own 10 or even 20. This is not feasible. Max right now is 5."
     *
     * He was right on both numbers. The hard ceiling is five company types ×
     * `MAX_PER_COMPANY_TYPE` (3) = **15**, so this promised 300 gold for
     * something the code forbids. And the 5 he measured is also correct: a
     * second company of any type is gated behind `feature:conglomerate`, which
     * needs one prestige — so before prestiging, five (one of each) IS the cap.
     *
     * Retargeted rather than raising `MAX_PER_COMPANY_TYPE` to 4. That cap is a
     * considered balance decision — `lib/business/subsidiaries.ts` explains that
     * three of each puts a player deep into the 11+ efficiency tier (70%) with a
     * third bank alone costing $12.5M. Moving it to satisfy an achievement would
     * be the tail wagging the dog. At 15 this is now a true capstone: the most
     * companies the game can hold.
     *
     * `companyGoalsAreReachable.test.ts` pins the relationship so the two cannot
     * drift apart again.
     */
    description: 'Own 15 companies - every type, maxed out.',
    progressSpec: { kind: 'counter', current: (gs: GameState): number => gs.companies?.length ?? 0, goal: 15 },
    goldReward: 300,
    group: 'company',
  },
  {
    id: 'workforce_builder',
    title: 'Workforce Builder',
    description: 'Hire 10 workers.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.companies?.reduce((sum: number, c: any) => sum + (c.employees || 0), 0) ?? 0,
      goal: 10,
    },
    goldReward: 25,
    group: 'workforce',
  },
  {
    id: 'workforce_leader',
    title: 'Workforce Leader',
    description: 'Hire 50 workers.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.companies?.reduce((sum: number, c: any) => sum + (c.employees || 0), 0) ?? 0,
      goal: 50,
    },
    goldReward: 100,
    group: 'workforce',
  },
  {
    id: 'workforce_tycoon',
    title: 'Workforce Tycoon',
    description: 'Hire 100 workers.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.companies?.reduce((sum: number, c: any) => sum + (c.employees || 0), 0) ?? 0,
      goal: 100,
    },
    goldReward: 250,
    group: 'workforce',
  },
  // Reputation is a 0-100 stat (`clampStatByKey`), so the old 500 / 1,000 /
  // 5,000 rungs could never be reached. The ladder now spans the real scale,
  // ids kept (they are save state: claims are stored by id), the hardest rung
  // still paying the most.
  {
    id: 'reputation_star',
    title: 'Reputation Star',
    description: 'Reach 60 reputation.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.reputation ?? 0, goal: 60 },
    goldReward: 25,
    group: 'reputation',
  },
  {
    id: 'reputation_icon',
    title: 'Reputation Icon',
    description: 'Reach 75 reputation.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.reputation ?? 0, goal: 75 },
    goldReward: 75,
    group: 'reputation',
  },
  {
    id: 'reputation_legend',
    title: 'Reputation Legend',
    description: 'Reach 90 reputation.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.reputation ?? 0, goal: 90 },
    goldReward: 150,
    group: 'reputation',
  },
  {
    id: 'reputation_mythic',
    title: 'Reputation Mythic',
    description: 'Reach 100 reputation - the top of the scale.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.reputation ?? 0, goal: 100 },
    goldReward: 300,
    group: 'reputation',
  },
  {
    id: 'fitness_champ',
    title: 'Fitness Champion',
    description: 'Reach 50 fitness.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.fitness ?? 0, goal: 50 },
    goldReward: 25,
    group: 'fitness',
  },
  {
    id: 'fitness_guru',
    title: 'Fitness Guru',
    description: 'Reach 75 fitness.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.fitness ?? 0, goal: 75 },
    goldReward: 50,
    group: 'fitness',
  },
  {
    id: 'fitness_deity',
    title: 'Fitness Deity',
    description: 'Reach 100 fitness.',
    progressSpec: { kind: 'counter', current: gs => gs.stats?.fitness ?? 0, goal: 100 },
    goldReward: 100,
    group: 'fitness',
  },
  {
    id: 'street_grinder',
    title: 'Street Grinder',
    description: 'Complete 100 street jobs.',
    progressSpec: { kind: 'counter', current: gs => gs.streetJobsCompleted ?? 0, goal: 100 },
    goldReward: 25,
    group: 'street',
  },
  {
    id: 'street_legend',
    title: 'Street Legend',
    description: 'Complete 1,000 street jobs.',
    progressSpec: { kind: 'counter', current: gs => gs.streetJobsCompleted ?? 0, goal: 1_000 },
    goldReward: 100,
    group: 'street',
  },
  {
    id: 'street_myth',
    title: 'Street Myth',
    description: 'Complete 5,000 street jobs.',
    progressSpec: { kind: 'counter', current: gs => gs.streetJobsCompleted ?? 0, goal: 5_000 },
    goldReward: 250,
    group: 'street',
  },
  {
    id: 'crypto_trader',
    title: 'Crypto Trader',
    description: 'Own $1,000,000 worth of cryptocurrency.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.cryptos?.reduce((t: number, c: any) => t + c.owned * c.price, 0) ?? 0,
      goal: 1_000_000,
    },
    goldReward: 50,
    group: 'crypto_value',
  },
  {
    id: 'crypto_millionaire',
    title: 'Crypto Millionaire',
    description: 'Own $10,000,000 worth of cryptocurrency.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.cryptos?.reduce((t: number, c: any) => t + c.owned * c.price, 0) ?? 0,
      goal: 10_000_000,
    },
    goldReward: 150,
    group: 'crypto_value',
  },
  {
    id: 'crypto_tycoon',
    title: 'Crypto Tycoon',
    description: 'Own $100,000,000 worth of cryptocurrency.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.cryptos?.reduce((t: number, c: any) => t + c.owned * c.price, 0) ?? 0,
      goal: 100_000_000,
    },
    goldReward: 300,
    group: 'crypto_value',
  },
  {
    id: 'crypto_portfolio',
    title: 'Crypto Portfolio',
    description: 'Own at least 5 different cryptocurrencies.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.cryptos?.filter((c: any) => c.owned > 0).length ?? 0,
      goal: 5,
    },
    goldReward: 100,
    group: 'crypto_portfolio',
  },
  {
    id: 'social_butterfly',
    title: 'Social Butterfly',
    description: 'Have 10 friends.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.relationships?.filter((r: any) => r.type === 'friend').length ?? 0,
      goal: 10,
    },
    goldReward: 25,
    group: 'social',
  },
  {
    id: 'social_celebrity',
    title: 'Social Celebrity',
    description: 'Have 25 friends.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.relationships?.filter((r: any) => r.type === 'friend').length ?? 0,
      goal: 25,
    },
    goldReward: 75,
    icon: socialIcon,
    group: 'social',
  },
  {
    id: 'get_married',
    title: 'Tied the Knot',
    description: 'Get married.',
    progressSpec: { kind: 'boolean', met: gs => !!gs.family?.spouse },
    goldReward: 20,
    group: 'family',
  },
  {
    id: 'first_child',
    title: 'Proud Parent',
    description: 'Have your first child.',
    progressSpec: {
      kind: 'boolean',
      met: gs => (gs.family?.children?.length ?? 0) > 0,
    },
    goldReward: 20,
    icon: familyIcon,
    group: 'family',
  },
  {
    id: 'family_builder',
    title: 'Family Builder',
    description: 'Have 3 children.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.family?.children?.length ?? gs.relationships?.filter((r: any) => r.type === 'child').length ?? 0,
      goal: 3,
    },
    goldReward: 50,
    group: 'family',
  },
  {
    id: 'family_empire',
    title: 'Family Empire',
    description: 'Have 10 children.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.family?.children?.length ?? gs.relationships?.filter((r: any) => r.type === 'child').length ?? 0,
      goal: 10,
    },
    goldReward: 200,
    icon: familyIcon,
    group: 'family',
  },
  {
    id: 'scholar',
    title: 'Scholar',
    description: 'Complete 5 educations.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.educations?.filter((e: any) => e.completed).length ?? 0,
      goal: 5,
    },
    goldReward: 50,
    group: 'education',
  },
  {
    id: 'academic',
    title: 'Academic',
    description: 'Complete 10 educations.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.educations?.filter((e: any) => e.completed).length ?? 0,
      goal: 10,
    },
    goldReward: 100,
    group: 'education',
  },
  {
    id: 'professor',
    title: 'Professor',
    // 11 programmes exist (`EDUCATION_PROGRAMS`); the old goal of 20 could
    // never be met. Every programme is the top of what exists.
    description: 'Complete every education program (11).',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.educations?.filter((e: any) => e.completed).length ?? 0,
      goal: 11,
    },
    goldReward: 200,
    group: 'education',
  },
  {
    id: 'collector_supreme',
    title: 'Collector Supreme',
    // The shop sells 8 items, so 50 and 100 were unreachable. 6 and all 8.
    description: 'Own 6 items.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.items?.filter((i: any) => i.owned).length ?? 0,
      goal: 6,
    },
    goldReward: 100,
    group: 'collector',
  },
  {
    id: 'collector_legend',
    title: 'Collector Legend',
    description: 'Own every item in the shop (8).',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.items?.filter((i: any) => i.owned).length ?? 0,
      goal: 8,
    },
    goldReward: 250,
    group: 'collector',
  },
  {
    id: 'real_estate_mogul',
    title: 'Real Estate Mogul',
    description: 'Own 5 properties.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.realEstate?.filter((r: any) => r.owned).length ?? 0,
      goal: 5,
    },
    goldReward: 100,
    group: 'real_estate',
  },
  {
    id: 'real_estate_tycoon',
    title: 'Real Estate Tycoon',
    description: 'Own 10 properties.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.realEstate?.filter((r: any) => r.owned).length ?? 0,
      goal: 10,
    },
    goldReward: 250,
    group: 'real_estate',
  },
  {
    id: 'luxury_life',
    title: 'Luxury Life',
    description: 'Build a luxury collection - own 3 collectibles or $25M in trophies.',
    progressSpec: { kind: 'boolean', met: gs => isLuxuryLifeComplete(gs.luxuryItems) },
    goldReward: 200,
    group: 'luxury',
  },
  {
    id: 'savings_million',
    title: 'Savings Millionaire',
    description: 'Have $1,000,000 in bank savings.',
    progressSpec: { kind: 'counter', current: gs => gs.bankSavings ?? 0, goal: 1_000_000 },
    goldReward: 50,
    group: 'savings',
  },
  {
    id: 'savings_billion',
    title: 'Savings Billionaire',
    description: 'Have $1,000,000,000 in bank savings.',
    progressSpec: { kind: 'counter', current: gs => gs.bankSavings ?? 0, goal: 1_000_000_000 },
    goldReward: 500,
    group: 'savings',
  },
  {
    id: 'joyful_life',
    title: 'Joyful Life',
    description: 'Maintain an average happiness of 80 throughout your life.',
    progressSpec: {
      kind: 'counter',
      current: gs => {
        // `totalHappiness` accumulates ONE happiness reading per week actually
        // played (`GameActionsContext`'s tick) and starts at 0 every life, so
        // the divisor has to be weeks played in this life. Dividing by the
        // absolute, age-seeded `weeksLived` diluted the average by the 364
        // weeks an age-25 character is "born" holding, putting an 80-average
        // out of reach for every scenario that does not start at 18 — the same
        // §4.2 defect as the survival goals above, pointing the other way.
        // No claim short-circuit is needed here: `weeksInThisLife` is never
        // larger than `weeksLived`, so this can only ever RAISE the value.
        const weeks = weeksInThisLife(gs);
        return weeks > 0 ? (gs.totalHappiness ?? 0) / weeks : 0;
      },
      goal: 80,
    },
    goldReward: 50,
    group: 'happiness',
  },
  {
    id: 'fun_crypto',
    title: 'Crypto Curious',
    description: 'Buy any amount of cryptocurrency.',
    progressSpec: { kind: 'boolean', met: gs => gs.cryptos?.some((c: any) => c.owned > 0) },
    goldReward: 5,
    group: 'fun_crypto',
  },
  {
    id: 'fun_all_nighter',
    title: 'All Nighter',
    description: 'Run out of energy completely.',
    progressSpec: { kind: 'boolean', met: gs => (gs.stats?.energy ?? 0) <= 0 },
    goldReward: 5,
    group: 'fun_all_nighter',
  },
  {
    id: 'crime_raid',
    title: 'Raid Survivor',
    description: 'Experience a police raid.',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.eventLog?.some((e: any) => e.id === 'police_raid'),
    },
    goldReward: 10,
    group: 'crime',
  },
  {
    id: 'crime_trial',
    title: 'Courtroom Drama',
    description: 'Participate in a court trial.',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.eventLog?.some((e: any) => e.id === 'court_trial'),
    },
    goldReward: 10,
    group: 'crime',
  },
  {
    id: 'escape_artist',
    title: 'Escape Artist',
    description: 'Successfully escape from jail.',
    progressSpec: { kind: 'boolean', met: gs => gs.escapedFromJail },
    goldReward: 50,
    group: 'crime',
  },

  // Prestige Achievements
  {
    id: 'prestige_first',
    title: 'First Prestige',
    description: 'Complete your first prestige reset.',
    progressSpec: { kind: 'boolean', met: gs => (gs.prestige?.totalPrestiges ?? 0) >= 1 },
    goldReward: 200,
    group: 'prestige',
  },
  {
    id: 'prestige_veteran',
    title: 'Prestige Veteran',
    description: 'Complete 5 prestige resets.',
    progressSpec: { kind: 'counter', current: gs => gs.prestige?.totalPrestiges ?? 0, goal: 5 },
    goldReward: 500,
    group: 'prestige',
  },
  {
    id: 'prestige_legend',
    title: 'Prestige Legend',
    description: 'Reach prestige level 10.',
    progressSpec: { kind: 'counter', current: gs => gs.prestige?.prestigeLevel ?? 0, goal: 10 },
    goldReward: 1000,
    group: 'prestige',
  },
  {
    id: 'prestige_generations',
    title: 'Generational Wealth',
    description: 'Complete prestige through 3 generations.',
    progressSpec: { kind: 'counter', current: gs => gs.prestige?.lifetimeStats?.generationsCompleted ?? 0, goal: 3 },
    goldReward: 750,
    group: 'prestige',
  },
  {
    // Retargeted 2026-10-17. It read `prestige.prestigePoints` - the UNSPENT
    // balance (buying a bonus deducts from it) - against 10,000, which the
    // threshold-anchored payout (`netWorthPrestigePoints`, 10,000 at the $10M
    // first-prestige threshold) now pays in ONE prestige, so a long-haul goal
    // completed on the first reset. It also punished spending: a player who
    // used the shop fell back below the line. It now counts points EARNED BY
    // PRESTIGING, summed over `prestigeHistory`, so spending never sets it
    // back. That record is capped at the last 50 prestiges, which can only
    // UNDER-count, never award early. Id kept: claims and art are keyed on it.
    id: 'prestige_points_master',
    title: 'Prestige Points Master',
    description: 'Earn 100,000 prestige points from prestiging, across all your lives.',
    progressSpec: { kind: 'counter', current: gs => prestigePointsEarnedByPrestiging(gs), goal: 100_000 },
    goldReward: 1500,
    group: 'prestige',
  },

  // Social Platform Achievements
  {
    id: 'social_dating_first_match',
    title: 'First Match',
    description: 'Get your first match on Spark.',
    progressSpec: { kind: 'counter', current: gs => gs.datingMatches?.length ?? 0, goal: 1 },
    goldReward: 10,
    group: 'social',
  },
  {
    id: 'social_dating_casanova',
    title: 'Casanova',
    description: 'Get 12 matches on Spark.',
    // Goal sized to one life's deck: see DATING_ACHIEVEMENT_GOALS_NOTE below.
    progressSpec: { kind: 'counter', current: gs => gs.datingMatches?.length ?? 0, goal: 12 },
    goldReward: 75,
    group: 'social',
  },
  {
    id: 'social_media_first_post',
    title: 'First Post',
    description: 'Create your first post on Pulse.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.totalPosts ?? 0, goal: 1 },
    goldReward: 5,
    group: 'social',
  },
  {
    id: 'social_media_influencer',
    title: 'Social Media Influencer',
    description: 'Reach 10,000 followers.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.followers ?? 0, goal: 10000 },
    goldReward: 150,
    group: 'social',
  },
  {
    id: 'social_media_celebrity',
    title: 'Social Media Celebrity',
    description: 'Reach 100,000 followers.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.followers ?? 0, goal: 100000 },
    goldReward: 300,
    group: 'social',
  },
  {
    id: 'social_media_viral',
    title: 'Viral Sensation',
    description: 'Create 5 viral posts.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.viralPosts ?? 0, goal: 5 },
    goldReward: 200,
    group: 'social',
  },
  {
    id: 'social_media_brand_deals',
    title: 'Brand Ambassador',
    description: 'Secure 10 brand partnerships.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.brandPartnerships ?? 0, goal: 10 },
    goldReward: 400,
    group: 'social',
  },
  {
    id: 'social_media_posts_milestone',
    title: 'Content Creator',
    description: 'Create 100 posts on Pulse.',
    progressSpec: { kind: 'counter', current: gs => gs.socialMedia?.totalPosts ?? 0, goal: 100 },
    goldReward: 100,
    group: 'social',
  },

  // Crime & Prison Achievements
  {
    id: 'crime_skill_master',
    title: 'Crime Master',
    description: 'Max out a crime skill to level 10.',
    progressSpec: { kind: 'boolean', met: gs => Object.values(gs.crimeSkills || {}).some((skill: any) => (skill as { level: number }).level >= 10) },
    goldReward: 150,
    group: 'crime',
  },
  {
    id: 'prison_survivor',
    title: 'Prison Survivor',
    description: 'Spend 10 weeks in prison.',
    progressSpec: { kind: 'counter', current: gs => gs.totalPrisonWeeks ?? 0, goal: 10 },
    goldReward: 50,
    group: 'crime',
  },
  {
    id: 'prison_reformed',
    title: 'Reformed',
    // The closure counts distinct activities in `weeklyJailActivities`, which
    // Next Week clears - so the goal is five different ones in one week.
    description: 'Do 5 different prison activities in one week.',
    progressSpec: { kind: 'boolean', met: gs => {
      const weeklyActivities = gs.weeklyJailActivities || {};
      const uniqueActivities = new Set(Object.keys(weeklyActivities));
      return uniqueActivities.size >= 5;
    }},
    goldReward: 100,
    group: 'crime',
  },

  // Milestone Achievements
  {
    id: 'milestone_100_weeks',
    title: 'Century',
    description: 'Live for 100 weeks.',
    progressSpec: { kind: 'counter', current: gs => weeksTowardGoal(gs, 'milestone_100_weeks', 100), goal: 100 },
    goldReward: 100,
    group: 'milestone',
  },
  {
    id: 'milestone_500_weeks',
    title: 'Half Millennium',
    description: 'Live for 500 weeks.',
    progressSpec: { kind: 'counter', current: gs => weeksTowardGoal(gs, 'milestone_500_weeks', 500), goal: 500 },
    goldReward: 500,
    group: 'milestone',
  },
  // ── Travel Achievements ──────────────────────────────────────────────
  {
    id: 'travel_passport',
    title: 'Passport Holder',
    description: 'Purchase a passport.',
    // `ownsPassport`: a market passport sets only the item, a Travel one the
    // flag. Reading the flag alone left a market buyer locked out for good.
    progressSpec: { kind: 'boolean', met: gs => ownsPassport(gs) },
    goldReward: 10,
    group: 'travel',
  },
  {
    id: 'travel_first_trip',
    title: 'First Voyage',
    description: 'Take your first trip.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.travel?.travelHistory?.length ?? 0,
      goal: 1,
    },
    goldReward: 15,
    group: 'travel',
  },
  {
    id: 'travel_explorer',
    title: 'World Explorer',
    description: 'Visit 10 unique destinations.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.travel?.visitedDestinations?.length ?? 0,
      goal: 10,
    },
    goldReward: 75,
    group: 'travel',
  },
  {
    id: 'travel_globetrotter',
    title: 'Globetrotter',
    // 17 destinations exist (`DESTINATIONS`); 25 could never be visited.
    description: 'Visit every destination (17).',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.travel?.visitedDestinations?.length ?? 0,
      goal: 17,
    },
    goldReward: 200,
    group: 'travel',
  },
  {
    id: 'travel_frequent_flyer',
    title: 'Frequent Flyer',
    description: 'Take 50 total trips.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.travel?.travelHistory?.length ?? 0,
      goal: 50,
    },
    goldReward: 300,
    group: 'travel',
  },

  // ── Health Achievements ─────────────────────────────────────────────
  {
    id: 'health_disease_survivor',
    title: 'Disease Survivor',
    description: 'Cure 3 diseases.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.diseaseHistory?.totalCured ?? gs.curedDiseases?.length ?? 0,
      goal: 3,
    },
    goldReward: 50,
    group: 'health',
  },
  {
    id: 'health_vaccinated',
    title: 'Fully Vaccinated',
    // Every vaccine the clinic offers. The goal was 5 while only two exist
    // (`flu_shot`, `pneumonia_vaccine`, deduped by id), so the bar stopped at
    // 2/5 forever. Derived, so adding a vaccine raises it.
    description: `Get all ${VACCINE_IDS.length} vaccinations.`,
    progressSpec: {
      kind: 'counter',
      current: gs => (gs.vaccinations ?? []).filter((id: string) => (VACCINE_IDS as readonly string[]).includes(id)).length,
      goal: VACCINE_IDS.length,
    },
    goldReward: 40,
    group: 'health',
  },
  {
    id: 'health_peak_condition',
    title: 'Peak Condition',
    description: 'Have health, fitness, and happiness all above 90.',
    progressSpec: {
      kind: 'boolean',
      met: gs =>
        (gs.stats?.health ?? 0) > 90 &&
        (gs.stats?.fitness ?? 0) > 90 &&
        (gs.stats?.happiness ?? 0) > 90,
    },
    goldReward: 75,
    group: 'health',
  },
  {
    id: 'health_near_death',
    title: 'Near Death',
    description: 'Survive at 0 health for 3 consecutive weeks.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.healthZeroWeeks ?? 0,
      goal: 3,
    },
    goldReward: 30,
    group: 'health',
  },
  {
    id: 'health_iron_will',
    title: 'Iron Will',
    description: 'Reach age 80 with health above 70.',
    progressSpec: {
      kind: 'boolean',
      met: gs => getAge(gs) >= 80 && (gs.stats?.health ?? 0) > 70,
    },
    goldReward: 100,
    group: 'health',
  },

  // ── Relationship Achievements ───────────────────────────────────────
  {
    id: 'relationship_soulmate',
    title: 'Soulmate',
    description: 'Max out relationship score with your spouse.',
    progressSpec: {
      kind: 'boolean',
      met: gs => {
        const spouse = gs.relationships?.find((r: any) => r.type === 'spouse');
        return !!spouse && (spouse.relationshipScore ?? 0) >= 100;
      },
    },
    goldReward: 75,
    group: 'relationship',
  },
  {
    id: 'relationship_big_family',
    title: 'Big Family',
    description: 'Have 5 children.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.family?.children?.length ?? gs.relationships?.filter((r: any) => r.type === 'child').length ?? 0,
      goal: 5,
    },
    goldReward: 75,
    group: 'relationship',
  },
  {
    id: 'relationship_cohabitation',
    title: 'Moving In Together',
    description: 'Move in with a partner.',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.relationships?.some((r: any) => r.livingTogether) ?? false,
    },
    goldReward: 20,
    group: 'relationship',
  },
  {
    id: 'relationship_serial_dater',
    title: 'Serial Dater',
    description: 'Get 20 dating matches.',
    // Goal sized to one life's deck: see DATING_ACHIEVEMENT_GOALS_NOTE below.
    progressSpec: {
      kind: 'counter',
      current: gs => gs.datingMatches?.length ?? 0,
      goal: 20,
    },
    goldReward: 100,
    group: 'relationship',
  },
  {
    id: 'relationship_social_network',
    title: 'Social Network',
    description: 'Form 25 total relationships in your lifetime.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.lifetimeStatistics?.totalRelationships ?? gs.relationships?.length ?? 0,
      goal: 25,
    },
    goldReward: 50,
    group: 'relationship',
  },

  // ── Crime Progression Achievements ──────────────────────────────────
  {
    id: 'crime_first_offense',
    title: 'First Offense',
    description: 'Serve your first week in jail.',
    progressSpec: {
      kind: 'boolean',
      met: gs => (gs.totalPrisonWeeks ?? 0) >= 1 || (gs.lifetimeStatistics?.totalJailTime ?? 0) >= 1,
    },
    goldReward: 10,
    group: 'crime',
  },
  {
    id: 'crime_most_wanted',
    title: 'Most Wanted',
    description: 'Reach wanted level 5.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.wantedLevel ?? 0,
      goal: 5,
    },
    goldReward: 75,
    group: 'crime',
  },
  {
    id: 'crime_kingpin',
    title: 'Crime Kingpin',
    description: 'Reach criminal level 10.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.criminalLevel ?? 0,
      goal: 10,
    },
    goldReward: 150,
    group: 'crime',
  },
  {
    id: 'crime_hacker_elite',
    title: 'Elite Hacker',
    description: 'Max out the hacking skill.',
    progressSpec: {
      kind: 'boolean',
      met: gs => (gs.crimeSkills?.hacking?.level ?? 0) >= 10,
    },
    goldReward: 100,
    group: 'crime',
  },
  {
    id: 'crime_life_of_crime',
    title: 'Life of Crime',
    description: 'Commit 50 crimes.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.lifetimeStatistics?.totalCrimesCommitted ?? 0,
      goal: 50,
    },
    goldReward: 100,
    group: 'crime',
  },

  // ── Career Milestone Achievements ───────────────────────────────────
  {
    id: 'career_first_job',
    title: 'First Paycheck',
    description: 'Get hired at your first job.',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.careers?.some((c: any) => c.accepted) ?? false,
    },
    goldReward: 10,
    group: 'career',
  },
  {
    id: 'career_promotion',
    title: 'Moving Up',
    description: 'Get promoted for the first time.',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.careers?.some((c: any) => c.accepted && (c.level ?? 0) >= 1) ?? false,
    },
    goldReward: 25,
    group: 'career',
  },
  {
    id: 'career_high_earner',
    title: 'High Earner',
    description: 'Earn a weekly salary of $10,000 or more.',
    progressSpec: {
      kind: 'boolean',
      met: gs => {
        const active = gs.careers?.find((c: any) => c.accepted);
        if (!active) return false;
        const salary = active.levels?.[active.level]?.salary ?? 0;
        return salary >= 10_000;
      },
    },
    goldReward: 75,
    group: 'career',
  },
  {
    id: 'career_workaholic',
    title: 'Workaholic',
    description: 'Work for 200 weeks.',
    progressSpec: {
      kind: 'counter',
      current: gs => gs.lifetimeStatistics?.totalWeeksWorked ?? 0,
      goal: 200,
    },
    goldReward: 100,
    group: 'career',
  },
  {
    id: 'career_top_performer',
    title: 'Top Performer',
    // `calculatePerformance` tops out at 80 (every stat at 100), so 100% was
    // unreachable by construction.
    description: 'Reach peak job performance (80%).',
    progressSpec: {
      kind: 'boolean',
      met: gs => gs.careers?.some((c: any) => c.accepted && (c.performance ?? 0) >= 80) ?? false,
    },
    goldReward: 50,
    group: 'career',
  },

  // Legacy achievements from lib/progress/achievements.ts - consolidated
  {
    id: 'first_million',
    title: 'First Million',
    description: 'Reach a net worth of $1,000,000.',
    progressSpec: { 
      kind: 'counter', 
      current: (gs: GameState) => {
        // Use netWorth function for accurate calculation
        try {
          return netWorth(gs);
        } catch {
          // Fallback calculation
          const money = gs.stats?.money ?? 0;
          const bank = gs.bankSavings ?? 0;
          return money + bank;
        }
      }, 
      goal: 1_000_000 
    },
    goldReward: 50,
    group: 'networth',
  },
  {
    id: 'debt_free',
    title: 'Debt Free',
    description: 'Have no outstanding debts after being in debt.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        const hasBeenInDebt = gs.progress?.hasBeenInDebt ?? false;
        const hasLoans = (gs.loans?.length || 0) > 0;
        // Card balances and arrears are debts too (`netWorth` counts both).
        const cards = Array.isArray(gs.banking?.creditCards) ? gs.banking.creditCards : [];
        const cardDebt = totalCreditCardDebt({ creditCards: cards });
        const overdue = Number(gs.overdueBalance) || 0;
        return hasBeenInDebt && !hasLoans && cardDebt <= 0 && overdue <= 0 && (gs.stats?.money ?? 0) >= 0;
      }
    },
    goldReward: 25,
    group: 'financial',
  },
  {
    id: 'healthy_lifestyle',
    title: 'Healthy Lifestyle',
    description: 'Maintain 90+ health for 10 consecutive weeks.',
    progressSpec: { 
      kind: 'counter', 
      current: (gs: GameState) => gs.healthWeeks ?? 0, 
      goal: 10 
    },
    goldReward: 30,
    group: 'health',
  },
  {
    id: 'social_star',
    title: 'Social Star',
    description: 'Maintain 10 relationships with affection over 70.',
    progressSpec: { 
      kind: 'counter', 
      current: (gs: GameState) => {
        return (gs.relationships || []).filter((r: any) => r.relationshipScore > 70).length;
      }, 
      goal: 10 
    },
    goldReward: 25,
    group: 'social',
  },
  {
    id: 'first_election',
    title: 'First Victory',
    description: 'Win your first election.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        return (gs.politics?.electionsWon || 0) >= 1;
      }
    },
    goldReward: 50,
    group: 'politics',
  },
  {
    id: 'mayor',
    title: 'Mayor',
    description: 'Become Mayor.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        // `politics.careerLevel` is the 1-based office RANK (0 Citizen,
        // 1 Council Member, 2 Mayor, 4 Governor, 6 President). These read
        // 1/3/5 - Council Member, State Representative, Senator - so each
        // unlocked one rung early. `highestOfficeHeld` keeps the office after
        // a lost re-election, resignation or retirement (LIFE-8).
        return highestOfficeHeld(gs) >= 2;
      }
    },
    goldReward: 75,
    group: 'politics',
  },
  {
    id: 'governor',
    title: 'Governor',
    description: 'Become Governor.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        return highestOfficeHeld(gs) >= 4;
      }
    },
    goldReward: 150,
    group: 'politics',
  },
  {
    id: 'president',
    title: 'President',
    description: 'Become President.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        return highestOfficeHeld(gs) >= 6;
      }
    },
    goldReward: 500,
    group: 'politics',
  },
  {
    id: 'policy_maker',
    title: 'Policy Maker',
    description: 'Enact 10 policies.',
    progressSpec: { 
      kind: 'counter', 
      current: (gs: GameState) => (gs.politics?.policiesEnacted || []).length,
      goal: 10
    },
    goldReward: 100,
    group: 'politics',
  },
  {
    id: 'popular_politician',
    title: 'Popular Politician',
    description: 'Reach 80%+ approval rating.',
    progressSpec: {
      kind: 'boolean',
      met: (gs: GameState) => (gs.politics?.approvalRating || 0) >= 80,
    },
    goldReward: 150,
    group: 'politics',
  },
  {
    id: 'election_champion',
    title: 'Election Champion',
    description: 'Win 5 elections.',
    progressSpec: { 
      kind: 'counter', 
      current: (gs: GameState) => (gs.politics?.electionsWon || 0),
      goal: 5
    },
    goldReward: 200,
    group: 'politics',
  },
  {
    id: 'political_influencer',
    title: 'Political Influencer',
    description: 'Reach 50% policy influence.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        return (gs.politics?.policyInfluence || 0) >= 50;
      }
    },
    goldReward: 100,
    group: 'politics',
  },
  {
    id: 'politician_legend',
    title: 'Political Legend',
    description: 'Reach the highest level in the politician career.',
    progressSpec: { 
      kind: 'boolean', 
      met: (gs: GameState) => {
        const career = (gs.careers || []).find((c: any) => c.id === 'political');
        return !!(career && career.level >= 5); // President level
      }
    },
    goldReward: 100,
    group: 'politics',
  },
  {
    id: 'celebrity_icon',
    title: 'Celebrity Icon',
    description: 'Reach the highest level in the celebrity career.',
    progressSpec: {
      kind: 'boolean',
      met: (gs: GameState) => {
        const career = (gs.careers || []).find((c: any) => c.id === 'celebrity');
        return !!(career && career.levels?.length && career.level >= career.levels.length - 1);
      }
    },
    goldReward: 100,
    group: 'career',
  },
  {
    id: 'athletic_champion',
    title: 'Athletic Champion',
    description: 'Reach the highest level in the athlete career.',
    progressSpec: {
      kind: 'boolean',
      met: (gs: GameState) => {
        const career = (gs.careers || []).find((c: any) => c.id === 'athlete');
        return !!(career && career.levels?.length && career.level >= career.levels.length - 1);
      }
    },
    goldReward: 100,
    group: 'career',
  },

  // ── Pulse Social Platform Achievements (v13+) ─────────────────────────
  // Triggered by progress on the Pulse in-game social media app.
  {
    id: 'pulse_first_viral_post',
    title: 'Going Viral',
    description: 'Have your first viral post on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.viralPosts ?? 0, goal: 1 },
    goldReward: 50,
    group: 'pulse',
  },
  {
    id: 'pulse_rising_star',
    title: 'Rising Star',
    description: 'Reach 1,000 followers on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.followers ?? 0, goal: 1_000 },
    goldReward: 25,
    group: 'pulse',
  },
  {
    id: 'pulse_popular',
    title: 'Popular',
    description: 'Reach 10,000 followers on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.followers ?? 0, goal: 10_000 },
    goldReward: 100,
    group: 'pulse',
  },
  {
    id: 'pulse_influencer',
    title: 'Influencer',
    description: 'Reach 100,000 followers on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.followers ?? 0, goal: 100_000 },
    goldReward: 250,
    group: 'pulse',
  },
  {
    id: 'pulse_celebrity',
    title: 'Celebrity',
    description: 'Reach 1,000,000 followers on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.followers ?? 0, goal: 1_000_000 },
    goldReward: 1000,
    group: 'pulse',
  },
  {
    id: 'pulse_scandal_survivor',
    title: 'Scandal Survivor',
    description: 'Survive your first scandal on Pulse.',
    progressSpec: {
      kind: 'counter',
      current: (gs: GameState) => gs.socialMedia?.lifetimeStats?.totalScandalsSurvived ?? 0,
      goal: 1,
    },
    goldReward: 75,
    group: 'pulse',
  },
  {
    id: 'pulse_unbreakable',
    title: 'Unbreakable',
    description: 'Survive 5 scandals on Pulse.',
    progressSpec: {
      kind: 'counter',
      current: (gs: GameState) => gs.socialMedia?.lifetimeStats?.totalScandalsSurvived ?? 0,
      goal: 5,
    },
    goldReward: 300,
    group: 'pulse',
  },
  {
    id: 'pulse_brand_ambassador',
    title: 'Pulse Partner',
    description: 'Complete 10 brand deals on Pulse.',
    progressSpec: {
      kind: 'counter',
      current: (gs: GameState) => gs.socialMedia?.lifetimeStats?.totalBrandDealsCompleted ?? 0,
      goal: 10,
    },
    goldReward: 200,
    group: 'pulse',
  },
  {
    id: 'pulse_verified_pro_member',
    title: 'Verified Pro',
    description: 'Subscribe to Pulse Verified Pro.',
    progressSpec: { kind: 'boolean', met: (gs: GameState) => gs.socialMedia?.verifiedPro?.active === true },
    goldReward: 50,
    group: 'pulse',
  },
  {
    id: 'pulse_live_streamer',
    title: 'Live Streamer',
    description: 'Complete 10 live streams on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.totalLiveStreams ?? 0, goal: 10 },
    goldReward: 150,
    group: 'pulse',
  },
  {
    id: 'pulse_viral_century',
    title: 'Viral Century',
    description: 'Have 100 viral posts on Pulse.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.socialMedia?.viralPosts ?? 0, goal: 100 },
    goldReward: 500,
    group: 'pulse',
  },

  // ── Spark Dating App Achievements (v15+) ─────────────────────────────
  // Triggered by progress on the Spark in-game dating app.
  //
  // DATING_ACHIEVEMENT_GOALS_NOTE (SOC-3, owner decision 2, swarm 3). Every
  // dating counter is per LIFE: `sparkApp` and `datingMatches` start empty in
  // each new life, and the deck shows each of the 52 `DATING_PROFILES` once
  // (25 female, 27 male), filtered by who the player is seeking. So one life
  // holds at most 25 swipes and 25 matches for a player seeking women, 27 for
  // one seeking men and 52 for a bisexual one; a Rewind now takes its swipe
  // and match back (SOC-2). The old goals (100 swipes, 50 and 250 matches, 25
  // and 50 unique matches) were out of reach or reachable only through the
  // Rewind farm. The goals are sized to the SMALLEST deck, 25 profiles, so
  // they are reachable whoever the player is seeking:
  // - swipes 20: 80% of that deck, leaving room for profiles reported away.
  // - Casanova 12 / Heartbreaker 15: about what a mid-profile player (match
  //   odds near 0.6) gets from liking the whole deck (expected 15).
  // - Serial Dater 20: needs odds near 0.8 or a few retries.
  // - Celebrity Dater 22: the top tier. Odds are capped at 0.95, where 22 of
  //   25 lands 97% of the time; at 0.85 about half the time, and a Rewind
  //   lets a missed like be tried again the next week.
  // `__tests__/achievements/datingAchievementGoals.test.ts` recomputes the
  // deck from the data and fails if a goal outgrows it. Ids and rewards are
  // unchanged, so claim records keep their meaning: a claimed id stays claimed.
  {
    id: 'spark_first_swipe',
    title: 'First Spark',
    description: 'Swipe on your first profile on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalSwipes ?? 0, goal: 1 },
    goldReward: 5,
    group: 'spark',
  },
  {
    id: 'spark_first_match',
    title: 'It\'s a Match',
    description: 'Get your first match on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalMatches ?? 0, goal: 1 },
    goldReward: 25,
    group: 'spark',
  },
  {
    id: 'spark_serial_swiper',
    title: 'Serial Swiper',
    description: 'Swipe on 20 profiles on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalSwipes ?? 0, goal: 20 },
    goldReward: 50,
    group: 'spark',
  },
  {
    id: 'spark_heartbreaker',
    title: 'Heartbreaker',
    description: 'Get 15 matches on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalMatches ?? 0, goal: 15 },
    goldReward: 150,
    group: 'spark',
  },
  {
    id: 'spark_super_liker',
    title: 'Super Liker',
    description: 'Use 10 super-likes on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalSuperLikes ?? 0, goal: 10 },
    goldReward: 75,
    group: 'spark',
  },
  {
    id: 'spark_catfish_exposed',
    title: 'Detective',
    description: 'Expose a catfish on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalCatfishExposed ?? 0, goal: 1 },
    goldReward: 100,
    group: 'spark',
  },
  {
    id: 'spark_plus_subscriber',
    title: 'Spark Plus',
    description: 'Subscribe to Spark Plus.',
    progressSpec: { kind: 'boolean', met: (gs: GameState) => (gs.sparkApp?.premium?.tier === 'plus' || gs.sparkApp?.premium?.tier === 'ultra') },
    goldReward: 50,
    group: 'spark',
  },
  {
    id: 'spark_ultra_subscriber',
    title: 'Spark Ultra',
    description: 'Subscribe to Spark Ultra.',
    progressSpec: { kind: 'boolean', met: (gs: GameState) => gs.sparkApp?.premium?.tier === 'ultra' },
    goldReward: 150,
    group: 'spark',
  },
  {
    id: 'spark_survivor',
    title: 'Kept the Peace',
    description: 'Survive a jealousy event on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalJealousyEvents ?? 0, goal: 1 },
    goldReward: 100,
    group: 'spark',
  },
  {
    id: 'spark_celebrity_dater',
    title: 'Celebrity Dater',
    description: 'Match with 22 people on Spark.',
    progressSpec: { kind: 'counter', current: (gs: GameState) => gs.sparkApp?.lifetimeStats?.totalMatches ?? 0, goal: 22 },
    goldReward: 500,
    group: 'spark',
  },

  // ── New-content achievements (v23) ────────────────────────────────────────
  // Give the systems added this cycle a progression payoff: Luxury & Collectibles,
  // Hobby/pursuit mastery, six-rung career ladders, Life Ambitions, Parenting
  // nurture/heir, and Retirement. Every predicate is null-safe against partial or
  // pre-feature saves (the optional stores default to empty), and gold rewards sit
  // in-band with the existing tiers. Gold is paid into stats.gems by
  // claimProgressAchievement (never money) — no mirror/cash-path exposure.

  // Luxury & Collectibles — beyond the existing `luxury_life` (3 items / $25M).
  {
    id: 'luxury_collector',
    title: 'Connoisseur',
    description: 'Own 5 luxury collectibles.',
    progressSpec: { kind: 'counter', current: gs => getOwnedLuxuryCount(gs.luxuryItems), goal: 5 },
    goldReward: 150,
    group: 'luxury',
  },
  {
    id: 'luxury_magnate',
    title: 'Trophy Cabinet',
    description: 'Build a luxury collection worth $100,000,000.',
    progressSpec: { kind: 'counter', current: gs => getTotalLuxuryValue(gs.luxuryItems), goal: 100_000_000 },
    goldReward: 300,
    group: 'luxury',
  },

  // Hobbies / pursuits mastery (Master tier = level ≥ 9 of 10).
  {
    id: 'hobby_master',
    title: 'Master of the Craft',
    description: 'Reach Master tier in any hobby.',
    progressSpec: {
      kind: 'boolean',
      met: gs => Object.values(gs.pursuits ?? {}).some((p: any) => (p?.level ?? 0) >= 9),
    },
    goldReward: 100,
    group: 'hobby',
  },
  {
    id: 'hobby_polymath',
    title: 'Renaissance Soul',
    description: 'Level up 5 different hobbies.',
    progressSpec: {
      kind: 'counter',
      current: gs => Object.values(gs.pursuits ?? {}).filter((p: any) => (p?.level ?? 0) >= 1).length,
      goal: 5,
    },
    goldReward: 75,
    group: 'hobby',
  },

  // Careers — reach the top rung of a six-level ladder.
  {
    id: 'career_summit',
    title: 'Corner Office',
    description: 'Reach the top rung of a six-level career ladder.',
    progressSpec: {
      kind: 'boolean',
      met: gs =>
        (gs.careers ?? []).some(
          (c: any) =>
            c?.accepted &&
            Array.isArray(c.levels) &&
            c.levels.length >= 6 &&
            (c.level ?? 0) >= c.levels.length - 1
        ),
    },
    goldReward: 100,
    group: 'career',
  },

  // Life Ambition — the durable "reward claimed" latch is the proof of fulfilment.
  {
    id: 'ambition_fulfilled',
    title: "Life's Work",
    description: 'Fulfill your chosen life ambition.',
    progressSpec: { kind: 'boolean', met: gs => gs.ambitionRewardClaimed === true },
    goldReward: 150,
    group: 'ambition',
  },

  // Parenting — nurture a child high, and produce a strong heir.
  {
    id: 'parenting_devoted',
    title: 'Devoted Parent',
    description: "Raise a child to 90+ in a nurture stat.",
    progressSpec: {
      kind: 'boolean',
      met: gs =>
        (gs.family?.children ?? []).some(
          (c: any) =>
            Math.max(
              c.intelligence ?? 50,
              c.health ?? 50,
              c.happiness ?? 50,
              c.discipline ?? 50
            ) >= 90
        ),
    },
    goldReward: 75,
    group: 'parenting',
  },
  {
    id: 'parenting_heir',
    title: 'Worthy Heir',
    description: 'Raise a strong, heir-eligible child (80+ overall nurture).',
    progressSpec: {
      kind: 'boolean',
      met: gs =>
        (gs.family?.children ?? []).some(
          (c: any) =>
            c.isHeirEligible !== false &&
            ((c.intelligence ?? 50) +
              (c.health ?? 50) +
              (c.happiness ?? 50) +
              (c.discipline ?? 50) +
              (c.relationshipScore ?? 50)) /
              5 >=
              80
        ),
    },
    goldReward: 150,
    group: 'parenting',
  },

  // Retirement / elder endgame.
  {
    id: 'retirement_retire',
    title: 'Freedom at Last',
    description: 'Retire from working life.',
    progressSpec: { kind: 'boolean', met: gs => gs.isRetired === true },
    goldReward: 50,
    group: 'retirement',
  },
  {
    id: 'retirement_nest_egg',
    title: 'Golden Years',
    description: 'Retire with a net worth of $10,000,000 or more.',
    progressSpec: {
      kind: 'boolean',
      met: gs => {
        if (gs.isRetired !== true) return false;
        try {
          return netWorth(gs) >= 10_000_000;
        } catch {
          return false;
        }
      },
    },
    goldReward: 150,
    group: 'retirement',
  },
  {
    id: 'financially_independent',
    title: 'Financially Independent',
    description: 'Earn more from your assets than your life costs to run.',
    progressSpec: {
      kind: 'boolean',
      met: (gs: GameState) => financialIndependence(gs).achieved,
    },
    // The moment the money axis is actually about, and until 2026-08-25 the
    // game computed it and marked it nowhere - `fireTracker` had one display
    // consumer and the age-45 retirement gate. Priced above Golden Years: that
    // one asks for a number, this one asks for a working machine.
    goldReward: 250,
    group: 'retirement',
  },
];

/**
 * Fraction of an achievement's goal the player has reached, 0..n.
 *
 * The single implementation of the rule. It was inlined in
 * `hooks/useAchievements.ts` and copied verbatim into
 * `hooks/useAchievements.test.ts`, so the test could only ever agree with
 * itself, and no non-React caller could ask the question at all — which is why
 * `checkScenarioWin` ended up reading a different, dead catalogue instead.
 * 2026-07-31 audit round 3.
 *
 * Values above 1 are meaningful (claim detection); callers cap for display.
 */
export function achievementProgress(gs: GameState, achievement: Achievement): number {
  if (achievement.progressSpec.kind === 'boolean') {
    return achievement.progressSpec.met(gs) ? 1 : 0;
  }
  const current = achievement.progressSpec.current(gs);
  const goal = achievement.progressSpec.goal;
  return goal > 0 ? Math.max(0, current / goal) : 0;
}

/** Whether the player has met this achievement's condition (claimed or not). */
export function isAchievementEarned(gs: GameState, achievementId: string): boolean {
  const achievement = achievements.find(a => a.id === achievementId);
  if (!achievement) return false;
  try {
    return achievementProgress(gs, achievement) >= 1;
  } catch {
    // A progressSpec closure reaching into a partial/legacy state must not take
    // down whatever asked — scenario scoring runs inside the prestige flow.
    return false;
  }
}
