/**
 * The itemised net-worth breakdown — one list, valued once.
 *
 * `NetWorthBreakdownModal` used to keep TWO lists: the assets it fed to
 * `computeNetWorth` for the headline, and a hand-written list of display rows
 * beneath it. They drifted every single time a term was added. Stocks and
 * luxury reached the total but never got a row; later bank accounts and crypto
 * did the same. Each time, the visible symptom was the same and easy to miss —
 * the big number stayed right while the percentages under it stopped reaching
 * 100%, so the modal quietly under-explained the figure it existed to explain.
 *
 * The two lists are now one. Every asset carries the display group it belongs
 * to, `computeNetWorth` reports what each asset was worth (`perAsset`), and the
 * rows are folded up from that. A term cannot enter the total without entering
 * the list, because there is only one list.
 *
 * Deliberately free of React and of `lucide-react-native`: group keys are
 * strings, and the modal maps them to icons and colours. That is what lets the
 * sum invariant be asserted in a plain node test instead of a render harness
 * (which cannot seed a portfolio to assert on).
 */
import type { GameState } from '@/contexts/game/types';
import { Asset, Liability, NetWorthBreakdown, computeNetWorth } from '@/utils/netWorth';
import { MIRRORED_ACCOUNT_IDS, totalCreditCardDebt } from '@/lib/banking/operations';
import { getOwnedLuxuryItems, getLuxuryHoldingValue } from '@/lib/luxury';
import { MINER_PRICES } from '@/lib/economy/constants';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { calculateVehicleSellPrice } from '@/lib/vehicles/resale';
import { companyCountEfficiency, companyWeeklyIncomeFor } from '@/lib/economy/companyIncome';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { ITEM_SELL_RATE } from '@/lib/config/gameConstants';
import { isItemOwned } from '@/lib/travel/passport';

/** Display groups, in the order the modal renders them. */
export const NET_WORTH_GROUPS = [
  'cash',
  'savings',
  'accounts',
  'crypto',
  'stocks',
  'luxury',
  'property',
  'vehicle',
  'business',
] as const;

export type NetWorthGroup = (typeof NET_WORTH_GROUPS)[number];

export interface NetWorthGroupRow {
  group: NetWorthGroup;
  /** Rounded group total — what the row prints. */
  value: number;
  /** One entry per asset in the group, in the order they were valued. */
  items: { name: string; value: number }[];
}

/**
 * Something the player owns that is NOT part of net worth.
 *
 * VIS2-2: generic items (bike, phone, computer) and company mining rigs used to
 * be summed into the modal's total at full purchase price, while the canonical
 * `netWorth()` (Home, Bank, the prestige gate, every "reach $X net worth"
 * goal) counts neither. Tapping "$1,500 net worth" opened a modal saying
 * $2,550. They are listed here instead, outside the total, so the modal shows
 * what the player owns without contradicting the figure that opened it.
 */
export interface NetWorthPossession {
  name: string;
  /** What selling it pays today, when the game has a sell path for it. */
  sellValue?: number;
}

export interface NetWorthItemisation {
  breakdown: NetWorthBreakdown;
  rows: NetWorthGroupRow[];
  /** Owned, shown, never counted. See {@link NetWorthPossession}. */
  possessions: NetWorthPossession[];
}

/** An asset plus the display metadata `computeNetWorth` ignores. */
type TaggedAsset = Asset & { group: NetWorthGroup; rowName: string };

