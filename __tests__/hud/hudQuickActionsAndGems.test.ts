/**
 * HOME-14: HUD quick actions refuse in jail and charge through applyMoneyDelta.
 * HOME-15: the gem count never shows whole thousands that hide a shortfall.
 */
import { applyHudQuickAction, formatGems, quickActionUsedThisWeek } from '@/components/TopStatsBar';
import { createTestGameState } from '../helpers/createTestGameState';

const base = () => {
  const s = createTestGameState();
  return { ...s, weeksLived: 200, stats: { ...s.stats, money: 100, energy: 50, health: 50, happiness: 40 } };
};

describe('applyHudQuickAction', () => {
  it('refuses every action while jailed', () => {
    const prev = { ...base(), jailWeeks: 3 };
    for (const action of ['eat', 'social', 'exercise', 'rest']) {
      expect(applyHudQuickAction(prev, action, { money: -12, health: 7 })).toBe(prev);
    }
  });

  it('charges the meal through applyMoneyDelta: money and the daily summary move together', () => {
    const prev = base();
    const next = applyHudQuickAction(prev, 'eat', { money: -12, health: 7, happiness: 4 });
    expect(next.stats.money).toBe(88);
    expect(next.dailySummary?.moneyChange).toBe((prev.dailySummary?.moneyChange ?? 0) - 12);
    expect(next.stats.health).toBe(57);
    expect(next.settings.quickActionWeeks?.eat).toBe(200);
  });

  it('refuses a meal the player cannot pay for, and a second use in the same week', () => {
    const broke = { ...base(), stats: { ...base().stats, money: 5 } };
    expect(applyHudQuickAction(broke, 'eat', { money: -12, health: 7 })).toBe(broke);
    const once = applyHudQuickAction(base(), 'eat', { money: -12, health: 7 });
    expect(applyHudQuickAction(once, 'eat', { money: -12, health: 7 })).toBe(once);
  });

  it('keeps the NaN-safe weekly gate', () => {
    expect(quickActionUsedThisWeek(undefined, 5)).toBe(false);
    expect(quickActionUsedThisWeek(5, 5)).toBe(true);
    expect(quickActionUsedThisWeek(Number.NaN, 5)).toBe(true);
    expect(quickActionUsedThisWeek(4, Number.NaN)).toBe(true);
  });
});

describe('formatGems', () => {
  it('shows every digit up to 99,999', () => {
    expect(formatGems(14_999)).toBe('14,999');
    expect(formatGems(10_001)).toBe('10,001');
    expect(formatGems(99_999)).toBe('99,999');
  });
  it('then one decimal, rounded down so it never overstates', () => {
    expect(formatGems(100_000)).toBe('100K');
    expect(formatGems(149_999)).toBe('149K');
    expect(formatGems(1_250_000)).toBe('1.2M');
    expect(formatGems(1_999_999)).toBe('1.9M');
    expect(formatGems(2_000_000_000)).toBe('2B');
  });
  it('is safe on junk', () => {
    expect(formatGems(Number.NaN)).toBe('0');
    expect(formatGems(-5)).toBe('0');
  });
});
