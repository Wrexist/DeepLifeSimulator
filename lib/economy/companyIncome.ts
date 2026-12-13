/**
 * The per-company income chain: what ONE company pays its owner each week,
 * before the net-worth soft cap. Moved out of `passiveIncome.ts` (which
 * re-exports everything here) so `netWorth` in `lib/progress/achievements.ts`
 * can value a company on the figure it is actually paid (ECO-6, swarm 3)
 * without an import cycle: `passiveIncome` imports `netWorth`.
 *
 * This module must not import `passiveIncome` or `achievements`.
 */
import type { GameState } from '@/contexts/game/types';
import { companyIncomeFactors } from '@/lib/business/hustleLogic';
import { getCombinedPerkEffects } from '@/lib/politics/perks';
import { calculateGovernmentContractBonus } from '@/lib/politics/governmentContracts';
import { familyBrandIncomeMultiplier, findFamilyBusiness, legacyGenerationIncomeMultiplier } from '@/lib/business/familyBusinessEffects';
import { companyOwnerShare } from '@/lib/business/ownership';

/**
 * Per-company weekly-income ceiling (PLAYER REPORT BBQ, 2026-08-21 — see the
 * call site in `calcWeeklyPassiveIncome` for the full story). The old GLOBAL
 * $200k/week pool across ALL companies became a per-company ceiling that grows
 * with that company's own headcount: $5,000 of extra ceiling per employee.
 *
 * Exported so the Hustle/company UI can show the SAME ceiling the payout
 * honors instead of a second hardcoded number.
 */
export const COMPANY_INCOME_CAP_BASE = 200_000;
export const COMPANY_INCOME_CAP_PER_EMPLOYEE = 5_000;

export function companyIncomeCap(company: { employees?: number } | null | undefined): number {
  const employees =
    typeof company?.employees === 'number' && isFinite(company.employees) && company.employees > 0
      ? Math.floor(company.employees)
      : 0;
  return COMPANY_INCOME_CAP_BASE + employees * COMPANY_INCOME_CAP_PER_EMPLOYEE;
}

/**
 * Management efficiency for a portfolio of `companyCount` companies.
 *
 * Managing multiple companies gets harder, not easier: 1-3 companies pay 100%,
 * 4-6 pay 90%, 7-10 pay 80%, 11+ pay 70%.
 */
export function companyCountEfficiency(companyCount: number | undefined | null): number {
  const count =
    typeof companyCount === 'number' && Number.isFinite(companyCount) && companyCount > 0
      ? companyCount
      : 0;
  if (count > 10) return 0.7;
  if (count > 6) return 0.8;
  if (count > 3) return 0.9;
  return 1.0;
}

type CompanyLike = NonNullable<GameState['companies']>[number];

/**
 * What ONE company contributes to the weekly paycheck, before the portfolio-wide
 * its own `companyIncomeCap` and the net-worth soft cap.
 *
 * The full chain, in the order the tick applies it: stored `weeklyIncome` →
 * family brand → legacy generations → political business perk → government
 * contracts → the Hustle overlay's brand/share/hire multiplier → the
 * portfolio-size efficiency penalty.
 *
 * Pass `efficiencyMultiplier = 1` to get the company's own contribution with the
 * portfolio penalty left off (what a single company card should show).
 */
