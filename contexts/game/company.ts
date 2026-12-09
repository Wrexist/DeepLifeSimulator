// cspell:words realestate fintech
import { getInflatedPrice } from '@/lib/economy/inflation';
import { companyOwnerShare } from '@/lib/economy/passiveIncome';
import { COMPANY_UPGRADES, COMPANY_UPGRADE_COST_MULTIPLIER, COMPANY_FOUNDING_COST } from './companyUpgradeCatalog';
import { logger } from '@/utils/logger';
import { applyMoneyDelta } from './actions/MoneyActions';
import type { GameState, Company, Warehouse } from './types';
import type { Dispatch, SetStateAction } from 'react';

// ECON-7 / jury D10-L3 (2026-12-09): the legacy `createCompany` and
// `buyCompanyUpgrade` that lived here had no UI caller - screens use the
// resolvers in `./actions/CompanyActions` - and are deleted so the duplicate
// money paths cannot be wired up again by accident.

/**
 * Hard headcount cap per company. Matches the diminishing-returns table
 * (21+ uses the 1.01x floor multiplier) and the Hustle "STAFF_CAP" UI copy
 * (CompanyDetailScreen). Shared by addWorker and the Hustle named-hire
 * pipeline so neither path can grow a company's payroll unboundedly.
 */
export const MAX_COMPANY_EMPLOYEES = 30;

/**
 * Diminishing-returns income multiplier from headcount.
 * workerMultiplier (1.1x) each for employees 1-5, then 1.05x for 6-10,
 * 1.02x for 11-20, and 1.01x for 21+. Shared by addWorker/removeWorker and
 * the Hustle named-hire pipeline so both hiring paths scale income identically.
 */
export function companyIncomeMultiplier(workerMultiplier: number, employeeCount: number): number {
  const safeMult = isFinite(workerMultiplier) && workerMultiplier > 0 ? workerMultiplier : 1.1;
  const count = Math.max(0, Math.floor(isFinite(employeeCount) ? employeeCount : 0));
  if (count <= 5) return Math.pow(safeMult, count);
  if (count <= 10) return Math.pow(safeMult, 5) * Math.pow(1.05, count - 5);
  if (count <= 20) return Math.pow(safeMult, 5) * Math.pow(1.05, 5) * Math.pow(1.02, count - 10);
  return Math.pow(safeMult, 5) * Math.pow(1.05, 5) * Math.pow(1.02, 10) * Math.pow(1.01, count - 20);
}

export function addWorker(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  companyId?: string
): void {
  const targetId = companyId || gameState.company?.id;
  if (!targetId) return;

  const companyIndex = gameState.companies.findIndex(c => c.id === targetId);
  if (companyIndex === -1) return;

  setGameState(prev => {
    const companyIndex = (prev.companies ?? []).findIndex(c => c.id === targetId);
    if (companyIndex === -1) return prev;
    const companies = [...prev.companies];
    const company = companies[companyIndex];
    const { workerSalary, employees, baseWeeklyIncome, workerMultiplier } =
      company;
    // ECONOMY FIX: Removed hard cap at 10 employees - diminishing returns already prevent exponential scaling
    // Allow up to MAX_COMPANY_EMPLOYEES to match diminishing returns logic (21+ uses 1.01x multiplier)
    //
    // `workerSalary` is charged here ONCE as the up-front hiring cost (the
    // figure the Hustle staff card quotes as "... to hire"). Every week
    // thereafter the hustle tick pays a wage of at least `workerSalary` - more
    // once base income outgrows it (`companyStaffWage` / `companyWeeklyPayroll`,
    // lib/business/hustleTick.ts). The weekly half is the one that was missing:
    // without it the headcount multiplier raised `weeklyIncome` forever for a
    // one-off fee, a ~6-week payback that made staff the best investment in the
    // game. A hire is now worth it only once the company is big enough that the
    // multiplier's slice of income beats the wage.
    if (employees >= MAX_COMPANY_EMPLOYEES || prev.stats.money < workerSalary) return prev;

    // ECONOMY FIX: Add diminishing returns to prevent exponential scaling
    // Diminishing returns: 1.1x for first 5 employees, 1.05x for 6-10, 1.02x for 11-20, 1.01x for 21+
    const employeeCount = company.employees + 1;
    let effectiveMultiplier: number;
    if (employeeCount <= 5) {
      effectiveMultiplier = workerMultiplier; // 1.1x
    } else if (employeeCount <= 10) {
      effectiveMultiplier = 1.05; // Reduced from 1.1x
    } else if (employeeCount <= 20) {
      effectiveMultiplier = 1.02; // Further reduced
    } else {
      effectiveMultiplier = 1.01; // Minimal growth after 20 employees
    }
    
    // Calculate income with diminishing returns (shared helper)
    const incomeMultiplier = companyIncomeMultiplier(workerMultiplier, employeeCount);


    const updated: Company = {
      ...company,
      employees: company.employees + 1,
      weeklyIncome: Math.round(
        baseWeeklyIncome * incomeMultiplier
      ),
    };
    companies[companyIndex] = updated;

    return {
      ...prev,
      stats: { ...prev.stats, money: prev.stats.money - workerSalary },
      companies,
      company: prev.company?.id === targetId ? updated : prev.company,
    };
  });
}

