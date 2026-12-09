import type { Company, GameState } from '@/contexts/game/types';
import { completeAllPrograms } from '@/lib/education/operations';
import { RESIDENTIAL_CATALOG } from '@/lib/realEstate/catalog';
import { getStockInfo } from '@/lib/economy/stockMarket';
import { getBonusLevel } from './prestigeBonuses';
import { legacyReputationBonus } from '@/lib/legacy/legacyBonuses';

/**
 * The property `starting_real_estate` grants: the cheapest residential tier
 * (the Studio Apartment). Chosen from the catalogue, not from state — see the
 * comment at the grant site.
 */
const STARTING_PROPERTY = RESIDENTIAL_CATALOG[0];

/**
 * Apply starting bonuses to game state
 * @param gameState Game state to modify
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Modified game state
 */
export function applyStartingBonuses(
  gameState: GameState,
  unlockedBonuses: string[]
): GameState {
  const newState = { ...gameState };

  // Starting money bonuses
  const money1Level = getBonusLevel('starting_money_1', unlockedBonuses);
  const money2Level = getBonusLevel('starting_money_2', unlockedBonuses);
  const money3Level = getBonusLevel('starting_money_3', unlockedBonuses);
  
  let moneyBonus = 0;
  if (money1Level > 0) moneyBonus += 10000 * money1Level;
  if (money2Level > 0) moneyBonus += 50000 * money2Level;
  if (money3Level > 0) moneyBonus += 250000 * money3Level;

  newState.stats.money = (newState.stats.money || 0) + moneyBonus;

  // Starting stat bonuses
  const stats1Level = getBonusLevel('starting_stats_1', unlockedBonuses);
  const stats2Level = getBonusLevel('starting_stats_2', unlockedBonuses);
  const stats3Level = getBonusLevel('starting_stats_3', unlockedBonuses);

  let statBonus = 0;
  if (stats1Level > 0) statBonus += 5 * stats1Level;
  if (stats2Level > 0) statBonus += 10 * stats2Level;
  if (stats3Level > 0) statBonus += 20 * stats3Level;

  let finalStatBonus = statBonus;
  
  // Synergy: Life Master (requires 3+ starting bonuses)
  const startingBonusCount = money1Level + money2Level + money3Level + stats1Level + stats2Level + stats3Level;
  if (unlockedBonuses.includes('synergy_life_master') && startingBonusCount >= 3) {
    finalStatBonus = Math.floor(statBonus * 1.25); // +25% effectiveness
  }

  newState.stats.health = Math.min(100, (newState.stats.health || 100) + finalStatBonus);
  newState.stats.happiness = Math.min(100, (newState.stats.happiness || 100) + finalStatBonus);
  newState.stats.energy = Math.min(100, (newState.stats.energy || 100) + finalStatBonus);
  newState.stats.fitness = Math.min(100, (newState.stats.fitness || 10) + finalStatBonus);

  // Starting reputation bonus
  if (unlockedBonuses.includes('starting_reputation')) {
    // Clamped to the 0-100 stat (SOC-11): an heir can already sit at 100 from
    // the Dynasty Tree before this runs.
    newState.stats.reputation = Math.min(100, (newState.stats.reputation || 0) + 10);
  }

  // Starting energy bonus
  if (unlockedBonuses.includes('starting_energy')) {
    newState.stats.energy = Math.min(100, (newState.stats.energy || 100) + 20);
  }

  // Perfect start bonus
  if (unlockedBonuses.includes('perfect_start')) {
    newState.stats.health = 100;
    newState.stats.happiness = 100;
    newState.stats.energy = 100;
    newState.stats.fitness = 100;
  }

  // Starting investment portfolio bonus
  if (unlockedBonuses.includes('starting_investment_portfolio')) {
    const portfolioValue = 50000;
    // Initialize stocks if not present
    const stocks = newState.stocks || {
      holdings: [],
      watchlist: [],
      realizedGains: 0,
    };
    newState.stocks = stocks;
    // Add diversified stock holdings (simplified - add to a few major stocks)
    const majorStocks = ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA'];

    // `getStockInfo` returns `StockData`, whose price field is `price`. This
    // read was `stockInfo.currentPrice` — a field StockData does not have — so
    // the gate below was `undefined > 0`, i.e. false for every symbol, and this
    // 8,000-point bonus granted an EMPTY portfolio to everyone who bought it.
    // `currentPrice` is real, but on the HOLDING, which is where the confusion
    // came from. The lazy `require` of stockMarket typed `stockInfo` as `any`,
    // so it compiled; converting to a static import is what surfaced it.
    const perStockBudget = portfolioValue / majorStocks.length;

    majorStocks.forEach(symbol => {
      const price = getStockInfo(symbol)?.price ?? 0;
      if (price > 0) {
        const shares = Math.floor(perStockBudget / price);
        if (shares > 0) {
          const existingHolding = stocks.holdings.find(h => h.symbol === symbol);
          if (existingHolding) {
            // Weight the blended average by the PRIOR share count, before the
            // new shares are added — reading `existingHolding.shares` after the
            // `+=` counted the new shares on both sides of the average.
            const priorShares = existingHolding.shares;
            const totalShares = priorShares + shares;
            existingHolding.averagePrice =
              (existingHolding.averagePrice * priorShares + price * shares) / totalShares;
            existingHolding.shares = totalShares;
          } else {
            stocks.holdings.push({
              symbol,
              shares,
              averagePrice: price,
              currentPrice: price,
            });
          }
        }
      }
    });
    // Deduct the portfolio cost from money (already included in starting money)
  }

  // Starting real estate bonus.
  //
  // DEAD until 2026-08-23, by the same empty-collection trap as the education
  // bonuses: it filtered `newState.realEstate` for an unowned property under
  // $150k, but state only ever holds properties the player already BOUGHT
  // (`RealEstateActions` appends on purchase; `initialState` is `[]`), so on a
  // freshly reset life the filter always returned nothing and the
  // 12,000-point epic granted zero. The property now comes from the CATALOGUE
  // — the cheapest residential tier, built the way a purchase builds it, so
  // the weekly housing/tenancy tick treats it like any bought property.
  if (unlockedBonuses.includes('starting_real_estate')) {
    const alreadyOwned = (newState.realEstate || []).some(
      p => p.id === STARTING_PROPERTY.id && p.owned,
    );
    if (!alreadyOwned) {
      newState.realEstate = [
        ...(newState.realEstate || []).filter(p => p.id !== STARTING_PROPERTY.id),
        {
          ...STARTING_PROPERTY,
          owned: true,
          purchasePrice: STARTING_PROPERTY.price,
          currentValue: STARTING_PROPERTY.price,
          purchasedWeek: newState.weeksLived ?? 0,
          condition: 90,
          currentResidence: false,
        },
      ];
    }
  }

  // Starting company bonus
  if (unlockedBonuses.includes('starting_company')) {
    // Create a small basic factory company
    if (!newState.companies) {
      newState.companies = [];
    }
    // Skip only when a factory is already held. This used to require NO
    // company at all - but both prestige paths carry family businesses into
    // the new life first, so any dynasty holding one (an AI lab, a bank...)
    // got nothing from this 15,000-point epic, every life, silently. Company
    // ids are one-per-type (`createCompany` refuses a second of a type), so a
    // carried factory is the only real collision.
    if (!newState.companies.some(c => c?.id === 'factory')) {
      const newCompany: Company = {
        id: 'factory',
        name: 'Family Business',
        type: 'factory',
        weeklyIncome: 2000,
        baseWeeklyIncome: 2000,
        upgrades: [],
        employees: 0,
        workerSalary: 500,
        workerMultiplier: 1.1,
        marketingLevel: 1,
        miners: {},
        warehouseLevel: 0,
        // D3: founded the week this life begins, so the 26-week IPO gate
        // (`IPO_MIN_WEEKS_OWNED`) applies to it like any company the player
        // founds. Without the stamp it read as a pre-v56 company ("old
        // enough"), and every prestige could float it at once and sell it.
        // Both builders seed `weeksLived` before calling here; a Long Road
        // Trial shifts this stamp with the clock (`advanceNewLifeClock`).
        foundedWeek: newState.weeksLived ?? 0,
      };
      newState.companies = [...newState.companies, newCompany];
      // Keep a carried family business as the active company if there is one.
      newState.company = newState.company ?? newCompany;
    }
  }

  // Starting vehicle bonus
  if (unlockedBonuses.includes('starting_vehicle')) {
    // Add a basic vehicle
    if (!newState.vehicles) {
      newState.vehicles = [];
    }
    // Check if player already has a vehicle
    if (newState.vehicles.length === 0) {
      newState.vehicles.push({
        id: 'starting_vehicle',
        name: 'Basic Car',
        type: 'car',
        brand: 'Generic',
        model: 'Sedan',
        year: 2010,
        price: 15000,
        condition: 80,
        fuelLevel: 100,
        fuelCapacity: 12,
        fuelEfficiency: 30,
        mileage: 50000,
        weeklyMaintenanceCost: 20,
        weeklyFuelCost: 30,
        maxSpeed: 120,
        owned: true,
        speedBonus: 0,
        reputationBonus: 0,
        insurance: undefined,
      });
      newState.hasDriversLicense = true; // Give license with vehicle
    }
  }

  return newState;
}