export function companyWeeklyIncomeFor(
  state: GameState,
  company: CompanyLike | null | undefined,
  efficiencyMultiplier: number = 1,
): number {
  if (!company) return 0;

  // CRITICAL: Validate weeklyIncome before calculation
  let weeklyIncome =
    typeof company.weeklyIncome === 'number' && isFinite(company.weeklyIncome) && company.weeklyIncome >= 0
      ? company.weeklyIncome
      : 0;

  /**
   * C-2: a family business's Brand lifts its weekly income. Applied FIRST,
   * before the political and contract bonuses below, so those keep compounding
   * on top exactly as they did — brand scales the business, it does not reorder
   * the existing stack.
   *
   * Neutral at brand 0, which is what `createFamilyBusiness` seeds, so no
   * existing save's income moves until the player spends on marketing.
   * Companies that are not family businesses are untouched.
   */
  const familyMeters = findFamilyBusiness(state.familyBusinesses, company.id);
  if (familyMeters && weeklyIncome > 0) {
    weeklyIncome = Math.round(weeklyIncome * familyBrandIncomeMultiplier(familyMeters.brandValue));

    /*
     * The `legacy_business` prestige bonus, applied on top of brand rather than
     * instead of it. Scales with `generationsHeld`, which the heir flow already
     * increments and which nothing else consumed.
     *
     * Neutral (1.0) for every player who does not own the bonus, and neutral at
     * generation 0 even for those who do, so no existing save's income moves on
     * upgrade. See lib/business/familyBusinessEffects.ts.
     */
    const held = (state.familyBusinesses || [])
      .find((fb) => fb && fb.companyId === company.id)?.generationsHeld;
    const legacyMult = legacyGenerationIncomeMultiplier(held, state.prestige?.unlockedBonuses);
    if (legacyMult !== 1) {
      weeklyIncome = Math.round(weeklyIncome * legacyMult);
    }
  }

  // Apply political perks (business income bonus)
  if (state.politics && state.politics.careerLevel > 0) {
    try {
      const perkEffects = getCombinedPerkEffects(state.politics.careerLevel);
      const businessIncomeBonus =
        typeof perkEffects?.businessIncomeBonus === 'number'
        && isFinite(perkEffects.businessIncomeBonus)
        && perkEffects.businessIncomeBonus > 0
          ? perkEffects.businessIncomeBonus
          : 0;
      if (businessIncomeBonus > 0 && weeklyIncome > 0) {
        const bonus = Math.round(weeklyIncome * (businessIncomeBonus / 100));
        if (isFinite(bonus) && bonus > 0) {
          weeklyIncome += bonus;
        }
      }
    } catch {
      // Skip perk bonus if calculation fails
    }
  }

  // Add government contract bonus
  try {
    const contractBonus = calculateGovernmentContractBonus(state, company.id);
    if (typeof contractBonus === 'number' && isFinite(contractBonus) && contractBonus > 0) {
      weeklyIncome += contractBonus;
    }
  } catch {
    // Skip contract bonus if calculation fails
  }

  // Brand & market share (Hustle overlay) now affect revenue: strong brand
  // (>50) and market share lift income, weak brand drags it. Named-hire roster
  // performance adds a bounded ±8% nudge (star hires lift income, a demoralized
  // roster drags it) so hiring quality/retention finally matter.
  // factor = 1 + (brand - 50)/200 + marketShare%/200 + hirePerf, clamped to
  // [0.75, 1.6] — the COMBINED multiplier stays within the existing cap.
  // Older saves without a hustleApp overlay get a neutral 1.0.
  try {
    // The arithmetic lives in `companyIncomeFactors` so the Hustle UI can show
    // the SAME number the player is paid.
    const overlay = state.hustleApp?.companies?.[company.id];
    if (overlay) {
      const { multiplier } = companyIncomeFactors(overlay);
      if (isFinite(multiplier) && multiplier > 0) {
        weeklyIncome = Math.round(weeklyIncome * multiplier);
      }
    }
  } catch {
    // Neutral on any overlay read failure — never zero company income.
  }

  // CRITICAL: Validate efficiencyMultiplier before applying
  const safeEfficiencyMultiplier =
    isFinite(efficiencyMultiplier) && efficiencyMultiplier > 0 ? efficiencyMultiplier : 1;
  weeklyIncome = Math.round(weeklyIncome * safeEfficiencyMultiplier);

  // The ceiling, per company and scaled by its own payroll. A shared pool
  // punished exactly the play the game asks for (more companies, deeper
  // expenses, real taxes); headcount is bought with money and paid every week,
  // so it is an honest measure of how big the operation actually is. A starter
  // business still tops out at the old $200k/week.
  weeklyIncome = Math.min(weeklyIncome, companyIncomeCap(company));

  // A public company pays its owner only the owner's share (exploit sweep,
  // 2026-10-19). `ipo.ownershipPercent` was written at IPO and read by nothing,
  // so floating 40% paid the float in cash and cost no income at all.
  weeklyIncome = Math.round(weeklyIncome * companyOwnerShare(state, company.id));

  // Final validation
  return isFinite(weeklyIncome) && weeklyIncome > 0 ? weeklyIncome : 0;
}
