/**
 * Save v61 `history`: the ring buffers (lib/history/ring.ts), the weekly
 * sample (applyHistory), and what happens at a rewind and a new life.
 */
import {
  HISTORY_CAP,
  HISTORY_MAX_STOCK_SERIES,
  pushPoint,
  readSeries,
  readStockSeries,
  recordWeek,
  trackedStockSymbols,
  truncateHistory,
} from '@/lib/history/ring';
import { applyHistory, historySampleFor } from '@/contexts/game/actions/weekly/applyHistory';
import { createCheckpoint, rewindToCheckpoint } from '@/lib/timeMachine/checkpointSystem';
import { executePrestige } from '@/lib/prestige/prestigeExecution';
import { initialGameState } from '@/contexts/game/initialState';
import { netWorth } from '@/lib/progress/achievements';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState, LifeHistory } from '@/contexts/game/types';
import { validateGameState } from '@/utils/saveValidation';

/** A life that has played `weeks` weeks from `start`, one sample each. */
function played(start: number, weeks: number, extra?: (w: number) => Partial<Parameters<typeof recordWeek>[1]>): LifeHistory | undefined {
  let h: LifeHistory | undefined;
  for (let w = start; w < start + weeks; w++) {
    h = recordWeek(h, { week: w, netWorth: 1000 + w, cash: 500 + w, health: 80, happiness: 70, energy: 60, ...(extra?.(w) ?? {}) });
  }
  return h;
}

describe('ring buffer', () => {
  it('caps every series at 52, keeping the newest, oldest first', () => {
    const h = played(100, 80);
    const nw = readSeries(h, 'netWorth');
    expect(nw).toHaveLength(HISTORY_CAP);
    expect(nw[0].week).toBe(128);
    expect(nw[nw.length - 1]).toEqual({ week: 179, value: 1179 });
    for (let i = 1; i < nw.length; i++) expect(nw[i].week).toBeGreaterThan(nw[i - 1].week);
  });

  it('a re-run of the same week replaces the point rather than duplicating it', () => {
    const once = pushPoint([[1, 5], [2, 6]], 3, 7);
    const twice = pushPoint(once, 3, 7);
    expect(twice).toEqual([[1, 5], [2, 6], [3, 7]]);
  });

  it('ignores non-finite values and never mutates its input', () => {
    const series: [number, number][] = [[1, 5]];
    expect(pushPoint(series, 2, Number.NaN)).toEqual([[1, 5]]);
    pushPoint(series, 2, 9);
    expect(series).toEqual([[1, 5]]);
  });

  it('is deterministic: the same weeks write byte-identical history', () => {
    expect(JSON.stringify(played(10, 60))).toBe(JSON.stringify(played(10, 60)));
  });

  it('rounds to what a chart shows', () => {
    const h = recordWeek(undefined, { week: 1, netWorth: 1234.56, health: 77.7, stockPrices: { TSLA: 101.23456 } });
    expect(h.netWorth).toEqual([[1, 1235]]);
    expect(h.health).toEqual([[1, 78]]);
    expect(h.stocks?.TSLA).toEqual([[1, 101.23]]);
  });

  it('keeps a series the week did not sample (no company this week), but nothing ahead of the week', () => {
    let h = recordWeek(undefined, { week: 1, companyRevenue: 400 });
    h = recordWeek(h, { week: 2 });
    expect(h.companyRevenue).toEqual([[1, 400]]);
  });

  it('bounds the stock series and drops symbols no longer tracked', () => {
    const prices: Record<string, number> = {};
    for (let i = 0; i < 20; i++) prices[`S${i}`] = 10 + i;
    let h = recordWeek(undefined, { week: 1, stockPrices: prices });
    expect(Object.keys(h.stocks ?? {})).toHaveLength(HISTORY_MAX_STOCK_SERIES);
    h = recordWeek(h, { week: 2, stockPrices: { S0: 11 } });
    expect(Object.keys(h.stocks ?? {})).toEqual(['S0']);
    expect(readStockSeries(h, 's0')).toEqual([{ week: 1, value: 10 }, { week: 2, value: 11 }]);
  });
});

