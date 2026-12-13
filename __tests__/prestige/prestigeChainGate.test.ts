/**
 * LATE-1: a carried family business re-qualified every new life for prestige at
 * week 0, so prestige could be chained back-to-back (level 0 -> 8, ~300k points,
 * the "within 3 weeks" speed achievements) without playing.
 * LATE-8: the prestige record's `weeksLived` was the absolute counter, not the
 * weeks played in the life.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { executePrestige } from '@/lib/prestige/prestigeExecution';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { inheritedFamilyBusinessIds, prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { netWorth } from '@/lib/progress/achievements';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';

const BANK_WEEKLY = 1_000_000; // $52M of net worth through `weeklyIncome x 52`

function dynastyLife(): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 600,
    lifeStartWeek: 0,
    stats: { ...base.stats, money: 1_000 },
    bankSavings: 0,
    loans: [],
    realEstate: [],
    // Founded in this life: it carries a `foundedWeek`, so it counts.
    companies: [{ id: 'fam_bank', name: 'Family Bank', weeklyIncome: BANK_WEEKLY, foundedWeek: 10, employees: 200 } as never],
    familyBusinesses: [{ companyId: 'fam_bank', foundedGeneration: 1, generationsHeld: 0, brandValue: 0, reputation: 50 }],
  });
}

describe('LATE-1 - a carried family business does not re-qualify a new life for prestige', () => {
  it('the first life, which built the business, prestiges normally', () => {
    const life = dynastyLife();
    expect(inheritedFamilyBusinessIds(life)).toEqual([]);
    expect(prestigeNetWorth(life)).toBe(netWorth(life));
    const next = executePrestige(life, 'reset');
    expect(next).not.toBe(life);
    expect(next.prestige?.prestigeLevel).toBe(1);
  });

  it('the next life cannot prestige again at week 0 on the inherited business', () => {
    const next = executePrestige(dynastyLife(), 'reset');
    // The business came along, and raw net worth is still far over the bar...
    expect(next.companies.some((c) => c.id === 'fam_bank')).toBe(true);
    expect(netWorth(next)).toBeGreaterThan(getPrestigeThreshold(1));
    // ...but none of it was earned in this life.
    expect(inheritedFamilyBusinessIds(next)).toEqual(['fam_bank']);
    expect(prestigeNetWorth(next)).toBeLessThan(getPrestigeThreshold(1));

    const again = executePrestige(next, 'reset');
    expect(again).toBe(next); // no-op: same reference, no level, no points, no achievements
    expect(next.prestige?.prestigeLevel).toBe(1);
  });

  it('the cash the inherited business pays during the life does count', () => {
    const next = executePrestige(dynastyLife(), 'reset');
    const played: GameState = {
      ...next,
      weeksLived: (next.weeksLived ?? 0) + 20,
      stats: { ...next.stats, money: getPrestigeThreshold(1) + 1 },
    };
    const after = executePrestige(played, 'reset');
    expect(after).not.toBe(played);
    expect(after.prestige?.prestigeLevel).toBe(2);
  });

  it('points are paid on the earned figure, not the inherited company', () => {
    const next = executePrestige(dynastyLife(), 'reset');
    const played: GameState = {
      ...next,
      weeksLived: (next.weeksLived ?? 0) + 20,
      stats: { ...next.stats, money: getPrestigeThreshold(1) + 1 },
    };
    const record = executePrestige(played, 'reset').prestige!.prestigeHistory.slice(-1)[0];
    // The record keeps the honest full net worth...
    expect(record.netWorthAtPrestige).toBe(netWorth(played));
    // ...while the same life without the inherited company pays the same points.
    const withoutCompany: GameState = { ...played, companies: played.companies.filter((c) => c.id !== 'fam_bank'), familyBusinesses: [] };
    const recordWithout = executePrestige(withoutCompany, 'reset').prestige!.prestigeHistory.slice(-1)[0];
    // companyBonus still counts the company (50 x multiplier); the $52M is gone.
    expect(record.prestigePointsEarned - recordWithout.prestigePointsEarned).toBeLessThan(200);
  });
});

describe('LATE-8 - the prestige record counts the weeks of THIS life', () => {
  it('an heir who took over at 30 and played 100 weeks records 100', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      weeksLived: 624 + 100,
      lifeStartWeek: 624,
      date: { ...base.date, age: 32 },
      stats: { ...base.stats, money: getPrestigeThreshold(0) + 1_000_000 },
    });
    const record = executePrestige(state, 'reset').prestige!.prestigeHistory.slice(-1)[0];
    expect(record.weeksLived).toBe(weeksInThisLife(state));
    expect(record.weeksLived).toBe(100);
  });
});