export function removeWorker(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  companyId?: string
): void {
  const targetId = companyId || gameState.company?.id;
  if (!targetId) return;

  const companyIndex = gameState.companies.findIndex(c => c.id === targetId);
  if (companyIndex === -1) return;

  setGameState(prev => {
    const companyIndex = (prev.companies ?? []).findIndex(c => c.id === targetId);
    if (companyIndex === -1) return prev;
    const companies = [...prev.companies];
    const company = companies[companyIndex];
    const namedCount = prev.hustleApp?.companies?.[targetId]?.hiringPipeline.namedHires.length ?? 0;
    if (company.employees <= namedCount) return prev;

    // ECONOMY FIX: Apply same diminishing returns when removing workers
    const employeeCount = company.employees - 1;
    const incomeMultiplier = companyIncomeMultiplier(company.workerMultiplier, employeeCount);


    const updated: Company = {
      ...company,
      employees: company.employees - 1,
      weeklyIncome: Math.round(
        company.baseWeeklyIncome * incomeMultiplier
      ),
    };
    companies[companyIndex] = updated;

    return {
      ...prev,
      companies,
      company: prev.company?.id === targetId ? updated : prev.company,
    };
  });
}


/**
 * Sale value quote: 50% of total (inflated) investment - company cost plus
 * every upgrade level purchased. Pure; used by both the confirm dialog and
 * sellCompany itself so the quoted and paid numbers can never diverge.
 */
export function quoteCompanySaleValue(gameState: GameState, companyId: string): number | null {
  const company = (gameState.companies || []).find(c => c.id === companyId);
  if (!company) return null;
  
  // Calculate total investment (company cost + all upgrade costs)
  const companyCosts = COMPANY_FOUNDING_COST;

  const baseCompanyCost = companyCosts[company.type as keyof typeof companyCosts] || 0;
  const inflatedCompanyCost = getInflatedPrice(baseCompanyCost, gameState.economy.priceIndex);
  
  // Calculate total upgrade costs using the same upgrade definitions as the upgrade system
  const companyUpgrades = COMPANY_UPGRADES;
  
  let totalUpgradeCost = 0;
  company.upgrades.forEach(upgrade => {
    const availableUpgrades = companyUpgrades[company.type] || [];
    const upgradeDef = availableUpgrades.find(u => u.id === upgrade.id);
    if (upgradeDef) {
      // Calculate cost for each level purchased
      for (let level = 1; level <= upgrade.level; level++) {
        const levelCost = level === 1 
          ? upgradeDef.cost 
          : Math.round(upgradeDef.cost * Math.pow(COMPANY_UPGRADE_COST_MULTIPLIER, level - 1));
        totalUpgradeCost += getInflatedPrice(levelCost, gameState.economy.priceIndex);
      }
    }
  });

  const totalInvestment = inflatedCompanyCost + totalUpgradeCost;
  // 50% of total investment, times the share the player still owns: after an
  // IPO the public holders own the rest (exploit sweep, 2026-10-19).
  return Math.round(totalInvestment * 0.5 * companyOwnerShare(gameState, companyId));
}

