/**
 * The tax year as the player counts it: 1 in the year their life began.
 *
 * Swarm 3 APP-11. `taxYearOf(weeksLived)` is absolute, and `weeksLived` is
 * seeded from the starting age (CLAUDE.md §4.2), so an age-20 character read
 * "Tax year 3" in their first week. The ledger's year BOUNDARY stays on the
 * absolute counter (`startsNewTaxYear`); this is the LABEL only, so the two
 * still roll over on the same week.
 */
import { taxYearOf } from './taxLedger';

export function lifeTaxYear(weeksLived: number, lifeStartWeek: number | undefined): number {
  const start = Number.isFinite(lifeStartWeek) ? (lifeStartWeek as number) : 0;
  // `lifeStartWeek` is the counter BEFORE the first played week, and an
  // age-seeded start (104, 364) sits on a year's last week, so the life's
  // first tax year is the one its first played week falls in.
  return Math.max(1, taxYearOf(weeksLived) - taxYearOf(start + 1) + 1);
}
