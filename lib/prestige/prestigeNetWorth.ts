import type { GameState } from '@/contexts/game/types';
import { netWorth } from '@/lib/progress/achievements';

/**
 * LATE-1: the net worth a prestige is measured on - what THIS life is worth,
 * without the family businesses it was handed at birth.
 *
 * Both prestige builders carry family-business companies whole into the next
 * life, and `netWorth` values a company at `weeklyIncome x 52`. So a dynasty
 * holding a $1M/week family bank started every new life at $52M - over the
 * threshold before a single week was played. Prestige could be tapped again at
 * week 0, eight times in a row, each tap paying the full points curve and the
 * "prestige within 3 weeks" achievements for a life nobody lived.
 *
 * What is left out is ONLY the inherited companies' value. Their loans still
 * count against the figure: excluding a business loan would let a player
 * borrow against the company, hold the cash, and read richer by the loan. The
 * cash an inherited business pays during the life is earned and counts as
 * usual, so the gate still opens - it just has to be reached by playing.
 *
 * Every screen that shows "net worth vs the prestige threshold" must read this
 * same function, or the button lights up for a prestige the model refuses.
 */
export function prestigeNetWorth(state: GameState): number {
  const inherited = inheritedFamilyBusinessIds(state);
  if (inherited.length === 0) return netWorth(state);
  const companies = Array.isArray(state.companies) ? state.companies : [];
  const value = netWorth({ ...state, companies: companies.filter((c) => !c || !inherited.includes(c.id)) });
  return Number.isFinite(value) ? value : 0;
}

/**
 * The family businesses this life was BORN holding, as opposed to ones it
 * founded or designated itself.
 *
 * Both builders strip `foundedWeek` from a carried company (`inheritedCompany`
 * in prestigeExecution - that week belongs to the old life's counter), while
 * every company founded in a life is stamped with one (`CompanyActions`, the
 * prestige starting company). So a family business whose company carries no
 * `foundedWeek` came in from an earlier life.
 *
 * A first life (generation 1, never prestiged) cannot have inherited anything,
 * which keeps a pre-v56 company (no stamp either) in a first life counted.
 */
export function inheritedFamilyBusinessIds(state: GameState): string[] {
  const hadEarlierLife =
    (state.generationNumber ?? 1) > 1 ||
    (state.prestige?.totalPrestiges ?? 0) > 0 ||
    (Array.isArray(state.previousLives) && state.previousLives.length > 0);
  if (!hadEarlierLife) return [];
  const familyIds = new Set(
    (Array.isArray(state.familyBusinesses) ? state.familyBusinesses : [])
      .map((fb) => fb?.companyId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
  if (familyIds.size === 0) return [];
  return (Array.isArray(state.companies) ? state.companies : [])
    .filter((c) => !!c && familyIds.has(c.id) && typeof c.foundedWeek !== 'number')
    .map((c) => c.id);
}
