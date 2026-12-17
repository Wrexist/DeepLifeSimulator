/**
 * The weekly history write (save v61) - one sample of the fully assembled
 * post-tick state into `GameState.history`'s ring buffers.
 *
 * Runs once per tick at the END of the week loop, on `nextState`, inside
 * `guardTick` (CLAUDE.md §4.3): a throw here costs the chart one point, never
 * the player their week. Deterministic: every value is read off the state the
 * tick just built and stamped with its `weeksLived`; no clock, no draw. A
 * double-invoked updater writes the same point twice onto the same `prevState`
 * history, and `pushPoint` replaces a same-week point anyway.
 *
 * What is sampled:
 *   - netWorth: the canonical `netWorth()` (lib/progress/achievements), the
 *     HUD's figure, so the chart and the headline number agree.
 *   - cash: `stats.money`.
 *   - health / happiness / energy: the vitals after the week's clamps.
 *   - companyRevenue: `calcCompanyWeeklyIncome().paid`, the same number the
 *     company screens show, written only once the life owns a company.
 *   - portfolio: held shares at the week's close, written once the life holds
 *     a position (and kept writing, so selling out draws a real drop to 0).
 *   - stocks: the close price of each tracked symbol (held, then watched,
 *     bounded by `HISTORY_MAX_STOCK_SERIES`).
 */
import type { GameState, LifeHistory } from '@/contexts/game/types';
import { netWorth } from '@/lib/progress/achievements';
import { calcCompanyWeeklyIncome } from '@/lib/economy/passiveIncome';
import { recordWeek, trackedStockSymbols, type HistorySample } from '@/lib/history/ring';

function finite(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** The close price the week settled on, falling back to the holding's own mark. */
function closePrice(state: GameState, symbol: string): number | undefined {
  const saved = state.stocks?.savedMarketPrices;
  const fromBoard = finite(saved?.[symbol]?.price) ?? finite(saved?.[symbol.toUpperCase()]?.price);
  if (fromBoard !== undefined && fromBoard > 0) return fromBoard;
  const holding = (state.stocks?.holdings ?? []).find(
    (h) => h && typeof h.symbol === 'string' && h.symbol.toUpperCase() === symbol.toUpperCase(),
  );
  const mark = finite(holding?.currentPrice);
  return mark !== undefined && mark > 0 ? mark : undefined;
}

/** Build this week's sample from the post-tick state. Pure. */
export function historySampleFor(state: GameState): HistorySample {
  const week = finite(state.weeksLived) ?? 0;
  const stats = state.stats;

  const companies = Array.isArray(state.companies) ? state.companies.filter(Boolean) : [];
  const companyRevenue = companies.length > 0 ? finite(calcCompanyWeeklyIncome(state).paid) : undefined;

  const holdings = (state.stocks?.holdings ?? []).filter((h) => h && (h.shares ?? 0) > 0);
  const hadPortfolio = (state.history?.portfolio?.length ?? 0) > 0;
  let portfolio: number | undefined;
  if (holdings.length > 0 || hadPortfolio) {
    portfolio = holdings.reduce((sum, h) => {
      const price = closePrice(state, h.symbol) ?? 0;
      const shares = finite(h.shares) ?? 0;
      return sum + shares * price;
    }, 0);
  }

  const stockPrices: Record<string, number> = {};
  for (const sym of trackedStockSymbols(state)) {
    const price = closePrice(state, sym);
    if (price !== undefined) stockPrices[sym] = price;
  }

  return {
    week,
    netWorth: finite(netWorth(state)),
    cash: finite(stats?.money),
    health: finite(stats?.health),
    happiness: finite(stats?.happiness),
    energy: finite(stats?.energy),
    companyRevenue,
    portfolio,
    stockPrices,
  };
}

/** The history to write onto the post-tick state. */
export function applyHistory(state: GameState): LifeHistory {
  return recordWeek(state.history, historySampleFor(state));
}
