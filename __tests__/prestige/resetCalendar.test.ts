/**
 * SOC-2: a prestige reset counted the years already lived twice. `date.year`
 * is the CURRENT year (the tick advances it), but the reset added the years
 * lived on top, so a reset at 60 in 2067 started the new life in 2110.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { executePrestige } from '@/lib/prestige/prestigeExecution';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { computeWeeksLived } from '@/lib/config/gameConstants';

function sixtyIn2067() {
  return createTestGameState({
    stats: { money: getPrestigeThreshold(0) + 1_000_000 },
    weeksLived: computeWeeksLived(60),
    date: { age: 60, year: 2067, month: 'June', week: 2 },
  });
}

describe('prestige reset calendar (SOC-2)', () => {
  it('starts the new life the January after the old one ended, not decades later', () => {
    const next = executePrestige(sixtyIn2067(), 'reset');
    expect(next.date.age).toBe(18);
    expect(next.date.year).toBe(2068);
  });

  it('does not compound across repeated resets', () => {
    const first = executePrestige(sixtyIn2067(), 'reset');
    const agedAgain = {
      ...first,
      stats: { ...first.stats, money: getPrestigeThreshold(first.prestige?.prestigeLevel ?? 1) + 1_000_000 },
      weeksLived: computeWeeksLived(60),
      date: { ...first.date, age: 60, year: first.date.year + 42 },
    };
    const second = executePrestige(agedAgain, 'reset');
    expect(second.date.year).toBe(2068 + 42 + 1);
  });
});
