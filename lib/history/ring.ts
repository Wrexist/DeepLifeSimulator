/**
 * The weekly history ring buffers (save v61, `GameState.history`).
 *
 * Pure helpers, no clock and no randomness: every write is keyed on the
 * `weeksLived` the caller passes, so a replayed life writes the same history
 * (CLAUDE.md §4.3, Program 14) and a double-invoked updater writes it once.
 *
 * Shape and budget. Seven core series plus at most `HISTORY_MAX_STOCK_SERIES`
 * stock series, 52 points each, stored as `[weeksLived, value]` tuples with
 * values rounded to what a chart can show (whole dollars, whole vital points,
 * cents for a share price). A full history measures about 15 KB of JSON (see
 * `__tests__/history/historySizeBudget.test.ts`, which holds it under 20 KB).
 *
 * Per life. Prestige, heirs and Restart Game rebuild from `initialGameState`,
 * which carries no history, so a new life starts with none. A rewind truncates
 * the live buffer to the restored week (`truncateHistory`); checkpoint
 * snapshots do not carry a copy.
 */
import type { GameState, HistoryPoint, LifeHistory } from '@/contexts/game/types';

/** Points kept per series: one game year. */
export const HISTORY_CAP = 52;
/** Most stock series kept at once (held first, then watched). */
export const HISTORY_MAX_STOCK_SERIES = 12;

export type CoreSeriesKey =
  | 'netWorth'
  | 'cash'
  | 'health'
  | 'happiness'
  | 'energy'
  | 'companyRevenue'
  | 'portfolio';
export const CORE_SERIES_KEYS: readonly CoreSeriesKey[] = [
  'netWorth',
  'cash',
  'health',
  'happiness',
  'energy',
  'companyRevenue',
  'portfolio',
];

/** A chart point, as screens read it. */
export interface SeriesPoint {
  week: number;
  value: number;
}

/** One tick's sample. A field left undefined (or non-finite) writes nothing. */
export interface HistorySample {
  week: number;
  netWorth?: number;
  cash?: number;
  health?: number;
  happiness?: number;
  energy?: number;
  companyRevenue?: number;
  portfolio?: number;
  /** Price per tracked symbol. Symbols absent here lose their series. */
  stockPrices?: Record<string, number>;
}

const roundTo = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const DIGITS: Record<CoreSeriesKey, number> = {
  netWorth: 0,
  cash: 0,
  health: 0,
  happiness: 0,
  energy: 0,
  companyRevenue: 0,
  portfolio: 0,
};
const STOCK_DIGITS = 2;