/**
 * The prestige income curve — a SOFT cap, not a cliff (2026-08-23 rebalance).
 *
 * The original design was a hard clamp: `min(1.5, sum)`. The anti-snowball
 * intent was right (uncapped, the full catalogue stacks to 3.35x and each
 * prestige cycle gets faster than the last), but a cliff means every point
 * spent past +50% buys literally nothing — a tester stacked income bonuses,
 * hit the wall, and correctly called the purchases "moot and wasteful". The
 * shop warning added earlier made the wall visible; the owner's call was to
 * fix the wall itself.
 *
 * The curve now:
 *   - full effect up to `INCOME_SOFT_CAP` (+50%),
 *   - excess above it applies at `INCOME_SOFT_CAP_RATE` (25 cents on the
 *     dollar),
 *   - absolute ceiling `INCOME_MULTIPLIER_CAP` (2.0x), which nothing in the
 *     current catalogue can reach (fully stacked lands at ~1.96x) but which
 *     bounds whatever gets added later.
 *
 * Every income purchase now grants SOMETHING, in strictly diminishing amounts,
 * and the total a maxed player can reach moved +50% → ~+96% — for ~139,000
 * points, most of a full prestige career. The snowball stays tamed: 1.96x is
 * a far cry from the 3.35x the clamp was built against.
 */