export function sellCompany(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  companyId: string
): { success: boolean; message?: string; sellValue?: number } {
  const sellValue = quoteCompanySaleValue(gameState, companyId);
  if (sellValue == null) {
    return { success: false, message: 'Company not found' };
  }

  setGameState(prev => {
    // Re-check against prev - a same-batch double-tap must not sell twice.
    if (!(prev.companies || []).some(c => c.id === companyId)) return prev;
    const companies = prev.companies.filter(c => c.id !== companyId);
    // Priced against `prev`, not the snapshot: an IPO in the same batch changes
    // the owner's share, and the sale must pay the share actually owned.
    const freshValue = quoteCompanySaleValue(prev, companyId);
    if (freshValue == null) return prev;
    // Canonical credit path (MONEY_CEILING clamp + dailySummary tracking).
    // Abort outright if the credit is rejected - the company must never be
    // removed while the player receives nothing.
    const salePatch = applyMoneyDelta(prev, freshValue, 'Company sale');
    if (!salePatch) return prev;
    // Drop the sold company's Hustle overlay and count the exit - the
    // Dashboard 'Sold' milestone reads lifetimeStats.totalCompaniesSold.
    let hustleApp = prev.hustleApp;
    if (hustleApp) {
      const overlays = { ...hustleApp.companies };
      delete overlays[companyId];
      hustleApp = {
        ...hustleApp,
        companies: overlays,
        lifetimeStats: {
          ...hustleApp.lifetimeStats,
          totalCompaniesSold: (hustleApp.lifetimeStats?.totalCompaniesSold ?? 0) + 1,
        },
      };
    }
    // A family business is the company's; it goes with the sale (exploit sweep,
    // 2026-10-19). Left behind, it re-attached free - brand and all - to the
    // next company founded under the same id.
    const familyBusinesses = prev.familyBusinesses?.some((fb) => fb?.companyId === companyId)
      ? prev.familyBusinesses.filter((fb) => fb?.companyId !== companyId)
      : prev.familyBusinesses;
    return {
      ...prev,
      ...salePatch,
      companies,
      company: prev.company?.id === companyId ? undefined : prev.company,
      hustleApp,
      familyBusinesses,
    };
  });

  return { success: true, sellValue };
}

export function selectMiningCrypto(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  cryptoId: string,
  companyId?: string
): void {
  const targetId = companyId || gameState.company?.id;
  if (!targetId) return;

  const companyIndex = gameState.companies.findIndex(c => c.id === targetId);
  if (companyIndex === -1) return;
  const company = gameState.companies[companyIndex];

  setGameState(prev => {
    const companies = [...prev.companies];
    const updated: Company = { ...company, selectedCrypto: cryptoId };
    companies[companyIndex] = updated;
    return {
      ...prev,
      companies,
      company: prev.company?.id === targetId ? updated : prev.company,
    };
  });
}

/**
 * The whole of `buyMiner`, as a PURE function of the state it is given.
 *
 * WP-A: `buyMiner` used to assign a `let result` from inside its updater and
 * return it afterwards. React only evaluates the FIRST functional update of a
 * batch eagerly, so a purchase that committed could still report the
 * initialiser - "Purchase Failed - Unknown error" over a miner the player owns
 * and was charged for. Same shape, same fix as `resolveBuyCompanyUpgrade`
 * (C-8): run it against the caller's snapshot for the OUTCOME, and again
 * against `prev` for the STATE, so nothing crosses the updater boundary.
 */
