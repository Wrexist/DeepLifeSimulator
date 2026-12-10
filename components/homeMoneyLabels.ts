/**
 * The words Home puts beside its three money figures (Stage 0 task B).
 *
 * Home shows three numbers that measure three different things, and they can
 * legitimately disagree in sign in the same week:
 *
 *   Net worth            IdentityCard strip. `netWorth()` from
 *                        lib/progress/achievements: cash + savings + stocks,
 *                        crypto, property, companies, vehicles and luxury at
 *                        TODAY's value, minus loans and arrears. Moves with
 *                        market prices and depreciation.
 *   Projected cash       IdentityCard strip. `projectedIncome - expenses`, the
 *                        same model the tick pays and bills (after income tax),
 *                        for NEXT week. No luck/streak bonus, no Pulse
 *                        earnings, no price moves.
 *   Cash this week       LastWeekRecap. `weekResult.netChange`, the measured
 *                        change in `stats.money` across the week just played
 *                        (bonuses and post-recap cash movements included,
 *                        savings-goal transfers excluded). Wallet cash only.
 *
 * Cash can grow while net worth falls (a stock or crypto drop, a property
 * repricing, a car depreciating), and the projection differs from the
 * measured week by every bonus and event the projection cannot know. None of
 * that is a bug; it was simply unlabelled. One place for the words so the two
 * components cannot drift apart.
 */
export const NET_WORTH_SCOPE = 'incl. holdings';
export const PROJECTED_CASH_LABEL = 'Projected cash next week';
export const RECAP_CASH_LABEL = 'Cash this week';
export const RECAP_NET_WORTH_NOTE =
  'Net worth also counts savings, holdings and loans, so it can move the other way.';