export function buildNetWorthItemisation(gameState: GameState): NetWorthItemisation {
  const { stats, bankSavings = 0, items, companies, realEstate, vehicles } = gameState;
  const assets: TaggedAsset[] = [];
  const possessions: NetWorthPossession[] = [];

  const money = stats?.money ?? 0;
  if (isFinite(money) && money > 0) {
    assets.push({ id: 'cash', type: 'cash', baseValue: money, group: 'cash', rowName: 'Wallet' });
  }

  if ((bankSavings || 0) > 0) {
    assets.push({
      id: 'savings',
      type: 'cash',
      baseValue: bankSavings || 0,
      group: 'savings',
      rowName: 'Savings Account',
    });
  }

  // Savings goals are money the player still owns, so the canonical `netWorth()`
  // adds each goal's `currentAmount` on top of cash and savings. The modal used
  // to omit them, so tapping the headline showed a total BELOW the card that
  // opened it. Same strict guard as canonical (`typeof === 'number'`, > 0), and
  // each goal gets its own named row under the same Savings group.
  (gameState.banking?.savingsGoals ?? []).forEach((goal, i) => {
    const amount = goal?.currentAmount;
    if (typeof amount !== 'number' || !isFinite(amount) || amount <= 0) return;
    assets.push({
      id: `savings_goal_${goal?.id ?? i}`,
      type: 'cash',
      baseValue: amount,
      group: 'savings',
      rowName: goal?.name ? `Goal: ${goal.name}` : 'Savings Goal',
    });
  });

  // Accounts the player opened themselves. `MIRRORED_ACCOUNT_IDS` are skipped
  // because those two rows ARE the cash and savings above - 1:1 mirrors of
  // `stats.money` and `bankSavings` - so counting them here would double them.
  (gameState.banking?.accounts ?? []).forEach((a, i) => {
    if (!a) return;
    // Resolved ONCE. The id was previously read three ways in four lines - bare
    // for the mirror check, `?? i` for the asset id, and as a name fallback -
    // so an account missing an id both escaped the mirror check and rendered a
    // row literally named "undefined".
    const accountId = a.id ?? `account-${i}`;
    if (MIRRORED_ACCOUNT_IDS.has(accountId)) return;
    if ((a.balance || 0) <= 0) return;
    assets.push({
      id: `account_${accountId}`,
      type: 'cash',
      baseValue: a.balance || 0,
      group: 'accounts',
      rowName: a.name || accountId,
    });
  });

  (gameState.cryptos || []).forEach((c, i) => {
    const value = (c?.owned || 0) * (c?.price || 0);
    if (value <= 0) return;
    assets.push({
      id: `crypto_${c?.id ?? i}`,
      type: 'investment',
      baseValue: value,
      group: 'crypto',
      rowName: c?.name || c?.symbol || c?.id || `Coin ${i + 1}`,
    });
  });

  /**
   * Laundered dark-web BTC, valued exactly as the canonical `netWorth()` values
   * it (D-5) - `cleanBtc × the BTC price`, dirty BTC excluded.
   *
   * It gets its own row rather than being folded into the coin above it: it is
   * the same asset but a different pocket, and a player looking for where their
   * laundering proceeds went should find them named. Omitting it here would
   * reopen the exact gap this module exists to close - the headline counting a
   * term the itemised list below it does not.
   */
  // Same strict validation as the canonical `netWorth()` - `typeof === 'number'`
  // rather than `Number(x)`, so a persisted string like "2" gets no row, and the
  // product clamped so two finite values cannot multiply to Infinity.
  const btcPrice = (gameState.cryptos ?? []).find((c) => c?.id === 'btc')?.price;
  const cleanBtc = gameState.darkWeb?.cleanBtc;
  if (
    typeof btcPrice === 'number' && isFinite(btcPrice) && btcPrice > 0 &&
    typeof cleanBtc === 'number' && isFinite(cleanBtc) && cleanBtc > 0
  ) {
    assets.push({
      id: 'darkweb_clean_btc',
      type: 'investment',
      baseValue: Math.min(Number.MAX_SAFE_INTEGER, cleanBtc * btcPrice),
      group: 'crypto',
      rowName: 'Bitcoin (laundered)',
    });
  }

  // ECO2-2: staked coins are still owned (canonical counts them at the live
  // price), so they get a named row rather than vanishing from the list.
  (gameState.warehouse?.stakingPositions ?? []).forEach((position, i) => {
    const amount = position?.amount;
    if (typeof amount !== 'number' || !isFinite(amount) || amount <= 0) return;
    const coin = (gameState.cryptos ?? []).find((c) => c?.id === position.cryptoId);
    const price = coin?.price;
    if (typeof price !== 'number' || !isFinite(price) || price <= 0) return;
    assets.push({
      id: `staked_${position.cryptoId}_${i}`,
      type: 'investment',
      baseValue: amount * price,
      group: 'crypto',
      rowName: `${coin?.name || coin?.symbol || position.cryptoId} (staked)`,
    });
  });

  // Stocks - held holdings at their current price. Legacy saves without the
  // modern `holdings` slice fall back to `stocksOwned`, as canonical does.
  if (gameState.stocks?.holdings) {
    gameState.stocks.holdings.forEach((h, i) => {
      const value = (h?.shares || 0) * (h?.currentPrice || 0);
      if (!isFinite(value) || value <= 0) return;
      assets.push({
        id: `stock_${h?.symbol ?? i}`,
        type: 'investment',
        baseValue: value,
        group: 'stocks',
        rowName: h?.symbol || `Holding ${i + 1}`,
      });
    });
  } else if (gameState.stocksOwned) {
    Object.entries(gameState.stocksOwned).forEach(([symbol, value]) => {
      if (typeof value !== 'number' || !isFinite(value) || value <= 0) return;
      assets.push({ id: `stock_${symbol}`, type: 'investment', baseValue: value, group: 'stocks', rowName: symbol });
    });
  }

  // Luxury - resale value per piece, condition and appreciation included,
  // matching what a sale would actually pay. `getLuxuryHoldingValue` is the
  // same helper `getTotalLuxuryMarketValue` reduces over, so a row and the
  // headline physically cannot price the same trophy differently.
  getOwnedLuxuryItems(gameState.luxuryItems).forEach((item, i) => {
    const value = getLuxuryHoldingValue(item, gameState.luxuryHoldings?.[item.id]);
    if (value <= 0) return;
    assets.push({
      id: `luxury_${item.id ?? i}`,
      type: 'luxury',
      baseValue: value,
      group: 'luxury',
      rowName: item.name || item.id,
    });
  });

  // Generic items are possessions, not net worth (VIS2-2). Shown with what the
  // market would pay for them today, the same formula `sellItem` uses.
  const priceIndex = gameState.economy?.priceIndex;
  const safePriceIndex = typeof priceIndex === 'number' && isFinite(priceIndex) && priceIndex > 0 ? priceIndex : 1;
  (items || [])
    .filter((item) => item && isItemOwned(gameState, item))
    .forEach((item) => {
      const base = typeof item.price === 'number' && isFinite(item.price) && item.price >= 0 ? item.price : 0;
      const sellValue = Math.round(getInflatedPrice(base, safePriceIndex) * ITEM_SELL_RATE);
      possessions.push({ name: item.name || item.id, sellValue: isFinite(sellValue) ? sellValue : undefined });
    });

  const portfolioEfficiency = companyCountEfficiency(companies?.length);
  companies?.forEach((company) => {
    if (!company) return;
    assets.push({
      id: company.id,
      type: 'business',
      baseValue: 0,
      // Annualised, matching the canonical calculation (weekly × 52): what the
      // company actually PAYS the player each week, owner's share included
      // (ECO2-1), the same figure `netWorth` values it on (ECO-6).
      trailingWeeklyProfit: companyWeeklyIncomeFor(gameState, company, portfolioEfficiency),
      valuationMultiple: WEEKS_PER_YEAR,
      group: 'business',
      rowName: company.name || company.id,
    });
    // Mining rigs drive the company's income, which is already valued above;
    // canonical does not count the hardware itself, so neither does the total.
    Object.entries(company.miners || {}).forEach(([id, count]) => {
      const price = MINER_PRICES[id as keyof typeof MINER_PRICES];
      if (price && typeof count === 'number' && count > 0) {
        possessions.push({
          name: `${company.name || company.id}: ${id} miner${count > 1 ? 's' : ''} (${count}x)`,
        });
      }
    });
  });

  // Real Estate - CURRENT value, not what was paid for it. `owned === false`
  // (not `!owned`) like canonical, so legacy rows lacking the flag still count.
  (realEstate || [])
    .filter((p) => p && p.owned !== false)
    .forEach((p) =>
      assets.push({
        id: p.id,
        type: 'property',
        baseValue: p.currentValue ?? p.price,
        group: 'property',
        rowName: p.name || p.id,
      }),
    );

  /**
   * Vehicles, validated EXACTLY as the canonical `netWorth()` validates them
   * (`lib/progress/achievements.ts`) - same guards, same fallbacks, same
   * depreciation, so the two answers cannot drift.
   *
   * The guards are not defensive decoration. `condition` was read as
   * `vehicle.condition / 100` with no fallback while `mileage` got a `|| 0`, so
   * ONE legacy or hand-edited row with a missing `condition` or `price` produced
   * `NaN`, and `computeNetWorth` summed it into `totalAssets`. The headline,
   * every percentage and `netWorth` itself would all render as `NaN` - a single
   * bad row poisoning the entire modal. This code was moved verbatim out of the
   * component, so the hole came with it.
   *
   * No `owned` filter, deliberately: selling REMOVES the vehicle from the array
   * (`VehicleActions`), so a lingering `owned: false` row is not a state the
   * game produces, and the canonical calculation does not filter either.
   */
  (vehicles || []).forEach((vehicle) => {
    if (!vehicle) return;
    // The same formula a sale pays and canonical net worth counts, including
    // the age term (LIFE-8) - this was the third hand copy of it.
    const depreciatedValue = calculateVehicleSellPrice(vehicle);
    if (!isFinite(depreciatedValue) || depreciatedValue <= 0) return;

    assets.push({
      id: vehicle.id,
      type: 'vehicle',
      baseValue: Math.floor(depreciatedValue),
      group: 'vehicle',
      rowName: vehicle.name || vehicle.id,
    });
  });

  // Debt is part of net worth. The modal used to pass an empty array here, so
  // loans and mortgages simply did not count against the headline.
  // `remaining ?? principal`, as canonical: legacy loans carry no `remaining`.
  const liabilities: Liability[] = (gameState.loans || [])
    .map((l, i) => ({ id: l?.id ?? `loan-${i}`, type: 'loan', principal: l ? (l.remaining ?? l.principal ?? 0) : 0 }))
    .filter((l) => isFinite(l.principal) && l.principal > 0);

  // Revolving credit-card debt, which the canonical `netWorth()` subtracts and
  // the modal used to ignore - so a player carrying a balance saw a headline
  // ABOVE the card that opened it. Same helper canonical uses, guarded because a
  // partial save can carry `banking` without a `creditCards` array.
  const creditCardDebt = totalCreditCardDebt({
    ...(gameState.banking ?? {}),
    creditCards: gameState.banking?.creditCards ?? [],
  } as never);
  if (isFinite(creditCardDebt) && creditCardDebt > 0) {
    liabilities.push({ id: 'credit-card-debt', type: 'creditCard', principal: creditCardDebt });
  }

  // Unpaid weekly bills (v31 arrears) - canonical subtracts them in full.
  const overdue = gameState.overdueBalance;
  if (typeof overdue === 'number' && isFinite(overdue) && overdue > 0) {
    liabilities.push({ id: 'overdue-bills', type: 'overdue', principal: overdue });
  }

  // A negative wallet is debt too: canonical sums `stats.money` as-is.
  if (isFinite(money) && money < 0) {
    liabilities.push({ id: 'overdrawn', type: 'overdrawn', principal: -money });
  }

  // `transactionFee: 0` - this breakdown exists to EXPLAIN the canonical
  // `netWorth()` shown on the card that opens it, and that figure applies no
  // liquidation haircut. Passing the default fee shaved ~1% off every asset, so
  // the modal total sat just below the card. With the fee off, `perAsset`
  // equals each asset's valued contribution exactly, so the folded rows below
  // sum to the headline with no rounding drift beyond the display round.
  const breakdown = computeNetWorth(assets, liabilities, { transactionFee: 0 });

  // Fold the per-asset values back into display groups. Reading `perAsset`
  // rather than the inputs keeps the rows honest: it is the exact per-asset
  // contribution `computeNetWorth` summed into the headline.
  const totals = new Map<NetWorthGroup, { value: number; items: { name: string; value: number }[] }>();
  assets.forEach((asset, i) => {
    const value = breakdown.perAsset[i] ?? 0;
    const bucket = totals.get(asset.group) ?? { value: 0, items: [] };
    bucket.value += value;
    bucket.items.push({ name: asset.rowName, value: Math.round(value) });
    totals.set(asset.group, bucket);
  });

  const rows: NetWorthGroupRow[] = [];
  for (const group of NET_WORTH_GROUPS) {
    const bucket = totals.get(group);
    if (!bucket || bucket.value <= 0) continue;
    rows.push({ group, value: Math.round(bucket.value), items: bucket.items });
  }

  return { breakdown, rows, possessions };
}