describe('trackedStockSymbols', () => {
  it('held first, then watched, upper-cased, deduped, capped', () => {
    const base = createTestGameState();
    const watchlist = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const state = createTestGameState({
      stocks: {
        ...(base.stocks ?? { watchlist: [] }),
        holdings: [
          { symbol: 'tsla', shares: 2, averagePrice: 1, currentPrice: 1 },
          { symbol: 'AAPL', shares: 0, averagePrice: 1, currentPrice: 1 },
        ],
        watchlist: ['TSLA', ...watchlist],
      },
    });
    const out = trackedStockSymbols(state);
    expect(out[0]).toBe('TSLA');
    expect(out).not.toContain('AAPL');
    expect(out).toHaveLength(HISTORY_MAX_STOCK_SERIES);
  });
});

describe('applyHistory (the weekly write)', () => {
  function lifeAt(week: number): GameState {
    const base = createTestGameState({ weeksLived: week });
    return createTestGameState({
      weeksLived: week,
      stats: { ...base.stats, money: 4_321, health: 66, happiness: 55, energy: 44 },
      stocks: {
        ...(base.stocks ?? { watchlist: [] }),
        holdings: [{ symbol: 'TSLA', shares: 3, averagePrice: 100, currentPrice: 120 }],
        watchlist: ['AAPL'],
        savedMarketPrices: { TSLA: { price: 125, dividendYield: 0 }, AAPL: { price: 210.5, dividendYield: 0 } },
      },
    });
  }

  it('samples the post-tick state at its weeksLived, with the canonical net worth', () => {
    const s = lifeAt(300);
    const h = applyHistory(s);
    expect(h.netWorth).toEqual([[300, Math.round(netWorth(s))]]);
    expect(h.cash).toEqual([[300, 4_321]]);
    expect(h.health).toEqual([[300, 66]]);
    expect(h.happiness).toEqual([[300, 55]]);
    expect(h.energy).toEqual([[300, 44]]);
    expect(h.portfolio).toEqual([[300, 375]]);
    expect(h.stocks).toEqual({ TSLA: [[300, 125]], AAPL: [[300, 210.5]] });
    // No company, so no revenue series is started.
    expect(h.companyRevenue).toBeUndefined();
  });

  it('is pure: the same state gives the same sample', () => {
    expect(historySampleFor(lifeAt(301))).toEqual(historySampleFor(lifeAt(301)));
  });
});

describe('rewind and new life', () => {
  it('a checkpoint snapshot carries no history; the rewind truncates the live buffer to the restored week', () => {
    const base = createTestGameState({ weeksLived: 160, lineageId: 'hist-life' });
    const atCheckpoint: GameState = { ...base, history: played(120, 41) };
    const cp = createCheckpoint(atCheckpoint, 'Age 21');
    expect(typeof cp.snapshot === 'object' && cp.snapshot !== null && 'history' in cp.snapshot).toBe(false);
    expect(typeof cp.snapshot).toBe('object');

    const live: GameState = {
      ...atCheckpoint,
      weeksLived: 200,
      history: played(150, 51),
      checkpoints: [cp],
      stats: { ...atCheckpoint.stats, gems: 10_000 },
    };
    const restored = rewindToCheckpoint(live, cp.id);
    expect(restored).not.toBeNull();
    const nw = readSeries(restored!.history, 'netWorth');
    expect(nw.length).toBeGreaterThan(0);
    expect(Math.max(...nw.map((p) => p.week))).toBeLessThanOrEqual(160);
    // What is kept is exactly the live buffer's weeks up to the target.
    expect(nw.map((p) => p.week)).toEqual(Array.from({ length: 11 }, (_, i) => 150 + i));
  });

  it('truncateHistory to before the buffer returns undefined (no history yet)', () => {
    expect(truncateHistory(played(150, 5), 100)).toBeUndefined();
  });

  it('a new life starts with no history (initialGameState carries none; prestige rebuilds from it)', () => {
    expect('history' in initialGameState).toBe(false);
    const base = createTestGameState();
    const rich = createTestGameState({
      weeksLived: 2_000,
      stats: { ...base.stats, money: 250_000_000, reputation: 80 },
      history: played(1_950, 50),
    });
    const next = executePrestige(rich, 'reset');
    expect(next.history).toBeUndefined();
  });
});

describe('validation', () => {
  it('a state carrying history validates (the old "history must be an array" rule skipped the post-tick save)', () => {
    const s = createTestGameState({ history: played(100, 5) });
    const v = validateGameState(s, false);
    expect(v.errors).toEqual([]);
    expect(v.valid).toBe(true);
  });
});
