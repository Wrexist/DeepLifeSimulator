/**
 * The longevity pivot (2026-08-24 owner-approved balance pass).
 *
 * `calculateLifeExpectancy` was display-only for its whole life while old-age
 * death was a pure function of `age - 80` — a player at 1 health lived exactly
 * as long as one at 100. The death roll now ramps from this pivot. These tests
 * pin the clamp band, the direction (care extends, neglect shortens), and the
 * degrade-to-80 guard.
 */
import {
  longevityPivot,
  pivotFromExpectancy,
  LONGEVITY_PIVOT_MIN,
  LONGEVITY_PIVOT_MAX,
  CHRONIC_DISEASE_PIVOT_YEARS,
  calculateLifeExpectancy,
} from '../lifeExpectancy';
import { createDiseaseFromTemplate, getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const withStats = (health: number, happiness: number, fitness: number): GameState =>
  createTestGameState({
    stats: { health, happiness, fitness, energy: 50, money: 1000, reputation: 50, gems: 0 },
  });

describe('longevityPivot', () => {
  it('a cared-for life ramps later than a neglected one', () => {
    const cared = longevityPivot(withStats(95, 90, 85));
    const neglected = longevityPivot(withStats(10, 10, 5));
    expect(cared).toBeGreaterThan(neglected);
  });

  it('clamps to the [72, 92] band at both extremes', () => {
    // Raw expectancy at 100/100/80+ is ~125; at 0/0/0 it is ~37.
    expect(longevityPivot(withStats(100, 100, 90))).toBe(LONGEVITY_PIVOT_MAX);
    expect(longevityPivot(withStats(0, 0, 0))).toBe(LONGEVITY_PIVOT_MIN);
  });

  it('a middling life sits near the historical 80', () => {
    const pivot = longevityPivot(withStats(50, 50, 40));
    expect(pivot).toBeGreaterThanOrEqual(78);
    expect(pivot).toBeLessThanOrEqual(84);
  });

  it('degrades to the historical 80 on a state the model cannot read', () => {
    expect(longevityPivot(null as never)).toBe(80);
  });

  it('reads the same model the Statistics app displays', () => {
    const state = withStats(80, 70, 60);
    const expectancy = calculateLifeExpectancy(state).totalLifeExpectancy;
    expect(longevityPivot(state)).toBeCloseTo(pivotFromExpectancy(expectancy), 10);
  });
});

/**
 * LATE-13 (swarm pass 2, 2026-12-09): the pivot CLAMPS the raw expectancy
 * (110-125 for ordinary play) to 92, so chronic illness moved nothing for an
 * ordinary life. Illness now costs years after the clamp. Fitness at the
 * ceiling still buys nothing: compressing the top would shorten every healthy
 * life, which is an owner decision, so the healthy pivot is pinned unchanged.
 */
describe('LATE-13 - chronic illness moves the pivot; healthy lives are unchanged', () => {
  it('a healthy life keeps the historical ceiling, fit or not', () => {
    expect(longevityPivot(withStats(100, 98, 1))).toBe(LONGEVITY_PIVOT_MAX);
    expect(longevityPivot(withStats(95, 95, 90))).toBe(LONGEVITY_PIVOT_MAX);
  });

  it('each active chronic illness costs years, a curable one does not', () => {
    const base = withStats(95, 95, 40);
    const diabetes = getDiseaseTemplate('diabetes');
    expect(diabetes?.chronic).toBe(true);
    const sick = { ...base, diseases: [createDiseaseFromTemplate(diabetes!, base.weeksLived)] };
    expect(longevityPivot(base) - longevityPivot(sick)).toBeCloseTo(CHRONIC_DISEASE_PIVOT_YEARS, 5);
    const curable = getDiseaseTemplate('common_cold');
    if (curable && !curable.chronic) {
      const cold = { ...base, diseases: [createDiseaseFromTemplate(curable, base.weeksLived)] };
      expect(longevityPivot(cold)).toBe(longevityPivot(base));
    }
  });

  it('the mapping is the historical clamp: monotonic, 37 -> 72, 80 -> 80, 125 -> 92', () => {
    expect(pivotFromExpectancy(37)).toBe(LONGEVITY_PIVOT_MIN);
    expect(pivotFromExpectancy(80)).toBe(80);
    expect(pivotFromExpectancy(125)).toBe(LONGEVITY_PIVOT_MAX);
    // Inside the band the raw value is read as-is, exactly as before.
    for (const raw of [72, 78, 84, 86, 91]) expect(pivotFromExpectancy(raw)).toBe(raw);
    let prev = -Infinity;
    for (let raw = 30; raw <= 130; raw += 1) {
      const p = pivotFromExpectancy(raw);
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
  });
});
