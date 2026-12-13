/**
 * Weekly Themed Challenges
 *
 * Multi-objective challenges that rotate every 7 real-time days.
 * Each challenge has 4-6 objectives that must ALL be met simultaneously.
 * Progress is checked against absolute game state each week.
 *
 * Rotation is deterministic based on UTC week number — all players
 * see the same challenge at the same time.
 */
import { netWorth } from '@/lib/progress/achievements';
import { fnv1a32, mulberry32 } from '@/utils/seededRoll';
import type { Company, GameState } from '@/contexts/game/types';
import { livingPets } from '@/lib/pets/lifecycle';
import { chosenCompanyOf } from '@/lib/events/socialCircle';
import { earnedEducationCount } from '@/lib/progress/lifeChapters';

export interface WeeklyChallengeObjective {
 id: string;
 description: string;
 target: number;
 checkCurrent: (state: GameState) => number;
 /**
  * Can this objective still be met within `weeks` game weeks from `state`?
  * Absent = always feasible. Only hard gates declare one (an age, or a target
  * an order of magnitude beyond what the life holds), so the rotation stops
  * offering cards nobody can finish in their window (PLAY-8).
  */
 feasibleWithin?: (state: GameState, weeks: number) => boolean;
}

export interface WeeklyChallengeDefinition {
 id: string;
 name: string;
 description: string;
 emoji?: string;
 reward: number; // gems
 difficulty: 'normal' | 'hard' | 'extreme';
 objectives: WeeklyChallengeObjective[];
}

/**
 * Net worth, from the CANONICAL implementation (`lib/progress/achievements.ts`).
 *
 * This was a local copy summing cash + bank + stocks + realEstate only, so it
 * omitted crypto, mining, luxury, businesses and liabilities — the same figure
 * the prestige gate and the leaderboard read is `netWorth()`. A challenge
 * asking for "$1M net worth" was therefore asking for a different, larger
 * number than every other surface in the game showed the player. 2026-07-30
 * audit GP-2; the delegating wrapper it left behind is gone (M9) — objectives
 * call `netWorth` directly.
 */

/**
 * A hard age gate: reachable only if the character is that old by the end of
 * the window. "Reach age 60+" was offered to 20-year-olds with 4 weeks left.
 */
const reachesAgeWithin = (minAge: number) => (s: GameState, weeks: number): boolean =>
 Math.floor((s.date?.age ?? 18) + weeks / 52) >= minAge;

/**
 * How far a wealth target may sit above what the life is worth and still be a
 * challenge rather than a dead card (PLAY-8: $100K cash at $4.7K net worth).
 */
export const FEASIBLE_WEALTH_MULTIPLE = 10;

const wealthWithinReach = (target: number) => (s: GameState): boolean =>
 Math.max(0, netWorth(s)) * FEASIBLE_WEALTH_MULTIPLE >= target;

const followersWithinReach = (target: number) => (s: GameState): boolean =>
 Math.max(0, s.socialMedia?.followers ?? 0) * FEASIBLE_WEALTH_MULTIPLE >= target;