export const INCOME_SOFT_CAP = 1.5;
export const INCOME_SOFT_CAP_RATE = 0.25;

/**
 * Absolute ceiling on the combined prestige income multiplier.
 * Exported so the prestige shop can state it rather than re-deriving it.
 */
export const INCOME_MULTIPLIER_CAP = 2.0;

/**
 * The income multiplier BEFORE the cap is applied — what the bonuses add up to
 * on paper, which is also what the shop cards advertise.
 *
 * Split out of `getIncomeMultiplier` so the shop can tell two different
 * questions apart: "does this bonus feed the income sum at all?" and "would
 * buying it move the number the week loop actually applies?". Answering the
 * first with the CAPPED value misclassifies every bonus whose contribution has
 * a prerequisite — `synergy_wealth_master` pays +15% only once two income
 * bonuses are owned, so probing it on its own returned 1.0 and the shop
 * concluded it was not an income bonus. The result was that the one card most
 * likely to be eaten whole by the cap (18,000 points, epic) was the only income
 * card that never showed the cap warning. Reported by a tester 2026-08-23.
 *
 * Nothing in the game reads this directly — the paycheck goes through
 * `getIncomeMultiplier` below, cap included.
 */
export function getRawIncomeMultiplier(unlockedBonuses: string[]): number {
  let multiplier = 1.0;

  const income1Level = getBonusLevel('income_multiplier_1', unlockedBonuses);
  const income2Level = getBonusLevel('income_multiplier_2', unlockedBonuses);
  const income3Level = getBonusLevel('income_multiplier_3', unlockedBonuses);

  if (income1Level > 0) multiplier += 0.05 * income1Level;
  if (income2Level > 0) multiplier += 0.10 * income2Level;
  if (income3Level > 0) multiplier += 0.25 * income3Level;

  // Wealth magnet bonus
  if (unlockedBonuses.includes('wealth_magnet')) {
    multiplier += 1.0; // +100% to the all-income multiplier (not passive-only)
  }

  // Synergy: Wealth Master (requires 2+ income bonuses)
  const incomeBonusCount = income1Level + income2Level + income3Level;
  if (unlockedBonuses.includes('synergy_wealth_master') && incomeBonusCount >= 2) {
    multiplier += 0.15; // +15% bonus
  }

  return multiplier;
}

/**
 * Get income multiplier from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Total income multiplier (1.0 = no bonus)
 */
