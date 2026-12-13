/**
 * PLAY-5: the portfolio's "this week" figure credited the whole week's price
 * move to shares bought minutes ago.
 */
import { portfolioWeekChangeFor, formatSignedMoney, formatSignedPct, formatStripMoney } from '@/components/mobile/StocksApp';

const W = 200;

describe('portfolioWeekChangeFor', () => {
  it('a holding bought this week at the current price has no week change', () => {
    const price = 53.13;
    const holdings = [{ symbol: 'KO', shares: 1000 / price, currentPrice: price }];
    const lastWeek = { KO: { price: price / 1.05 } };
    const orders = [{ symbol: 'KO', side: 'buy', status: 'filled', amount: 1000, filledPrice: price, filledWeek: W }];
    expect(portfolioWeekChangeFor(holdings, lastWeek, orders, W)).toBeCloseTo(0, 6);
  });

  it('a holding from before the tick still moves with last week\'s price', () => {
    const holdings = [{ symbol: 'KO', shares: 10, currentPrice: 105 }];
    const lastWeek = { KO: { price: 100 } };
    const orders = [{ symbol: 'KO', side: 'buy', status: 'filled', amount: 1000, filledPrice: 100, filledWeek: W - 3 }];
    expect(portfolioWeekChangeFor(holdings, lastWeek, orders, W)).toBeCloseTo(50, 6);
  });

  it('a top-up splits old and new shares', () => {
    // 10 old shares (last week 100) + 10 bought now at 105.
    const holdings = [{ symbol: 'KO', shares: 20, currentPrice: 105 }];
    const lastWeek = { KO: { price: 100 } };
    const orders = [{ symbol: 'KO', side: 'buy', status: 'filled', amount: 1050, filledPrice: 105, filledWeek: W }];
    expect(portfolioWeekChangeFor(holdings, lastWeek, orders, W)).toBeCloseTo(50, 6);
  });
});

describe('signed P/L format', () => {
  it('prints a rounded-zero amount as "$0" with no sign', () => {
    expect(formatSignedMoney(-0.3)).toBe('$0');
    expect(formatSignedMoney(0.4)).toBe('$0');
    expect(formatSignedPct(-0.0002)).toBe('0.0%');
  });

  it('keeps signs on real moves', () => {
    expect(formatSignedMoney(50)).toBe('+$50');
    expect(formatSignedMoney(-20)).toBe('-$20');
    expect(formatSignedPct(0.0529)).toBe('+5.3%');
  });
});

// Acceptance §4: the portfolio strip's Unrealized tile read "-$185…" - a
// quarter-width tile cannot hold "-$185.09K". The strip format is bounded.
describe('formatStripMoney (the portfolio stat strip)', () => {
  it('keeps every value short enough for a quarter-width tile', () => {
    expect(formatStripMoney(-185_090, true)).toBe('-$185K');
    expect(formatStripMoney(1_370_000)).toBe('$1.37M');
    expect(formatStripMoney(3_370, true)).toBe('+$3,370');
    for (const n of [-185_090.55, 9_999_999, -123_456_789, 999_999_999_999, 7_500]) {
      expect(formatStripMoney(n, true).length).toBeLessThanOrEqual(8);
    }
  });

  it('reads $0 with no sign under a dollar, and never NaN', () => {
    expect(formatStripMoney(0.4, true)).toBe('$0');
    expect(formatStripMoney(-0.3, true)).toBe('$0');
    expect(formatStripMoney(Number.NaN)).toBe('$0');
  });
});
