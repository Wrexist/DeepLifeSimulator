/**
 * VIS2 pass-2 visual audit: pure display rules behind the fixed screens.
 *
 * Each block pins one finding so the screen cannot drift back:
 * VIS2-1 (HUD cash chip floored to the unit), VIS2-14 (achievement count),
 * VIS2-15 (two-point sparkline), VIS2-16 (raw contact slugs), VIS2-22 (the
 * money modal repeating its own number), VIS2-26 (signed zeros) and VIS2-27
 * (peak below current net worth).
 */
import { formatAnimatedMoneyValue } from '@/components/ui/AnimatedMoney';
import { formatMoney } from '@/utils/moneyFormatting';
import { summariseAchievements } from '@/components/AchievementsSummaryCard';
import { sparklineHeights, MIN_SPARKLINE_POINTS } from '@/components/crypto/PriceChart';
import { contactTagLabel, aggregateContacts } from '@/lib/contacts/aggregator';
import { exactMoneyLine } from '@/components/MoneyBreakdownModal';
import { signedMoney, signedCount } from '@/utils/signedAmount';
import { resolvePeakNetWorth } from '@/components/computer/StatisticsApp';
import { createTestGameState } from '../helpers/createTestGameState';

describe('VIS2-1: the AnimatedMoney default formatter matches formatMoney (the HUD cash chip now uses formatHudMoney, see hudCashNoEllipsis)', () => {
  it.each([2_995_000, 1_999_999, 19_999, 1_500, 0, -45_678, 3_000_000_000])('%p matches formatMoney', (v) => {
    expect(formatAnimatedMoneyValue(v)).toBe(formatMoney(v, false));
  });

  it('no longer floors to the unit', () => {
    expect(formatAnimatedMoneyValue(1_999_999)).not.toBe('1M');
    expect(formatAnimatedMoneyValue(19_999)).not.toBe('19K');
  });
});

describe('VIS2-14: "unlocked" counts claimed achievements only, like Profile', () => {
  it('a complete-but-unclaimed achievement is claimable, not unlocked', () => {
    const list = [
      { id: 'a', claimed: false, progress: 1 },
      { id: 'b', claimed: false, progress: 1 },
      { id: 'c', claimed: true, progress: 1 },
      { id: 'd', claimed: false, progress: 0.4 },
    ];
    const s = summariseAchievements(list);
    // Profile: liveAchievements.filter(a => a.claimed).length
    expect(s.completed).toBe(list.filter((a) => a.claimed).length);
    expect(s.completed).toBe(1);
    expect(s.claimableCount).toBe(2);
    expect(s.total).toBe(4);
  });
});

describe('VIS2-15: the crypto sparkline', () => {
  it('needs several points before drawing', () => {
    expect(MIN_SPARKLINE_POINTS).toBeGreaterThanOrEqual(6);
  });

  it('the lowest bar is a visible stub, not a sliver', () => {
    const h = sparklineHeights([100, 110, 105, 120, 90, 95]);
    expect(Math.min(...h)).toBeGreaterThan(0.05);
    expect(Math.max(...h)).toBeCloseTo(1, 6);
  });

  it('a flat series draws a half-height band', () => {
    expect(sparklineHeights([5, 5, 5, 5, 5, 5])).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  });
});

describe('VIS2-16: contact tags render as labels', () => {
  it('maps the known slugs', () => {
    expect(contactTagLabel('living-together')).toBe('Lives with you');
    expect(contactTagLabel('expecting')).toBe('Expecting');
    expect(contactTagLabel('engaged')).toBe('Engaged');
  });

  it('never shows an unmapped slug raw', () => {
    expect(contactTagLabel('some-new_tag')).toBe('Some new tag');
  });

  it('every tag the aggregator can emit for a partner has a label', () => {
    const state = createTestGameState({
      relationships: [
        {
          id: 'sp-1',
          name: 'Sam',
          type: 'spouse',
          relationshipScore: 80,
          personality: 'kind',
          gender: 'female',
          age: 30,
          livingTogether: true,
          isPregnant: true,
        },
      ],
    });
    const spouse = aggregateContacts(state).find((c) => c.id === 'sp-1');
    expect(spouse?.tags.map(contactTagLabel)).toEqual(['Lives with you', 'Expecting']);
  });
});

describe('VIS2-22: the exact line only appears when the headline abbreviated', () => {
  it('no duplicate under an unabbreviated figure', () => {
    expect(exactMoneyLine(1_500)).toBeUndefined();
    expect(exactMoneyLine(0)).toBeUndefined();
    expect(exactMoneyLine(10_000)).toBeUndefined();
  });

  it('cents under an abbreviated figure', () => {
    expect(exactMoneyLine(1_234_567)).toBe('$1,234,567.00');
  });
});

describe('VIS2-26: zero has no sign', () => {
  it('money', () => {
    expect(signedMoney(0, 'in')).toEqual({ text: '$0', isZero: true });
    expect(signedMoney(0, 'out')).toEqual({ text: '$0', isZero: true });
    expect(signedMoney(0.4, 'out').text).toBe('$0');
    expect(signedMoney(NaN, 'in').text).toBe('$0');
    expect(signedMoney(250, 'in')).toEqual({ text: '+$250', isZero: false });
    expect(signedMoney(250, 'out')).toEqual({ text: '-$250', isZero: false });
  });

  it('counts', () => {
    expect(signedCount(0, 'out')).toEqual({ text: '0', isZero: true });
    expect(signedCount(3, 'out').text).toBe('-3');
    expect(signedCount(3, 'in').text).toBe('+3');
  });
});

describe('VIS2-27: peak net worth is never below the live figure', () => {
  it('uses the live figure when the stored peak lags it', () => {
    expect(resolvePeakNetWorth(3_411_000, 3_421_823)).toEqual({ value: 3_421_823, isLive: true });
  });

  it('keeps the stored peak when it is higher', () => {
    expect(resolvePeakNetWorth(5_000_000, 3_421_823)).toEqual({ value: 5_000_000, isLive: false });
  });
});