export function getIncomeMultiplier(unlockedBonuses: string[]): number {
  // ANTI-EXPLOIT, soft form: full effect to the soft cap, diminishing returns
  // beyond it, hard ceiling last. See the constants above for the reasoning.
  const raw = getRawIncomeMultiplier(unlockedBonuses);
  const softened =
    raw <= INCOME_SOFT_CAP
      ? raw
      : INCOME_SOFT_CAP + (raw - INCOME_SOFT_CAP) * INCOME_SOFT_CAP_RATE;
  return Math.min(INCOME_MULTIPLIER_CAP, softened);
}

/**
 * Get experience multiplier from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Total experience multiplier (1.0 = no bonus)
 */
export function getExperienceMultiplier(unlockedBonuses: string[]): number {
  let multiplier = 1.0;

  const exp1Level = getBonusLevel('experience_multiplier_1', unlockedBonuses);
  const exp2Level = getBonusLevel('experience_multiplier_2', unlockedBonuses);
  const exp3Level = getBonusLevel('experience_multiplier_3', unlockedBonuses);

  if (exp1Level > 0) multiplier += 0.10 * exp1Level;
  if (exp2Level > 0) multiplier += 0.25 * exp2Level;
  if (exp3Level > 0) multiplier += 0.50 * exp3Level;

  // Genius bonus
  if (unlockedBonuses.includes('genius')) {
    multiplier += 1.0; // +100% learning speed
  }

  // Synergy: Learning Master (requires 2+ experience bonuses)
  const expBonusCount = exp1Level + exp2Level + exp3Level;
  if (unlockedBonuses.includes('synergy_learning_master') && expBonusCount >= 2) {
    multiplier += 0.20; // +20% bonus
  }

  return multiplier;
}

/**
 * Get skill gain multiplier from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Total skill gain multiplier (1.0 = no bonus)
 */
export function getSkillGainMultiplier(unlockedBonuses: string[]): number {
  if (unlockedBonuses.includes('skill_gain_multiplier')) {
    return 1.2; // +20% skill gain
  }
  return 1.0;
}

/**
 * Get stat decay reduction from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Stat decay multiplier (1.0 = no reduction, 0.75 = 25% reduction)
 */
export function getStatDecayMultiplier(unlockedBonuses: string[]): number {
  if (unlockedBonuses.includes('stat_decay_reduction')) {
    return 0.75; // -25% stat decay
  }
  return 1.0;
}

/**
 * Get energy regeneration multiplier from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Energy regeneration multiplier (1.0 = no bonus)
 */
export function getEnergyRegenMultiplier(unlockedBonuses: string[]): number {
  if (unlockedBonuses.includes('increased_energy_regen')) {
    return 1.5; // +50% energy regeneration
  }
  return 1.0;
}

/** How long Vigorous Start's regen boost lasts, in weeks of the new life. */
export const VIGOROUS_START_WEEKS = 52;
/** The regen multiplier Vigorous Start applies during that window. */
export const VIGOROUS_START_REGEN_MULT = 1.25;

/**
 * Vigorous Start (`starting_energy`), the half that works on EVERY path.
 *
 * The original effect — +20 starting energy — is real for heirs (who start
 * tired) and a no-op on the prestige RESET path, because a fresh life already
 * starts at 100 energy and `Math.min(100, 100 + 20)` is the whole effect. The
 * 2,000-point purchase therefore did nothing for anyone who prestiged with
 * "start fresh". The +20 grant stays (heirs keep it); THIS adds +25% energy
 * regeneration for the first year of each life, which no starting value can
 * clamp away. Gated on weeks INTO THIS LIFE (CLAUDE.md §4.3) — the raw
 * `weeksLived` counter is seeded from starting age and would end the window
 * before the first frame for every non-18 start.
 */
export function getStartingEnergyRegenMultiplier(
  unlockedBonuses: string[],
  weeksThisLife: number,
): number {
  if (!unlockedBonuses.includes('starting_energy')) return 1.0;
  if (!(typeof weeksThisLife === 'number' && isFinite(weeksThisLife))) return 1.0;
  return weeksThisLife < VIGOROUS_START_WEEKS ? VIGOROUS_START_REGEN_MULT : 1.0;
}

/**
 * Get relationship gain multiplier from prestige bonuses
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Relationship gain multiplier (1.0 = no bonus)
 */
export function getRelationshipGainMultiplier(unlockedBonuses: string[]): number {
  let multiplier = 1.0;
  
  if (unlockedBonuses.includes('social_master')) {
    multiplier += 0.5; // +50% relationship gains
  }
  
  const reputationGainLevel = getBonusLevel('reputation_gain_multiplier', unlockedBonuses);
  if (reputationGainLevel > 0) {
    multiplier += 0.30 * reputationGainLevel; // +30% per level
  }
  
  return multiplier;
}