export function resolveBuyMiner(
  state: GameState,
  minerId: string,
  minerName: string,
  cost: number
): { state: GameState; success: boolean; message: string } {
  // ECON-6 / jury D8 (2026-12-09): ONE rule set for buying a rig - the one the
  // shipped Buy button has always applied. There is no warehouse to buy first
  // (a player's first rig creates the default one) and no capacity cap. This
  // resolver used to require a $50k warehouse and cap the fleet at
  // `10 + (level-1)*5`, but the warehouse buy and upgrade were reachable only
  // from the dev TestRunner, so routing the button through those rules would
  // have broken every new rig purchase and frozen existing fleets above 55.
  // The half-wired warehouse purchase / upgrade / capacity code is deleted, and
  // BitcoinMiningApp commits through this function.
  const warehouse: Warehouse = state.warehouse ?? { level: 1, miners: {}, selectedCrypto: 'btc' };

  const currentMoney = typeof state.stats.money === 'number' && isFinite(state.stats.money) && state.stats.money >= 0
    ? state.stats.money
    : 0;

  if (currentMoney < cost) {
    return { state, success: false, message: 'Not enough money' };
  }

  // Charge and grant in one step (§4.4). `applyMoneyDelta` re-checks
  // affordability and clamps, so a hand-written subtraction can never store a
  // negative balance.
  const spend = applyMoneyDelta(state, -cost, `Miner purchase: ${minerName}`);
  if (!spend) {
    return { state, success: false, message: 'Not enough money' };
  }

  // Durability is ONE number per tier (the average over its units), so the new
  // rig joins it as a count-weighted average. Writing 100 here repaired every
  // worn unit of the tier for the price of one more, which has mattered since
  // durability started to scale yield (`minerDurabilityYieldFactor`).
  const ownedBefore = warehouse.miners?.[minerId] || 0;
  const durabilityAfter = minerDurabilityAfterBuy(warehouse, minerId);

  return {
    success: true,
    message: `Successfully purchased ${minerName}!`,
    state: {
      ...state,
      ...spend,
      warehouse: {
        ...warehouse,
        miners: {
          ...warehouse.miners,
          [minerId]: ownedBefore + 1,
        },
        minerDurability: {
          ...warehouse.minerDurability,
          [minerId]: durabilityAfter,
        },
      },
    },
  };
}

/**
 * The tier's durability after one more new (100%) rig joins it. Durability is
 * ONE number per tier (the average over its units), so the new rig joins as a
 * count-weighted average. Shared by `resolveBuyMiner` and the BitcoinMiningApp
 * buy button (APP2-4), which used to leave the tier's worn number as it was.
 */
export function minerDurabilityAfterBuy(
  warehouse: { miners?: Record<string, number>; minerDurability?: Record<string, number> } | undefined,
  minerId: string,
): number {
  const ownedBefore = warehouse?.miners?.[minerId] || 0;
  const raw = warehouse?.minerDurability?.[minerId];
  const before = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 100;
  return (before * ownedBefore + 100) / (ownedBefore + 1);
}

export function buyMiner(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  minerId: string,
  minerName: string,
  cost: number
): { success: boolean; message?: string } {
  // Outcome from the snapshot; state from `prev`. Every gate is still
  // re-validated inside the updater, so two taps in one batch cannot both buy.
  const preview = resolveBuyMiner(gameState, minerId, minerName, cost);
  setGameState(prev => resolveBuyMiner(prev, minerId, minerName, cost).state);
  return { success: preview.success, message: preview.message };
}

/**
 * Sell EVERY unit of one miner tier in a single transaction.
 *
 * PLAYER REPORT (BBQ, 2026-09-01): "Thanks for including a sell option on rigs.
 * (One at a time is not enough, needs a sell all option)". `sellMiner` sheds one
 * unit per confirm, so unwinding the 600-rig fleet that prompted the report is
 * 600 confirms.
 *
 * Written as a pure preview/commit resolver rather than the outer-guard shape
 * `sellMiner` still has, because that shape is what the C-9 ratchet
 * (`__tests__/refactor/updaterResultRatchet.test.ts`) exists to stop growing:
 * an unconditional success tail is only honest for the FIRST update of a React
 * batch. Running the same pure function on the snapshot and again on `prev`
 * means a stale double-tap refuses on its own evidence and pays once.
 *
 * Proceeds go through `applyMoneyDelta` for the same reason the sibling
 * resolvers do - a whole-tier sale is a large credit, and it must respect the
 * money ceiling instead of being hand-added onto `stats.money` (M-7).
 */