function isPoint(p: unknown): p is HistoryPoint {
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/** The valid points of a stored series, oldest first. Never throws. */
export function cleanSeries(series: unknown): HistoryPoint[] {
  return Array.isArray(series) ? series.filter(isPoint) : [];
}

/**
 * Append one point. Any point at or after `week` is dropped first, so a
 * re-run of the same week replaces rather than duplicates, and a series that
 * somehow runs ahead of the clock cannot keep a "future". Capped at `cap`.
 * A non-finite value or week leaves the series as it was.
 */
export function pushPoint(
  series: readonly HistoryPoint[] | undefined,
  week: number,
  value: number,
  cap: number = HISTORY_CAP,
): HistoryPoint[] {
  const prior = cleanSeries(series);
  if (!Number.isFinite(week) || !Number.isFinite(value)) return prior;
  const kept = prior.filter((p) => p[0] < week);
  kept.push([week, value]);
  return kept.length > cap ? kept.slice(kept.length - cap) : kept;
}

/**
 * The symbols worth recording: held first, then watched, upper-cased, deduped,
 * at most `HISTORY_MAX_STOCK_SERIES`. Held positions win the cap because their
 * chart is the one tied to the player's money.
 */
export function trackedStockSymbols(state: Pick<GameState, 'stocks'>): string[] {
  const out: string[] = [];
  const add = (raw: unknown) => {
    if (typeof raw !== 'string' || raw.length === 0) return;
    const sym = raw.toUpperCase();
    if (!out.includes(sym) && out.length < HISTORY_MAX_STOCK_SERIES) out.push(sym);
  };
  for (const h of state.stocks?.holdings ?? []) {
    if (h && (h.shares ?? 0) > 0) add(h.symbol);
  }
  for (const sym of state.stocks?.watchlist ?? []) add(sym);
  return out;
}

/**
 * Whether a symbol's price is being recorded this week (juror P2-6):
 * `tracked` (in `trackedStockSymbols`), `overCap` (held or watched, but past
 * the `HISTORY_MAX_STOCK_SERIES` cap, so nothing is written for it), or
 * `untracked` (neither held nor watched). Lets the chart's empty line say
 * which, instead of promising a chart that will never come.
 */
export type StockHistoryStatus = 'tracked' | 'overCap' | 'untracked';
export function stockHistoryStatus(state: Pick<GameState, 'stocks'>, symbol: string): StockHistoryStatus {
  if (typeof symbol !== 'string' || symbol.length === 0) return 'untracked';
  const sym = symbol.toUpperCase();
  if (trackedStockSymbols(state).includes(sym)) return 'tracked';
  const held = (state.stocks?.holdings ?? []).some(
    (h) => h && (h.shares ?? 0) > 0 && typeof h.symbol === 'string' && h.symbol.toUpperCase() === sym,
  );
  const watched = (state.stocks?.watchlist ?? []).some((w) => typeof w === 'string' && w.toUpperCase() === sym);
  return held || watched ? 'overCap' : 'untracked';
}

/** Record one week. Returns a new object; `prev` is never mutated. */
export function recordWeek(prev: LifeHistory | undefined, sample: HistorySample): LifeHistory {
  const next: LifeHistory = {};
  for (const key of CORE_SERIES_KEYS) {
    const raw = sample[key];
    const prior = prev?.[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      next[key] = pushPoint(prior, sample.week, roundTo(raw, DIGITS[key]));
    } else if (prior) {
      // Not sampled this week (no company yet, say): keep what there is, but
      // still drop anything at or after this week so a rewind cannot leave a
      // "future" point behind.
      const kept = cleanSeries(prior).filter((p) => p[0] < sample.week);
      if (kept.length > 0) next[key] = kept;
    }
  }
  const prices = sample.stockPrices ?? {};
  const symbols = Object.keys(prices).slice(0, HISTORY_MAX_STOCK_SERIES);
  if (symbols.length > 0) {
    const stocks: Record<string, HistoryPoint[]> = {};
    for (const sym of symbols) {
      const price = prices[sym];
      const series = pushPoint(prev?.stocks?.[sym], sample.week, roundTo(price, STOCK_DIGITS));
      if (series.length > 0) stocks[sym] = series;
    }
    if (Object.keys(stocks).length > 0) next.stocks = stocks;
  }
  return next;
}

/**
 * Keep only the points at or before `maxWeek`. What a rewind does to the live
 * buffer: the restored life keeps the weeks it actually lived up to that point
 * (as far back as the live buffer still reaches) and nothing after it.
 * Returns `undefined` when nothing is left, which is "no history yet".
 */
export function truncateHistory(history: LifeHistory | undefined, maxWeek: number): LifeHistory | undefined {
  if (!history || typeof history !== 'object') return undefined;
  if (!Number.isFinite(maxWeek)) return history;
  const keep = (s: unknown) => cleanSeries(s).filter((p) => p[0] <= maxWeek);
  const out: LifeHistory = {};
  for (const key of CORE_SERIES_KEYS) {
    const s = keep(history[key]);
    if (s.length > 0) out[key] = s;
  }
  if (history.stocks && typeof history.stocks === 'object') {
    const stocks: Record<string, HistoryPoint[]> = {};
    for (const [sym, series] of Object.entries(history.stocks)) {
      const s = keep(series);
      if (s.length > 0) stocks[sym] = s;
    }
    if (Object.keys(stocks).length > 0) out.stocks = stocks;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const toPoints = (series: unknown): SeriesPoint[] =>
  cleanSeries(series).map(([week, value]) => ({ week, value }));

/** A core series as chart points, oldest first. Empty when there is none. */
export function readSeries(history: LifeHistory | undefined, key: CoreSeriesKey): SeriesPoint[] {
  return toPoints(history?.[key]);
}

/** A stock's recorded prices as chart points, oldest first. */
export function readStockSeries(history: LifeHistory | undefined, symbol: string): SeriesPoint[] {
  if (!history?.stocks || typeof symbol !== 'string') return [];
  return toPoints(history.stocks[symbol.toUpperCase()] ?? history.stocks[symbol]);
}
