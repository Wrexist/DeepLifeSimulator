/**
 * Swarm 3, F1a: what a Time Machine rewind restores, and from which checkpoint.
 *
 * ECO-1: a rewind put the snapshot's stock prices into the save while the
 * module-level stock board kept the live ones, so one save had two price sets
 * (buy on one, sell on the other across a relaunch). Crypto had the mirror
 * problem: the live chart history with the snapshot's price. Both markets now
 * stay where they are; the player's POSITION comes back from the snapshot.
 *
 * SAV-2: the year checkpoint was minted on the tick that killed the character
 * whenever that tick crossed a year, so the death screen offered a 500-gem
 * rewind to the dying state (Revive costs 5,000).
 *
 * SAV-3: that checkpoint's "Age N" label ignored a Youth Pill.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { applyAutoCheckpoint } from '@/contexts/game/actions/weekly/applyAutoCheckpoint';
import {
  createCheckpoint,
  isRewindTargetBeforeDeath,
  rewindToCheckpoint,
} from '@/lib/timeMachine/checkpointSystem';
import {
  getStockInfo,
  getStockPricesSnapshot,
  resetStockPrices,
  restoreStockPrices,
} from '@/lib/economy/stockMarket';
import type { GameState } from '@/contexts/game/types';

const WEEKS_PER_YEAR = 52;

function pricesTimes(base: Record<string, { price: number; dividendYield: number }>, factor: number) {
  return Object.fromEntries(
    Object.entries(base).map(([sym, v]) => [sym, { ...v, price: Math.round(v.price * factor * 100) / 100 }]),
  );
}

function coins(price: number, owned: number): GameState['cryptos'] {
  return [{ id: 'btc', symbol: 'BTC', name: 'Bitcoin', price, change: 0, changePercent: 0, owned }];
}

describe('ECO-1: a rewind leaves both markets where they are', () => {
  afterEach(() => resetStockPrices());

  it('the save, the stock board and the holdings agree after a rewind', () => {
    resetStockPrices();
    const then = getStockPricesSnapshot();
    const base = createTestGameState({ weeksLived: 100, lineageId: 'eco1-life' });
    const atCheckpoint: GameState = {
      ...base,
      stocks: {
        ...(base.stocks ?? { watchlist: [] }),
        holdings: [{ symbol: 'TSLA', shares: 10, averagePrice: 100, currentPrice: then.TSLA.price }],
        watchlist: [],
        savedMarketPrices: then,
      },
      cryptos: coins(30_000, 2),
    };
    const cp = createCheckpoint(atCheckpoint, 'Age 19');

    // A year later the board has walked; the tick snapshotted it into the save.
    const now = pricesTimes(then, 0.5);
    restoreStockPrices(now);
    const live: GameState = {
      ...atCheckpoint,
      weeksLived: 152,
      stocks: { ...atCheckpoint.stocks!, holdings: [], savedMarketPrices: now, lastWeekPrices: now },
      cryptos: coins(12_000, 0),
      checkpoints: [cp],
      stats: { ...atCheckpoint.stats, gems: 10_000 },
    };

    const restored = rewindToCheckpoint(live, cp.id);
    expect(restored).not.toBeNull();

    // One price set: what the save holds is what the board trades at.
    const saved = restored!.stocks!.savedMarketPrices!;
    expect(saved.TSLA.price).toBe(now.TSLA.price);
    expect(getStockInfo('TSLA').price).toBe(saved.TSLA.price);
    expect(saved.TSLA.price).not.toBe(then.TSLA.price);

    // The position comes back from the snapshot, valued at today's price.
    expect(restored!.stocks!.holdings).toEqual([
      { symbol: 'TSLA', shares: 10, averagePrice: 100, currentPrice: now.TSLA.price },
    ]);

    // Crypto: snapshot holdings, live price (matches the live chart history).
    expect(restored!.cryptos[0].owned).toBe(2);
    expect(restored!.cryptos[0].price).toBe(12_000);
  });
});

describe('SAV-2: no rewind target from the week of death', () => {
  const deathWeek = 49 * WEEKS_PER_YEAR; // a year boundary

  function dyingTick() {
    const prev = createTestGameState({ weeksLived: deathWeek - 1, lineageId: 'sav2-life' });
    const prevState: GameState = { ...prev, checkpoints: [] };
    const dead: GameState = { ...prevState, weeksLived: deathWeek, showDeathPopup: true, deathReason: 'age' };
    return { prevState, dead };
  }

  it('the year checkpoint is not minted on the tick that killed the character', () => {
    const { prevState, dead } = dyingTick();
    const out = applyAutoCheckpoint({
      prevState,
      newStats: dead.stats,
      nextWeeksLived: deathWeek,
      postTickState: dead,
    });
    expect(out.partial.checkpoints).toEqual([]);
  });

  it('a living character at the same boundary still gets one', () => {
    const { prevState } = dyingTick();
    const alive: GameState = { ...prevState, weeksLived: deathWeek };
    const out = applyAutoCheckpoint({
      prevState,
      newStats: alive.stats,
      nextWeeksLived: deathWeek,
      postTickState: alive,
    });
    expect(out.partial.checkpoints).toHaveLength(1);
  });

  it('an old save that already holds one cannot rewind to it, and an earlier one still works', () => {
    const { dead } = dyingTick();
    const deathCp = createCheckpoint({ ...dead, showDeathPopup: false }, 'Age 67');
    const earlierCp = createCheckpoint({ ...dead, weeksLived: deathWeek - WEEKS_PER_YEAR, showDeathPopup: false }, 'Age 66');
    const live: GameState = {
      ...dead,
      checkpoints: [earlierCp, deathCp],
      stats: { ...dead.stats, gems: 10_000 },
    };

    expect(isRewindTargetBeforeDeath(live, deathCp)).toBe(false);
    expect(isRewindTargetBeforeDeath(live, earlierCp)).toBe(true);
    expect(rewindToCheckpoint(live, deathCp.id)).toBeNull();

    const restored = rewindToCheckpoint(live, earlierCp.id);
    expect(restored?.weeksLived).toBe(deathWeek - WEEKS_PER_YEAR);
    expect(restored?.showDeathPopup).toBe(false);
  });

  it('a living character may rewind to any checkpoint', () => {
    const alive = createTestGameState({ weeksLived: 500 });
    expect(isRewindTargetBeforeDeath({ ...alive, showDeathPopup: false }, { weeksLived: 500 })).toBe(true);
  });
});

describe('SAV-3: the checkpoint label honours a Youth Pill', () => {
  it('labels by the real age, not 18 + weeksLived / 52', () => {
    const weeks = 49 * WEEKS_PER_YEAR; // 18 + 49 = 67 without the pill
    const prev = createTestGameState({ weeksLived: weeks - 1, lineageId: 'sav3-life' });
    const lifeStartWeek = 0;
    const ageOffsetWeeks = 42 * WEEKS_PER_YEAR; // the pill took 42 years off
    const prevState: GameState = { ...prev, checkpoints: [], lifeStartWeek, ageOffsetWeeks };
    const next: GameState = { ...prevState, weeksLived: weeks, date: { ...prevState.date, age: 25 } };
    const out = applyAutoCheckpoint({ prevState, newStats: next.stats, nextWeeksLived: weeks, postTickState: next });
    expect(out.partial.checkpoints?.[0]?.label).toBe('Age 25');
  });

  it('without a pill the label is unchanged', () => {
    const weeks = 10 * WEEKS_PER_YEAR;
    const prev = createTestGameState({ weeksLived: weeks - 1 });
    const prevState: GameState = { ...prev, checkpoints: [], lifeStartWeek: 0 };
    const next: GameState = { ...prevState, weeksLived: weeks };
    const out = applyAutoCheckpoint({ prevState, newStats: next.stats, nextWeeksLived: weeks, postTickState: next });
    expect(out.partial.checkpoints?.[0]?.label).toBe('Age 28');
  });
});