export function resolveSellAllMiners(
  state: GameState,
  minerId: string,
  minerName: string,
  purchasePrice: number,
): { state: GameState; success: boolean; message: string } {
  const wh = state.warehouse;
  if (!wh) {
    return { state, success: false, message: 'You need a warehouse to sell miners' };
  }

  const owned = wh.miners?.[minerId] ?? 0;
  const count = typeof owned === 'number' && isFinite(owned) && owned > 0 ? Math.floor(owned) : 0;
  if (count === 0) {
    return { state, success: false, message: `You don't own any ${minerName}s to sell` };
  }

  // Same 50% of the catalogue price per unit that `sellMiner` pays, so selling
  // the fleet in one tap can never beat (or lose to) selling it one at a time.
  const unitPrice = Math.floor((purchasePrice || 0) * 0.5);
  const proceeds = unitPrice * count;
  if (!isFinite(proceeds) || proceeds < 0) {
    return { state, success: false, message: 'Sale price is unavailable right now' };
  }

  const salePatch = applyMoneyDelta(state, proceeds, `Sold ${count} x ${minerName}`);
  if (!salePatch) {
    return { state, success: false, message: 'Could not credit the sale right now' };
  }

  // Drop the tier's key rather than writing 0: `minerDurability` and the yield
  // math both read the count with `|| 0`, and an absent tier is the same shape a
  // player who never bought one has.
  const miners = { ...(wh.miners ?? {}) };
  delete miners[minerId];
  const minerDurability = { ...(wh.minerDurability ?? {}) };
  delete minerDurability[minerId];

  return {
    success: true,
    message: `Sold all ${count} ${minerName}${count === 1 ? '' : 's'} for $${proceeds.toLocaleString('en-US')}.`,
    state: {
      ...state,
      ...salePatch,
      warehouse: { ...wh, miners, minerDurability },
    },
  };
}

export function sellAllMiners(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  minerId: string,
  minerName: string,
  purchasePrice: number,
): { success: boolean; message?: string } {
  const preview = resolveSellAllMiners(gameState, minerId, minerName, purchasePrice);
  setGameState(prev => resolveSellAllMiners(prev, minerId, minerName, purchasePrice).state);
  return { success: preview.success, message: preview.message };
}

export function sellMiner(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  minerId: string,
  minerName: string,
  purchasePrice: number,
  companyId?: string
): { success: boolean; message?: string } {
  logger.debug('sellMiner in company.ts called:', { minerId, minerName, purchasePrice, companyId });
  logger.debug('Current warehouse:', gameState.warehouse);
  logger.debug('Current miners:', gameState.warehouse?.miners);
  
  if (!gameState.warehouse) {
    logger.debug('No warehouse found');
    return { success: false, message: 'You need a warehouse to sell miners' };
  }
  
  // Check ownership first using the passed gameState
  // We'll verify again in the setGameState callback to ensure we have the latest state
  const initialOwnedCount = gameState.warehouse.miners[minerId] || 0;
  logger.debug('Initial owned count for miner:', { minerId, initialOwnedCount });
  
  if (initialOwnedCount === 0) {
    return { success: false, message: `You don't own any ${minerName}s to sell` };
  }
  
  // Sell price is 50% of purchase price
  const sellPrice = Math.floor(purchasePrice * 0.5);
  
  // Update state using functional update to ensure we have the latest state
  setGameState(prev => {
    // Double-check in the callback to ensure we still have the miner
    if (!prev.warehouse) {
      logger.debug('No warehouse in setGameState callback');
      return prev;
    }
    
    const currentOwnedCount = prev.warehouse.miners[minerId] || 0;
    logger.debug('Current owned count in callback for miner:', { minerId, currentOwnedCount });
    
    if (currentOwnedCount === 0) {
      logger.debug('No miners to sell in callback');
      return prev;
    }
    
    const newCount = Math.max(0, currentOwnedCount - 1);
    logger.debug('Selling miner', { currentOwnedCount, newCount, sellPrice });
    
    return {
      ...prev,
      warehouse: {
        ...prev.warehouse,
        miners: {
          ...prev.warehouse.miners,
          [minerId]: newCount,
        },
      },
      stats: {
        ...prev.stats,
        money: prev.stats.money + sellPrice,
      },
    };
  });
  
  logger.debug('sellMiner returning success', { sellPrice });
  return { success: true, message: `Sold ${minerName} for ${sellPrice.toLocaleString('en-US')}!` };
}
