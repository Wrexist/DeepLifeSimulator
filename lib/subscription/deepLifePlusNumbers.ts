/**
 * The DeepLife+ numbers the paywall copy quotes, in a leaf module so that
 * `utils/iapConfig.ts` can interpolate them without importing
 * `lib/subscription/deepLifePlus.ts` (which imports iapConfig: a cycle).
 * Re-exported from `deepLifePlus.ts`, so every existing import still works.
 * Swarm 3 TXT-13: the copy hardcoded "250 gems" and "+25%" beside these.
 */

/** One-time gem grant applied when DeepLife+ benefits are first activated. */
export const DEEP_LIFE_PLUS_WELCOME_GEMS = 500;

/** Daily gem drop for DeepLife+ members — claimable once per real calendar day. */
export const DEEP_LIFE_PLUS_DAILY_GEMS = 250;

/**
 * Career-income boost for DeepLife+ members (1.25 = +25% weekly salary). Applied
 * in the weekly payday reducer (applyCareerSalaryAndPenalty) and advertised on
 * the paywall - keep the number and the "+25% career income" copy in sync.
 */
export const DEEP_LIFE_PLUS_INCOME_MULTIPLIER = 1.25;

/** "+25%": the boost as the percentage the copy prints. */
export const DEEP_LIFE_PLUS_INCOME_BOOST_PCT = Math.round((DEEP_LIFE_PLUS_INCOME_MULTIPLIER - 1) * 100);
