/**
 * LATE-3 (swarm pass 2): a large market order lost most of its value to
 * unbounded slippage, and the confirm quoted the mid price.
 *
 * Measured before the fix: a $1B buy filled at ~6x mid (net worth $1.0B ->
 * $163.5M), a $100M buy lost ~50%. The marginal slippage rate is now capped at
 * `MAX_MARGINAL_SLIPPAGE` (25%), so no order pays 25% or more on average, every
 * order below the knee ($25.5M stock / $3.25M crypto) prices exactly as before,
 * and the week's slippage is still path-independent (ECO-2). The trade modals
 * quote the real fill through the same `marketFillPrice` the action uses.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { resolveBuyStockMarket } from '@/contexts/game/actions/StockActions';
import { resolveBuyCryptoMarket } from '@/contexts/game/actions/CryptoTradingActions';
import { MAX_MARGINAL_SLIPPAGE, slippageFraction } from '@/lib/markets/orderBook';
import { DEFAULT_SPREAD } from '@/lib/stocks/orderBook';
import { quoteStockMarketOrder } from '@/components/stocks/StockTradeModal';
import { quoteCryptoMarketOrder } from '@/components/crypto/PlaceOrderModal';

const STOCK = { liquidityCeiling: 1_000_000, slippageCoefficient: 0.005 };
const CRYPTO = { liquidityCeiling: 250_000, slippageCoefficient: 0.01 };

describe('the slippage curve is capped', () => {
  it('no order pays MAX_MARGINAL_SLIPPAGE or more on average, however large', () => {
    for (const n of [1e8, 1e9, 1e11, 9.8e11]) {
      expect(slippageFraction(n, 0, STOCK)).toBeLessThan(MAX_MARGINAL_SLIPPAGE);
      expect(slippageFraction(n, 0, CRYPTO)).toBeLessThan(MAX_MARGINAL_SLIPPAGE);
      expect(slippageFraction(n, 5e8, STOCK)).toBeLessThanOrEqual(MAX_MARGINAL_SLIPPAGE + 1e-12);
    }
    // Was 4.995 (a fill at 6x mid).
    expect(slippageFraction(1e9, 0, STOCK)).toBeGreaterThan(0.2);
  });

  it('orders below the knee price exactly as before (the sizes ECO-2 tuned)', () => {
    for (const n of [2_000_000, 10_000_000, 25_000_000]) {
      expect(slippageFraction(n, 0, STOCK)).toBeCloseTo((n / STOCK.liquidityCeiling - 1) * 0.005, 12);
    }
    for (const n of [500_000, 2_500_000, 3_000_000]) {
      expect(slippageFraction(n, 0, CRYPTO)).toBeCloseTo((n / CRYPTO.liquidityCeiling - 1) * 0.01, 12);
    }
  });

  it('the week still pays the same total however a huge trade is split', () => {
    const whole = 1e9 * slippageFraction(1e9, 0, STOCK);
    let split = 0;
    let prior = 0;
    for (let i = 0; i < 40; i++) {
      split += 2.5e7 * slippageFraction(2.5e7, prior, STOCK);
      prior += 2.5e7;
    }
    expect(split).toBeCloseTo(whole, 2);
  });

  it('a large order still costs more per dollar than a small one (still a size brake)', () => {
    expect(slippageFraction(1e9, 0, STOCK)).toBeGreaterThan(slippageFraction(1e8, 0, STOCK));
    expect(slippageFraction(1e8, 0, STOCK)).toBeGreaterThan(slippageFraction(3e7, 0, STOCK));
  });
});

describe('resolveBuyStockMarket with a late-game fortune', () => {
  it('a $1B buy of a $400 stock fills under mid x (1 + cap + spread), and the modal quote matches', () => {
    const s = createTestGameState({ weeksLived: 1200, stats: { money: 2_000_000_000 } });
    const mid = 400;
    const amount = 1_000_000_000;
    const next = resolveBuyStockMarket(s, 'MSFT', amount, mid);
    expect(next).not.toBe(s);
    const holding = next.stocks!.holdings.find((h) => h.symbol === 'MSFT')!;
    const filled = next.stocks!.orderHistory![0].filledPrice!;
    expect(filled).toBeLessThan(mid * (1 + MAX_MARGINAL_SLIPPAGE + DEFAULT_SPREAD / 2));

    const quote = quoteStockMarketOrder('buy', amount, mid, 0)!;
    expect(quote.fillPrice).toBeCloseTo(filled, 9);
    expect(quote.shares).toBeCloseTo(holding.shares, 6);
    expect(quote.slippageUSD).toBeGreaterThan(0);
    // Value kept is most of the order, not ~17% of it.
    expect(holding.shares * mid).toBeGreaterThan(amount * 0.75);
  });

  it('the quote charges this week\'s prior volume like the action does', () => {
    const s = createTestGameState({ weeksLived: 1200, stats: { money: 2_000_000_000 } });
    const first = resolveBuyStockMarket(s, 'MSFT', 40_000_000, 400);
    const prior = first.stocks!.weekVolume!.bySymbol.MSFT;
    const second = resolveBuyStockMarket(first, 'MSFT', 40_000_000, 400);
    const quote = quoteStockMarketOrder('buy', 40_000_000, 400, prior)!;
    expect(quote.fillPrice).toBeCloseTo(second.stocks!.orderHistory![0].filledPrice!, 9);
  });
});

describe('resolveBuyCryptoMarket with a late-game fortune', () => {
  it('the modal quote equals the committed coin amount', () => {
    const s = createTestGameState({ weeksLived: 1200, stats: { money: 500_000_000 } });
    const coin = s.cryptos[0];
    const amount = 100_000_000;
    const next = resolveBuyCryptoMarket(s, coin.id, amount);
    expect(next).not.toBe(s);
    const gained = next.cryptos.find((c) => c.id === coin.id)!.owned - coin.owned;
    const regime = next.cryptoMarket?.coinMarkets?.[coin.id]?.regime ?? 'stable';
    const quote = quoteCryptoMarketOrder('buy', amount, coin.price, regime, 0)!;
    expect(quote.coins).toBeCloseTo(gained, 6);
    expect(gained * coin.price).toBeGreaterThan(amount * 0.7);
  });
});
