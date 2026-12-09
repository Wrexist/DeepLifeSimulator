/**
 * Chapter 5 "Perfect Stat".
 *  - UX-10: the copy said "any stat" while only health, happiness and fitness
 *    are checked. The description is now built from the checked keys.
 *  - LIFE-10: the tick judges chapters after the week's decay, so a goal the
 *    card showed done at 100 health could fail on Next Week.
 *    `withStartOfWeekPeakStats` is the judging state that keeps the start-of-
 *    week value for those keys.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import {
  LIFE_CHAPTERS,
  PERFECT_STAT_KEYS,
  withStartOfWeekPeakStats,
} from '@/lib/progress/lifeChapters';
import { applyChapterProgress } from '@/contexts/game/actions/weekly/applyChapterProgress';

const ch5 = LIFE_CHAPTERS.find((c) => c.id === 'ch5_legacy')!;
const goal = ch5.goals.find((g) => g.id === 'ch5_max_stat')!;

const withStats = (patch: Partial<GameState['stats']>): GameState => {
  const base = createTestGameState();
  return {
    ...base,
    stats: { ...base.stats, health: 50, happiness: 50, fitness: 50, energy: 50, reputation: 50, ...patch },
  };
};

describe('UX-10: Perfect Stat names exactly the stats it checks', () => {
  it('the description lists each checked key', () => {
    for (const key of PERFECT_STAT_KEYS) expect(goal.description).toContain(key);
    expect(goal.description).not.toMatch(/any stat/i);
  });

  it.each(PERFECT_STAT_KEYS.map((k) => [k]))('%s at 100 completes it', (key) => {
    expect(goal.checkComplete(withStats({ [key]: 100 }))).toBe(true);
  });

  it('energy or reputation at 100 does not, and the copy does not name them', () => {
    expect(goal.checkComplete(withStats({ energy: 100, reputation: 100 }))).toBe(false);
    expect(goal.description).not.toMatch(/energy|reputation/i);
  });
});

describe('LIFE-10: judged on the start-of-week value', () => {
  it('a stat that hit 100 before decay still counts', () => {
    const afterDecay = withStats({ health: 98.8 });
    expect(goal.checkComplete(afterDecay)).toBe(false);
    const judged = withStartOfWeekPeakStats(afterDecay, { health: 100, happiness: 50, fitness: 50 });
    expect(goal.checkComplete(judged)).toBe(true);
  });

  it('never lowers a stat that rose during the week, and leaves other stats alone', () => {
    const end = withStats({ fitness: 100, energy: 10 });
    const judged = withStartOfWeekPeakStats(end, { health: 40, happiness: 40, fitness: 90 });
    expect(judged.stats.fitness).toBe(100);
    expect(judged.stats.health).toBe(50);
    expect(judged.stats.energy).toBe(10);
  });

  it('completes Chapter 5 on the tick when the stat was 100 at the start of the week', () => {
    const base = createTestGameState();
    const endOfWeek: GameState = {
      ...base,
      lifeStartWeek: 0,
      weeksLived: 200,
      completedChapters: LIFE_CHAPTERS.filter((c) => c.id !== 'ch5_legacy').map((c) => c.id),
      prestigeAvailable: true,
      loans: [],
      stats: { ...base.stats, money: 500_000, health: 98.8, happiness: 60, fitness: 60 },
      family: { ...base.family, children: [{ id: 'kid' } as never] },
    } as GameState;
    // The other three goals are met; only the stat decay stands in the way.
    const others = ch5.goals.filter((g) => g.id !== 'ch5_max_stat');
    for (const g of others) expect([g.id, g.checkComplete(endOfWeek)]).toEqual([g.id, true]);

    expect(applyChapterProgress({ state: endOfWeek }).newlyCompleted).toEqual([]);
    const judged = withStartOfWeekPeakStats(endOfWeek, { health: 100, happiness: 60, fitness: 60 });
    expect(applyChapterProgress({ state: judged }).newlyCompleted).toEqual(['ch5_legacy']);
  });
});