/**
 * Get event frequency modifier (for positive events)
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns Event frequency multiplier (1.0 = normal, 1.25 = +25% positive events)
 */
export function getEventFrequencyBoost(unlockedBonuses: string[]): number {
  const eventBoostLevel = getBonusLevel('event_frequency_boost', unlockedBonuses);
  if (eventBoostLevel > 0) {
    return 1.0 + (0.25 * eventBoostLevel); // +25% per level
  }
  return 1.0;
}

/** Prestige points Achievement Hunter pays per achievement claimed this life, per level. */
export const ACHIEVEMENT_HUNTER_POINTS_PER_LEVEL = 25;

/**
 * Prestige points per achievement claimed this life from Achievement Hunter
 * (`achievement_progress_multiplier`): 25 per level, 0 without it. Read by
 * `calculatePrestigePoints`; see the reasoning there.
 */
export function getAchievementHunterPointsPerAchievement(unlockedBonuses: string[]): number {
  return getBonusLevel('achievement_progress_multiplier', unlockedBonuses) * ACHIEVEMENT_HUNTER_POINTS_PER_LEVEL;
}

/**
 * Check if immortality bonus is active
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @returns True if immortality is active
 */
export function hasImmortality(unlockedBonuses: string[]): boolean {
  return unlockedBonuses.includes('immortality');
}

/**
 * Apply legacy bonuses to game state (from previous generations)
 * @param gameState Game state to modify
 * @param unlockedBonuses Array of unlocked bonus IDs
 * @param previousNetWorth Net worth from previous life (for generational wealth)
 * @param previousState Previous game state (for legacy data)
 * @returns Modified game state
 */
export function applyLegacyBonuses(
  gameState: GameState,
  unlockedBonuses: string[],
  previousNetWorth: number = 0,
  previousState?: GameState
): GameState {
  const newState = { ...gameState };

  // Generational wealth bonus
  if (unlockedBonuses.includes('legacy_wealth') && previousNetWorth > 0) {
    const inheritance = Math.floor(previousNetWorth * 0.10); // 10% of previous net worth
    newState.stats.money = (newState.stats.money || 0) + inheritance;
  }

  // Educational legacy bonus.
  //
  // Same defect as `early_education_access`, and dead for the same reason: it
  // mapped `completed: true` over the heir's enrolment list, which is empty at
  // the start of every life, so the 15,000-point legendary granted nothing. The
  // programmes come from the catalogue now. The `previousState` guard is kept —
  // this is a LEGACY bonus, so it only pays on a path that actually has a prior
  // life behind it.
  if (unlockedBonuses.includes('legacy_education') && previousState) {
    newState.educations = completeAllPrograms(newState.educations);
  }

  // Family reputation bonus
  if (unlockedBonuses.includes('legacy_reputation')) {
    newState.stats.reputation = Math.min(100, (newState.stats.reputation || 0) + 20); // 0-100 stat (SOC-11)
  }

  // Inherited Legacy Bonus: reputation (D11). Both builders set
  // `legacyBonuses` from the ended life before calling here, and this runs
  // once per life creation - never on load - so it cannot be paid twice.
  // Clamped to the 0-100 stat. Income and learning are read on the tick
  // instead (lib/legacy/legacyBonuses.ts).
  if (previousState) {
    const inheritedReputation = legacyReputationBonus(newState);
    if (inheritedReputation > 0) {
      newState.stats = {
        ...newState.stats,
        reputation: Math.min(100, (newState.stats.reputation || 0) + inheritedReputation),
      };
    }
  }

  // NOTE: `legacy_business` is NOT handled here, or anywhere. A previous edit
  // removed a dead `hasFamilyBusinessLegacy` write and recorded that "the live
  // legacy_business path is familyBusinesses[]" — that reads as though the
  // bonus is wired through that path, and it is not wired at all.
  // `prestigeExecution` inherits familyBusinesses[] UNCONDITIONALLY, for every
  // player, bought or not. So the 30,000-point legendary is consumed and
  // changes nothing. Tracked in `lib/prestige/inertBonuses.ts`, which the shop
  // reads to warn before the purchase; the product decision (gate it, drop it,
  // or give it a real effect) is open.

  return newState;
}

