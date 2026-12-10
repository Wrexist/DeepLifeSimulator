/**
 * The Statistics app's longevity card reads the old-age pivot the death roll
 * uses (72-96), not the raw 37-125 expectancy model. A healthy life used to
 * read "125y" while its old-age roll started at 92 at the latest (96 since E1).
 */
import {
  oldAgeOutlook,
  longevityPivot,
  calculateLifeExpectancy,
  LONGEVITY_PIVOT_MIN,
  LONGEVITY_PIVOT_MAX,
  CHRONIC_DISEASE_PIVOT_YEARS,
} from '../lifeExpectancy';
import { createDiseaseFromTemplate, getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const life = (health: number, happiness: number, fitness: number, age = 30, extra: Partial<GameState> = {}): GameState => {
  const base = createTestGameState({
    stats: { health, happiness, fitness, energy: 50, money: 1000, reputation: 50, gems: 0 },
    ...extra,
  });
  return { ...base, date: { ...base.date, age } };
};

describe('oldAgeOutlook', () => {
  it('shows exactly the pivot the death roll uses, never the raw expectancy', () => {
    const s = life(100, 100, 90);
    expect(calculateLifeExpectancy(s).totalLifeExpectancy).toBeGreaterThan(LONGEVITY_PIVOT_MAX);
    const outlook = oldAgeOutlook(s);
    expect(outlook.startsAt).toBe(Math.round(longevityPivot(s)));
    expect(outlook.startsAt).toBeLessThanOrEqual(LONGEVITY_PIVOT_MAX);
    expect(outlook.startsAt).toBeGreaterThanOrEqual(LONGEVITY_PIVOT_MIN);
  });

  it('counts the years until the pivot, and 0 once past it', () => {
    const young = oldAgeOutlook(life(80, 80, 50, 30));
    expect(young.yearsUntil).toBe(young.startsAt - 30);
    expect(oldAgeOutlook(life(80, 80, 50, 99)).yearsUntil).toBe(0);
  });

  it('gives each stat a direction, not a raw-scale year count', () => {
    const good = oldAgeOutlook(life(90, 90, 85));
    expect([good.health, good.mood, good.fitness]).toEqual(['helps', 'helps', 'helps']);
    const bad = oldAgeOutlook(life(10, 10, 5));
    expect([bad.health, bad.mood, bad.fitness]).toEqual(['hurts', 'hurts', 'hurts']);
    expect(oldAgeOutlook(life(50, 50, 40)).health).toBe('neutral');
  });

  it('states the chronic illness cost in pivot years', () => {
    const base = life(80, 80, 50, 30);
    const sick: GameState = { ...base, diseases: [createDiseaseFromTemplate(getDiseaseTemplate('diabetes')!, base.weeksLived)] };
    expect(oldAgeOutlook(sick).chronicYears).toBe(CHRONIC_DISEASE_PIVOT_YEARS);
    expect(oldAgeOutlook(life(80, 80, 50)).chronicYears).toBe(0);
  });
});
