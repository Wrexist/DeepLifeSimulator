/**
 * Juror P2-6: a held or watched symbol past the 12-series cap is not
 * recorded, so its chart must not promise "after 2 weeks of data" forever.
 */
import { HISTORY_MAX_STOCK_SERIES, stockHistoryStatus, trackedStockSymbols } from '@/lib/history/ring';
import { stockChartEmptyText } from '@/components/mobile/StocksApp';
import { createTestGameState } from '../helpers/createTestGameState';

function withWatchlist(n: number) {
  const base = createTestGameState();
  return createTestGameState({
    stocks: {
      ...(base.stocks ?? { watchlist: [] }),
      holdings: [{ symbol: 'tsla', shares: 2, averagePrice: 1, currentPrice: 1 }],
      watchlist: Array.from({ length: n }, (_, i) => `W${i}`),
    },
  });
}

describe('stockHistoryStatus', () => {
  it('tracked, over the cap, or neither held nor watched', () => {
    const state = withWatchlist(20);
    const tracked = trackedStockSymbols(state);
    expect(tracked).toHaveLength(HISTORY_MAX_STOCK_SERIES);
    expect(stockHistoryStatus(state, 'tsla')).toBe('tracked');
    expect(stockHistoryStatus(state, 'W0')).toBe('tracked');
    // The last watched symbol is past the cap: held or watched, not recorded.
    expect(tracked).not.toContain('W19');
    expect(stockHistoryStatus(state, 'W19')).toBe('overCap');
    expect(stockHistoryStatus(state, 'ZZZ')).toBe('untracked');
    expect(stockHistoryStatus(state, '')).toBe('untracked');
  });

  it('the empty line says which, in plain words', () => {
    expect(stockChartEmptyText('tracked')).toBe('Chart after 2 weeks of data');
    const over = stockChartEmptyText('overCap');
    expect(over).toContain('not being recorded');
    expect(over).toContain(String(HISTORY_MAX_STOCK_SERIES));
    expect(over).not.toMatch(/after 2 weeks/);
    expect(stockChartEmptyText('untracked')).toContain('stocks you hold or watch');
    for (const t of [over, stockChartEmptyText('untracked')]) {
      expect(t).not.toMatch(/[!—]/);
    }
  });
});
