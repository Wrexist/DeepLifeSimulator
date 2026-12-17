/**
 * The per-save cost of `history` (v61). The owner approved ~20 KB; this holds
 * the WORST case (every series full, the stock cap reached, large values)
 * under it, and prints the measured figure.
 */
import { HISTORY_CAP, HISTORY_MAX_STOCK_SERIES, recordWeek } from '@/lib/history/ring';
import type { LifeHistory } from '@/contexts/game/types';

const BUDGET_BYTES = 20 * 1024;

function fullHistory(): LifeHistory {
  let h: LifeHistory | undefined;
  const start = 2_000; // a late life: 4-digit weeks
  for (let w = start; w < start + HISTORY_CAP + 10; w++) {
    const prices: Record<string, number> = {};
    for (let i = 0; i < HISTORY_MAX_STOCK_SERIES; i++) prices[`SYM${i}`] = 1234.5678 + w * 0.37 + i;
    h = recordWeek(h, {
      week: w,
      netWorth: 123_456_789_012 + w * 1_234,
      cash: 98_765_432 + w,
      health: 87.4,
      happiness: 63.2,
      energy: 41.9,
      companyRevenue: 1_234_567 + w,
      portfolio: 45_678_901 + w,
      stockPrices: prices,
    });
  }
  return h as LifeHistory;
}

describe('history size budget', () => {
  it(`a full 52-week history stays under ${BUDGET_BYTES / 1024} KB of JSON`, () => {
    const h = fullHistory();
    expect(h.netWorth).toHaveLength(HISTORY_CAP);
    expect(Object.keys(h.stocks ?? {})).toHaveLength(HISTORY_MAX_STOCK_SERIES);
    const bytes = Buffer.byteLength(JSON.stringify(h), 'utf8');
    // jest swallows console output here; `DUMP=<file>` writes the measurement.
    if (process.env.DUMP) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('fs').writeFileSync(process.env.DUMP, `full v61 history = ${bytes} bytes (${(bytes / 1024).toFixed(1)} KB)\n`);
    }
    expect(bytes).toBeLessThan(BUDGET_BYTES);
  });
});
