/**
 * The bank's sponsored bonus scales off what the player is WORTH, with a floor.
 *
 * It used to read `stats.money` alone, floored at $50 and capped at $5,000.
 * Cash is the worst available proxy for progress: a player with $40M in
 * property, companies and stock but $300 in the wallet — an entirely normal
 * late-game shape, since idle cash earns nothing — was offered **$50** to watch
 * an ad. `AdRewardOrb` had already been fixed to scale off
 * `max(netWorth, cash) × 1.5%`, so the game shipped two cash ad rewards on
 * scales three orders of magnitude apart.
 *
 * Now: `netWorth × 0.2%`, floored at $300 (lowered from $2,000 by jury decision
 * D7: the floor was ~18 weeks of the $110 starting wage), capped at $25,000.
 * The rate was 2% until BAL-1 (swarm pass 2, 2026-12-09): 2% of net worth a
 * week compounds at ~180% a year, and one claim a week paid an average
 * janitor 10.4x his career's salary over 150 weeks.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { GameState } from '@/contexts/game/types';
import {
  getAdCashBonusAmount,
  AD_CASH_BONUS_MIN,
  AD_CASH_BONUS_MAX,
  AD_CASH_BONUS_RATE,
} from '@/contexts/game/actions/BankingActions';
import { netWorth } from '@/lib/progress/achievements';

const withState = (over: Partial<GameState>): GameState => {
  const base = createTestGameState();
  return { ...base, ...over };
};

const withCash = (money: number): GameState => {
  const base = createTestGameState();
  return { ...base, stats: { ...base.stats, money } };
};

describe('the floor', () => {
  it('never pays less than the minimum, however poor the player is', () => {
    for (const money of [0, 1, 500, 1_500]) {
      expect(getAdCashBonusAmount(withCash(money))).toBe(AD_CASH_BONUS_MIN);
    }
  });

  it('is $300 (D7: was $2,000, ~18 weeks of the $110 starting wage)', () => {
    expect(AD_CASH_BONUS_MIN).toBe(300);
  });

  it('a fresh life is quoted the $300 floor, not $2,000', () => {
    const fresh = createTestGameState();
    expect(getAdCashBonusAmount(fresh)).toBe(300);
  });

  it('the percentage takes over from the floor at ~$150k of worth', () => {
    expect(getAdCashBonusAmount(withCash(140_000))).toBe(AD_CASH_BONUS_MIN);
    expect(getAdCashBonusAmount(withCash(200_000))).toBe(400);
  });

  it('survives a corrupt save rather than throwing into a button label', () => {
    const broken = withState({
      stats: { ...createTestGameState().stats, money: NaN },
      realEstate: null as never,
      companies: undefined as never,
    });
    expect(getAdCashBonusAmount(broken)).toBe(AD_CASH_BONUS_MIN);
  });
});

describe('it scales with everything that has worth, not just cash', () => {
  it('a property-rich, cash-poor player is paid on the property', () => {
    // The exact case the old formula got wrong: $50 offered to a millionaire.
    const base = createTestGameState();
    const rich: GameState = {
      ...base,
      stats: { ...base.stats, money: 300 },
      realEstate: [
        { id: 'p1', name: 'Tower', price: 20_000_000, type: 'apartment' } as never,
      ],
    };

    const worth = netWorth(rich);
    expect(worth).toBeGreaterThan(19_000_000);
    // Scales off worth, not the $300 in the wallet.
    expect(getAdCashBonusAmount(rich)).toBeGreaterThan(AD_CASH_BONUS_MIN);
    expect(getAdCashBonusAmount(rich)).toBe(
      Math.min(AD_CASH_BONUS_MAX, Math.round((worth * AD_CASH_BONUS_RATE) / 10) * 10),
    );
  });

  it('pays the stated rate in the band between floor and cap', () => {
    // $1M cash → 0.2% = $2,000, comfortably inside both bounds.
    expect(getAdCashBonusAmount(withCash(1_000_000))).toBe(2_000);
  });

  it('rises monotonically with worth', () => {
    const amounts = [0, 100_000, 1_000_000, 5_000_000].map((m) =>
      getAdCashBonusAmount(withCash(m)),
    );
    for (let i = 1; i < amounts.length; i += 1) {
      expect(amounts[i]).toBeGreaterThanOrEqual(amounts[i - 1]);
    }
  });

  it('a mortgage backed by a property does not bury a cash-rich wallet', () => {
    // A cash-rich, mortgage-heavy player: $1M cash, a $5M home, a $5M loan on
    // it. Net worth nets the loan against the home and keeps the cash, so the
    // bonus is still 0.2% of the $1M. Same base AdRewardOrb uses.
    const base = createTestGameState();
    const mortgaged: GameState = {
      ...base,
      stats: { ...base.stats, money: 1_000_000 },
      realEstate: [{ id: 'home', name: 'Home', price: 5_000_000, currentValue: 5_000_000, owned: true } as never],
      loans: [{ id: 'L', remaining: 5_000_000 } as never],
    };
    expect(getAdCashBonusAmount(mortgaged)).toBe(2_000); // 0.2% of the $1M cash
  });

  it('borrowed cash with nothing behind it does not count (exploit sweep 2026-10-19)', () => {
    // $1M cash that is all borrowed: net worth ~0, cash net of debt 0, so the
    // bonus is the floor. Counting it paid a share of any loan, then the loan was
    // prepaid the same week.
    const base = createTestGameState();
    const borrowed: GameState = {
      ...base,
      stats: { ...base.stats, money: 1_000_000 },
      loans: [{ id: 'L', remaining: 1_000_000 } as never],
    };
    expect(netWorth(borrowed)).toBeLessThan(1_000_000);
    expect(getAdCashBonusAmount(borrowed)).toBe(AD_CASH_BONUS_MIN);
  });
});

describe('the ceiling', () => {
  it('caps the payout', () => {
    expect(getAdCashBonusAmount(withCash(10_000_000_000))).toBe(AD_CASH_BONUS_MAX);
  });

  it('is $25,000 at 0.2% (BAL-1), binding from $12.5M of worth', () => {
    expect(AD_CASH_BONUS_RATE).toBe(0.002);
    expect(AD_CASH_BONUS_MAX).toBe(25_000);
    expect(getAdCashBonusAmount(withCash(12_500_000))).toBe(25_000);
  });

  // BAL-1 relaxed this on purpose: the two caps used to be equal ($500k). The
  // orb now pays 0.3% to a $50k cap and the bank 0.2% to $25k. What still
  // holds is the shape - both scale off net worth at a fraction of a percent a
  // week, and the orb (offered less often) never caps BELOW the bank.
  const orbSource = () =>
    require('fs').readFileSync(require('path').join(__dirname, '../../components/AdRewardOrb.tsx'), 'utf8') as string;
  const orbConst = (name: string): number => {
    const m = new RegExp(`const ${name} = ([\\d_.]+);`).exec(orbSource());
    expect(m).not.toBeNull();
    return Number(m![1].replace(/_/g, ''));
  };

  it('the orb is on the same sub-1% scale and never caps below the bank', () => {
    expect(orbConst('REWARD_PCT')).toBe(0.003);
    expect(orbConst('REWARD_MAX')).toBe(50_000);
    expect(orbConst('REWARD_MAX')).toBeGreaterThanOrEqual(AD_CASH_BONUS_MAX);
    // Neither may compound faster than ~1% of net worth a week again.
    expect(orbConst('REWARD_PCT')).toBeLessThan(0.01);
    expect(AD_CASH_BONUS_RATE).toBeLessThan(0.01);
  });
});

describe('the quoted number is the paid number', () => {
  it('the Bank row reads the amount from this same helper', () => {
    // A reward that advertises one figure and grants another is the shape of
    // every silent-rejection finding in this repo. Both bank apps render the
    // one shared row (APP-3), so the quote lives there.
    const src = require('fs').readFileSync(
      require('path').join(__dirname, '../../components/banking/AdCashBonusRow.tsx'),
      'utf8',
    ) as string;
    expect(src).toMatch(/const amount = getAdCashBonusAmount\(gameState\)/);
    expect(src).toMatch(/\+\$\{?formatMoney\(amount\)/);
  });
});