export const WEEKLY_CHALLENGES: WeeklyChallengeDefinition[] = [
 {
 id: 'wc_monopoly',
 name: 'The Monopoly Challenge',
 emoji: '',
 description: 'Build a real estate empire with a family.',
 reward: 200,
 difficulty: 'hard',
 objectives: [
 {
 id: 'own_3_properties',
 description: 'Own 3+ properties',
 target: 3,
 checkCurrent: (s) => (s.realEstate ?? []).filter((r: any) => r.owned).length,
 },
 {
 id: 'net_worth_500k',
 description: 'Have $500K+ net worth',
 target: 1,
 checkCurrent: (s) => (netWorth(s) >= 500_000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(500_000),
 },
 {
 id: 'married',
 description: 'Be married',
 target: 1,
 checkCurrent: (s) => (s.family?.spouse ? 1 : 0),
 },
 {
 id: 'reputation_50',
 description: 'Have 50+ reputation',
 target: 1,
 checkCurrent: (s) => ((s.stats?.reputation ?? 0) >= 50 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_scholar',
 name: 'The Scholar',
 emoji: '',
 description: 'Become the most educated person in town.',
 reward: 150,
 difficulty: 'normal',
 objectives: [
 {
 id: 'education_2',
 description: 'Graduate from 2 programmes in this life',
 target: 2,
 // Graduated on the tick only: a seeded, inherited or prestige-granted
 // degree is also `completed: true` and used to pay this leg (CEM-3).
 checkCurrent: (s) => earnedEducationCount(s),
 },
 {
 id: 'savings_10k',
 // Cash on hand (`stats.money`), like every other money objective here -
 // "in savings" pointed at the bank account this never read.
 description: 'Have $10K+ cash',
 target: 1,
 checkCurrent: (s) => ((s.stats?.money ?? 0) >= 10000 ? 1 : 0),
 },
 {
 id: 'reputation_40',
 description: 'Have 40+ reputation',
 target: 1,
 checkCurrent: (s) => ((s.stats?.reputation ?? 0) >= 40 ? 1 : 0),
 },
 {
 id: 'health_60',
 description: 'Maintain 60+ health',
 target: 1,
 checkCurrent: (s) => ((s.stats?.health ?? 0) >= 60 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_fitness_guru',
 name: 'Fitness Guru',
 emoji: '',
 description: 'Peak physical condition with a social following.',
 reward: 150,
 difficulty: 'normal',
 objectives: [
 {
 id: 'fitness_80',
 description: 'Have 80+ fitness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.fitness ?? 0) >= 80 ? 1 : 0),
 },
 {
 id: 'health_80',
 description: 'Have 80+ health',
 target: 1,
 checkCurrent: (s) => ((s.stats?.health ?? 0) >= 80 ? 1 : 0),
 },
 {
 id: 'happiness_70',
 description: 'Have 70+ happiness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.happiness ?? 0) >= 70 ? 1 : 0),
 },
 {
 id: 'followers_1k',
 description: 'Have 1K+ social followers',
 target: 1,
 checkCurrent: (s) => ((s.socialMedia?.followers ?? 0) >= 1000 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_social_butterfly',
 name: 'Social Butterfly',
 emoji: '',
 description: 'Be the most connected person in your city.',
 reward: 175,
 difficulty: 'normal',
 objectives: [
 {
 id: 'relationships_5',
 description: 'Have 5+ relationships',
 target: 5,
 // People the player chose: every life is seeded with Mom and Dad, which
 // made two of the five free on frame one (the SOC-18 / LIFE-19 pattern).
 checkCurrent: (s) => chosenCompanyOf(s).length,
 },
 {
 id: 'married',
 description: 'Be married',
 target: 1,
 checkCurrent: (s) => (s.family?.spouse ? 1 : 0),
 },
 {
 id: 'happiness_80',
 description: 'Have 80+ happiness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.happiness ?? 0) >= 80 ? 1 : 0),
 },
 {
 id: 'followers_5k',
 description: 'Have 5K+ social followers',
 target: 1,
 checkCurrent: (s) => ((s.socialMedia?.followers ?? 0) >= 5000 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_tycoon',
 name: 'Business Tycoon',
 emoji: '',
 description: 'Build a corporate empire.',
 reward: 250,
 difficulty: 'hard',
 objectives: [
 {
 id: 'company_2',
 description: 'Own 2+ companies',
 target: 2,
 // `Company` has no `owned` field — founding one just pushes it onto
 // `companies`, so `.filter(c => c.owned)` was always 0 and this 250-gem
 // challenge was mathematically impossible. GP-2.
 checkCurrent: (s) => (s.companies ?? []).length,
 },
 {
 id: 'net_worth_1m',
 description: 'Have $1M+ net worth',
 target: 1,
 checkCurrent: (s) => (netWorth(s) >= 1_000_000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(1_000_000),
 },
 {
 id: 'employees_10',
 description: 'Employ 10+ people total',
 target: 10,
 // `Company.employees` is a NUMBER (CompanyActions sets `employees: 0` and
 // increments it). Reading `.length` off a number yields undefined, so this
 // was always 0 — impossible. GP-2.
 // `Number.isFinite` + a floor of 0: a corrupted save carrying NaN or a
 // negative headcount would otherwise poison the whole sum (NaN >= 10 is
 // false forever) or let one company subtract another's staff.
 checkCurrent: (s) =>
 (s.companies ?? []).reduce(
 (sum: number, c: Company) =>
 sum + (Number.isFinite(c?.employees) ? Math.max(0, Math.floor(c.employees as number)) : 0),
 0
 ),
 },
 {
 id: 'reputation_60',
 description: 'Have 60+ reputation',
 target: 1,
 checkCurrent: (s) => ((s.stats?.reputation ?? 0) >= 60 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_balanced_life',
 name: 'Balanced Life',
 emoji: '',
 description: 'Perfect balance across all areas of life.',
 reward: 200,
 difficulty: 'hard',
 objectives: [
 {
 id: 'all_stats_60',
 description: 'All stats above 60',
 target: 1,
 checkCurrent: (s) =>
 (s.stats?.health ?? 0) >= 60 &&
 (s.stats?.happiness ?? 0) >= 60 &&
 (s.stats?.energy ?? 0) >= 60
 ? 1
 : 0,
 },
 {
 id: 'employed',
 description: 'Be employed',
 target: 1,
 checkCurrent: (s) => (s.currentJob ? 1 : 0),
 },
 {
 id: 'married',
 description: 'Be married',
 target: 1,
 checkCurrent: (s) => (s.family?.spouse ? 1 : 0),
 },
 {
 id: 'savings_50k',
 description: 'Have $50K+ cash',
 target: 1,
 checkCurrent: (s) => ((s.stats?.money ?? 0) >= 50000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(50_000),
 },
 {
 id: 'fitness_50',
 description: 'Have 50+ fitness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.fitness ?? 0) >= 50 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_investor',
 name: 'Wall Street Wolf',
 emoji: '',
 description: 'Dominate the financial markets.',
 reward: 200,
 difficulty: 'hard',
 objectives: [
 {
 id: 'stocks_5',
 description: 'Own 5+ different stocks',
 target: 5,
 checkCurrent: (s) => {
 const holdings = s.stocks?.holdings ?? [];
 return holdings.filter(st => (st.shares ?? 0) > 0).length;
 },
 },
 {
 id: 'net_worth_250k',
 description: 'Have $250K+ net worth',
 target: 1,
 checkCurrent: (s) => (netWorth(s) >= 250_000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(250_000),
 },
 {
 id: 'property_1',
 description: 'Own at least 1 property',
 target: 1,
 checkCurrent: (s) =>
 (s.realEstate ?? []).filter((r: any) => r.owned).length >= 1 ? 1 : 0,
 },
 ],
 },
 {
 id: 'wc_family_values',
 name: 'Family Values',
 emoji: '',
 description: 'Build the perfect family life.',
 reward: 175,
 difficulty: 'normal',
 objectives: [
 {
 id: 'married',
 description: 'Be married',
 target: 1,
 checkCurrent: (s) => (s.family?.spouse ? 1 : 0),
 },
 {
 id: 'children_2',
 description: 'Have 2+ children',
 target: 2,
 checkCurrent: (s) => (s.family?.children ?? []).length,
 },
 {
 id: 'property',
 description: 'Own a home',
 target: 1,
 checkCurrent: (s) =>
 (s.realEstate ?? []).filter((r: any) => r.owned).length >= 1 ? 1 : 0,
 },
 {
 id: 'happiness_75',
 description: 'Have 75+ happiness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.happiness ?? 0) >= 75 ? 1 : 0),
 },
 ],
 },
 {
 id: 'wc_survivor',
 name: 'The Survivor',
 emoji: '',
 description: 'Thrive despite impossible odds.',
 reward: 300,
 difficulty: 'extreme',
 objectives: [
 {
 id: 'age_60',
 description: 'Reach age 60+',
 target: 1,
 checkCurrent: (s) => (Math.floor(s.date?.age ?? 18) >= 60 ? 1 : 0),
 feasibleWithin: reachesAgeWithin(60),
 },
 {
 id: 'net_worth_100k',
 description: 'Have $100K+ net worth',
 target: 1,
 checkCurrent: (s) => (netWorth(s) >= 100_000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(100_000),
 },
 {
 id: 'all_stats_50',
 description: 'All stats above 50',
 target: 1,
 checkCurrent: (s) =>
 (s.stats?.health ?? 0) >= 50 &&
 (s.stats?.happiness ?? 0) >= 50 &&
 (s.stats?.energy ?? 0) >= 50
 ? 1
 : 0,
 },
 {
 id: 'achievements_10',
 description: 'Unlock 10+ achievements',
 target: 10,
 // `achievements[].completed` is the DEPRECATED store — the repo already
 // documents that it is never set in normal play (see prestigeExecution.ts
 // and achievementPointFarming.test.ts). The live store is
 // `claimedProgressAchievements`. GP-2.
 checkCurrent: (s) => (s.claimedProgressAchievements ?? []).length,
 },
 ],
 },
 {
 id: 'wc_influencer',
 name: 'Influencer Life',
 emoji: '',
 description: 'Become the ultimate social media star.',
 reward: 200,
 difficulty: 'hard',
 objectives: [
 {
 id: 'followers_50k',
 description: 'Have 50K+ social followers',
 target: 1,
 checkCurrent: (s) => ((s.socialMedia?.followers ?? 0) >= 50000 ? 1 : 0),
 feasibleWithin: followersWithinReach(50_000),
 },
 {
 id: 'posts_20',
 description: 'Make 20+ social posts',
 target: 20,
 checkCurrent: (s) => s.socialMedia?.totalPosts ?? 0,
 },
 {
 id: 'reputation_70',
 description: 'Have 70+ reputation',
 target: 1,
 checkCurrent: (s) => ((s.stats?.reputation ?? 0) >= 70 ? 1 : 0),
 },
 {
 id: 'money_100k',
 description: 'Have $100K+ cash',
 target: 1,
 checkCurrent: (s) => ((s.stats?.money ?? 0) >= 100000 ? 1 : 0),
 feasibleWithin: wealthWithinReach(100_000),
 },
 ],
 },
 {
 id: 'wc_pet_lover',
 name: 'Pet Paradise',
 emoji: '',
 description: 'Build the happiest pet family.',
 reward: 125,
 difficulty: 'normal',
 objectives: [
 {
 id: 'pets_2',
 description: 'Own 2+ pets',
 target: 2,
 // Living pets: a pet that died stays in the roster for the memorial.
 checkCurrent: (s) => livingPets(s.pets).length,
 },
 {
 id: 'happiness_80',
 description: 'Have 80+ happiness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.happiness ?? 0) >= 80 ? 1 : 0),
 },
 {
 id: 'home',
 description: 'Own a home',
 target: 1,
 checkCurrent: (s) =>
 (s.realEstate ?? []).filter((r: any) => r.owned).length >= 1 ? 1 : 0,
 },
 ],
 },
 {
 id: 'wc_globe_trotter',
 name: 'Globe Trotter',
 emoji: '',
 description: 'See the world and build wealth.',
 reward: 175,
 difficulty: 'normal',
 objectives: [
 {
 id: 'countries_3',
 description: 'Visit 3+ countries',
 target: 3,
 checkCurrent: (s) => s.travel?.visitedDestinations?.length ?? 0,
 },
 {
 id: 'money_25k',
 description: 'Have $25K+ cash',
 target: 1,
 checkCurrent: (s) => ((s.stats?.money ?? 0) >= 25000 ? 1 : 0),
 },
 {
 id: 'happiness_70',
 description: 'Have 70+ happiness',
 target: 1,
 checkCurrent: (s) => ((s.stats?.happiness ?? 0) >= 70 ? 1 : 0),
 },
 ],
 },
];

export function getWeeklyChallengeDefinition(
 challengeId: string
): WeeklyChallengeDefinition | undefined {
 return WEEKLY_CHALLENGES.find((c) => c.id === challengeId);
}

/**
 * Evaluate progress for all objectives in a challenge.
 */
export function evaluateChallengeProgress(
 challengeId: string,
 state: GameState
): { id: string; description: string; target: number; current: number; completed: boolean }[] {
 const def = getWeeklyChallengeDefinition(challengeId);
 if (!def) return [];

 return def.objectives.map((obj) => {
 const current = obj.checkCurrent(state);
 return {
 id: obj.id,
 description: obj.description,
 target: obj.target,
 current,
 completed: current >= obj.target,
 };
 });
}

/**
 * Can every objective not yet met still be met within one rotation window?
 * Objectives without a `feasibleWithin` gate always can (PLAY-8).
 */
export function isChallengeFeasible(challengeId: string, state: GameState): boolean {
 const def = getWeeklyChallengeDefinition(challengeId);
 if (!def) return false;
 return def.objectives.every(
  (obj) => obj.checkCurrent(state) >= obj.target || !obj.feasibleWithin || obj.feasibleWithin(state, ROTATION_GAME_WEEKS),
 );
}

/**
 * Check if all objectives in a challenge are completed.
 */
export function isChallengeComplete(challengeId: string, state: GameState): boolean {
 const progress = evaluateChallengeProgress(challengeId, state);
 return progress.length > 0 && progress.every((p) => p.completed);
}

/**
 * Number of game weeks (weeksLived) a challenge instance lasts before rotating.
 * One game "month" (week cycles 1–4 within a month). A challenge persists across
 * the month so the player has multiple ticks to complete it, and the gem reward
 * can be earned at most once per rotation.
 */
/** Game weeks a challenge stays live before it rotates. */
export const ROTATION_GAME_WEEKS = 4;

/**
 * ANTI-EXPLOIT: select the challenge by absolute game week (weeksLived), not
 * wall-clock. Wall-clock selection let a player scrub their device clock to
 * force rotation → re-claim the gem reward indefinitely. Game-time selection
 * ties the reward to genuine play (advancing weeks costs energy/money/ageing).
 */
/**
 * Per-life rotation ORDER: a seeded permutation of the challenge indices.
 *
 * The unsalted rotation was `floor(w/4) % 12` over catalogue order - the
 * same 12 challenges in the same sequence for every player and every life,
 * repeating verbatim every 48 game weeks (the same fixed-schedule class as
 * the old lucky-bonus and cliffhanger rolls). Salting by life keeps the
 * rotation fully deterministic WITHIN a life (anti-clock-scrub property
 * preserved: still keyed on weeksLived) while a new life meets the pool in a
 * new order. An empty salt returns catalogue order unchanged, which is what
 * the reachability tests pin and what legacy callers get.
 */
export function rotationOrder(lifeSalt: string): number[] {
 const order = WEEKLY_CHALLENGES.map((_, i) => i);
 if (!lifeSalt) return order;
 const rand = mulberry32(fnv1a32(`challenge-rotation:${lifeSalt}`));
 for (let i = order.length - 1; i > 0; i--) {
 const j = Math.floor(rand() * (i + 1));
 [order[i], order[j]] = [order[j], order[i]];
 }
 return order;
}

export function getWeeklyChallengeIdForWeek(weeksLived: number, lifeSalt: string = ''): string {
 const w = typeof weeksLived === 'number' && isFinite(weeksLived) && weeksLived >= 0 ? Math.floor(weeksLived) : 0;
 // REACHABILITY FIX: index by ROTATION COUNT, not raw week. Rotation only
 // advances every ROTATION_GAME_WEEKS (4) weeks (see needsRotation), so a raw
 // `w % 12` index only ever landed on the residues hit at rotation boundaries —
 // gcd(4,12)=4 means just 3 of the 12 challenges ({1,5,9} from week 1) were ever
 // selectable. Dividing by the rotation length first makes each rotation advance
 // the index by exactly 1, cycling through all 12 challenges over 48 game weeks.
 const order = rotationOrder(lifeSalt);
 const index = order[Math.floor(w / ROTATION_GAME_WEEKS) % order.length];
 return WEEKLY_CHALLENGES[index].id;
}

/**
 * Initialize or rotate the weekly challenge.
 *
 * ANTI-EXPLOIT: rotation is gated on weeksLived, not Date.now(). A device-clock
 * change can no longer force a fresh, instantly-complete challenge with
 * `rewardClaimed: false` to mint gems on demand.
 */
export function getOrRotateWeeklyChallenge(
 state: GameState
): GameState['weeklyChallenge'] {
 const now = Date.now();
 const weeksLived = typeof state.weeksLived === 'number' && isFinite(state.weeksLived) ? Math.floor(state.weeksLived) : 0;
 const existing = state.weeklyChallenge;

 // If existing challenge hasn't expired (within ROTATION_GAME_WEEKS game weeks
 // of startedWeek), keep it. Legacy challenges without startedWeek are adopted
 // at the current week rather than force-rotated.
 if (existing && !needsRotation(existing, weeksLived)) {
 return existing.startedWeek === undefined ? { ...existing, startedWeek: weeksLived } : existing;
 }

 // New challenge needed.
 //
 // Prefer one the player has NOT already satisfied. The scheduled challenge is
 // the starting point; if an established player already meets every objective
 // (a 40-week veteran satisfies "reach $10,000" the moment it appears), walk
 // the rotation for one that is still a challenge.
 //
 // The alternative — minting the scheduled one pre-claimed — is what this
 // started as, and it lies to the player: `WeeklyChallengeCard` reads
 // `rewardClaimed` and renders "Reward collected" for gems that were never
 // paid. Minting `rewardClaimed: false` is worse still: every 4-week rotation
 // would hand an established player 125-300 gems for taking no action at all,
 // a passive premium-currency faucet worth roughly 1,000-1,400 gems a year.
 // 2026-07-30 audit GP-11 and the review of it.
 // Per-life rotation order (see rotationOrder): a new life meets the pool in
 // a new sequence instead of the catalogue order every dynasty shares.
 const lifeSalt = `${state.lineageId || ''}:${state.generationNumber || 1}`;
 const scheduledIndex = WEEKLY_CHALLENGES.findIndex(
 (c) => c.id === getWeeklyChallengeIdForWeek(weeksLived, lifeSalt),
 );
 const startIndex = scheduledIndex >= 0 ? scheduledIndex : 0;

 // The walk also skips challenges that cannot be finished in the window
 // (PLAY-8): "Reach age 60+" for a 20-year-old, $100K cash at $4.7K. Order of
 // preference: still open AND feasible > still open (only if nothing open is
 // feasible) > everything already met (the pre-claimed case below).
 let challengeId = WEEKLY_CHALLENGES[startIndex].id;
 let progressResult = evaluateChallengeProgress(challengeId, state);
 let allAlreadyMet = progressResult.length > 0 && progressResult.every((p) => p.completed);
 let openFallback: { id: string; progress: ReturnType<typeof evaluateChallengeProgress> } | null = null;
 let found = !allAlreadyMet && isChallengeFeasible(challengeId, state);
 if (!allAlreadyMet && !found) openFallback = { id: challengeId, progress: progressResult };

 for (let step = 1; !found && step < WEEKLY_CHALLENGES.length; step++) {
 const candidateId = WEEKLY_CHALLENGES[(startIndex + step) % WEEKLY_CHALLENGES.length].id;
 const candidateProgress = evaluateChallengeProgress(candidateId, state);
 if (candidateProgress.length === 0) continue;
 const candidateMet = candidateProgress.every((p) => p.completed);
 if (!candidateMet && isChallengeFeasible(candidateId, state)) {
 challengeId = candidateId;
 progressResult = candidateProgress;
 allAlreadyMet = false;
 found = true;
 } else if (!candidateMet) {
 openFallback = openFallback ?? { id: candidateId, progress: candidateProgress };
 } else if (allAlreadyMet) {
 // Nothing open seen yet: track the walk as before, so a player who has
 // outgrown the whole pool still lands where the old walk landed.
 challengeId = candidateId;
 progressResult = candidateProgress;
 }
 }
 if (!found && openFallback) {
 challengeId = openFallback.id;
 progressResult = openFallback.progress;
 allAlreadyMet = false;
 }

 const def = getWeeklyChallengeDefinition(challengeId);
 if (!def) return undefined;

 return {
 challengeId,
 startedAt: now,
 startedWeek: weeksLived,
 progress: progressResult.map((p) => ({
 objectiveId: p.id,
 current: p.current,
 target: p.target,
 met: p.completed,
 })),
 completed: allAlreadyMet,
 // Only reachable when the player has outgrown EVERY challenge in the
 // rotation. Pre-claimed so the loop above cannot pay out for no action;
 // the card renders this case as "Already complete", not as a reward
 // collected, because nothing was paid.
 rewardClaimed: allAlreadyMet,
 };
}

function needsRotation(
 challenge: NonNullable<GameState['weeklyChallenge']>,
 currentWeeksLived: number
): boolean {
 // Legacy challenge missing startedWeek: don't force-rotate (adopt instead).
 if (typeof challenge.startedWeek !== 'number' || !isFinite(challenge.startedWeek)) return false;
 return currentWeeksLived - challenge.startedWeek >= ROTATION_GAME_WEEKS;
}
