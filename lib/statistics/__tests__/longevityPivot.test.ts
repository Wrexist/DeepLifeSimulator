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
  LONGEVITY_CLAMP_KNEE,
  LONGEVITY_RAW_MIN,
  LONGEVITY_RAW_MAX,
  CHRONIC_DISEASE_PIVOT_YEARS,
  calculateLifeExpectancy,
} from '../lifeExpectancy';
import { createDiseaseFromTemplate, getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import * as fs from 'fs';
import * as path from 'path';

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

  it('stays inside the [72, 96] band at both extremes', () => {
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
 * LATE-13 (swarm pass 2, 2026-12-09): the pivot CLAMPED the raw expectancy
 * (110-125 for ordinary play) to 92, so chronic illness moved nothing for an
 * ordinary life. Illness now costs years after the mapping.
 */
describe('LATE-13 - chronic illness moves the pivot', () => {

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

  it('the mapping is monotonic: 37 -> 72, 80 -> 80, 92 -> 92, 125 -> 96', () => {
    expect(pivotFromExpectancy(LONGEVITY_RAW_MIN)).toBe(LONGEVITY_PIVOT_MIN);
    expect(pivotFromExpectancy(80)).toBe(80);
    expect(pivotFromExpectancy(92)).toBe(92);
    expect(pivotFromExpectancy(LONGEVITY_RAW_MAX)).toBe(LONGEVITY_PIVOT_MAX);
    // Inside the old band the raw value is read as-is, exactly as before.
    for (const raw of [72, 78, 84, 86, 91]) expect(pivotFromExpectancy(raw)).toBe(raw);
    let prev = -Infinity;
    for (let raw = 30; raw <= 130; raw += 1) {
      const p = pivotFromExpectancy(raw);
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
  });
});

/**
 * E1 (jury pass 2, 2026-12-10): the ceiling is 96. Raw <= 92 keeps the old
 * clamp exactly; raw (92, 125] maps linearly onto (92, 96]. Nobody loses years.
 */
describe('E1 - ceiling 96, fitness buys years, nobody loses', () => {
  /** The pre-E1 mapping, written out so the property cannot drift with the code. */
  const oldClamp = (raw: number) => Math.min(Math.max(raw, 72), 92);

  it('the constants are the ones the jury set', () => {
    expect(LONGEVITY_PIVOT_MIN).toBe(72);
    expect(LONGEVITY_CLAMP_KNEE).toBe(92);
    expect(LONGEVITY_PIVOT_MAX).toBe(96);
  });

  it('for every raw in [37, 125] (step 0.5) the new pivot is never below the old clamp', () => {
    for (let raw = LONGEVITY_RAW_MIN; raw <= LONGEVITY_RAW_MAX; raw += 0.5) {
      expect(pivotFromExpectancy(raw)).toBeGreaterThanOrEqual(oldClamp(raw));
    }
  });

  it('raw <= 92 is exactly the old clamp; raw above the knee is linear onto (92, 96]', () => {
    for (let raw = LONGEVITY_RAW_MIN; raw <= 92; raw += 0.5) {
      expect(pivotFromExpectancy(raw)).toBe(oldClamp(raw));
    }
    expect(pivotFromExpectancy(92 + 33 / 2)).toBeCloseTo(94, 10);
    expect(pivotFromExpectancy(200)).toBe(LONGEVITY_PIVOT_MAX);
    for (let raw = 92.5; raw <= LONGEVITY_RAW_MAX; raw += 0.5) {
      const p = pivotFromExpectancy(raw);
      expect(p).toBeGreaterThan(92);
      expect(p).toBeLessThanOrEqual(96);
    }
  });

  it('the whole life-level pivot never drops either, sick or well', () => {
    const diabetes = getDiseaseTemplate('diabetes')!;
    for (const health of [0, 30, 60, 90, 100]) {
      for (const happiness of [0, 50, 100]) {
        for (const fitness of [0, 40, 65, 90]) {
          const base = withStats(health, happiness, fitness);
          const raw = calculateLifeExpectancy(base).totalLifeExpectancy;
          expect(longevityPivot(base)).toBeGreaterThanOrEqual(oldClamp(raw));
          const sick = { ...base, diseases: [createDiseaseFromTemplate(diabetes, base.weeksLived)] };
          const oldSick = Math.max(72, Math.min(92, oldClamp(raw) - CHRONIC_DISEASE_PIVOT_YEARS));
          expect(longevityPivot(sick)).toBeGreaterThanOrEqual(oldSick);
        }
      }
    }
  });

  it('a fit healthy life now ramps later than an unfit one', () => {
    const unfit = longevityPivot(withStats(95, 95, 0));
    const fit = longevityPivot(withStats(95, 95, 90));
    expect(fit).toBeGreaterThan(unfit);
    expect(unfit).toBeGreaterThan(92);
    expect(fit).toBeLessThanOrEqual(LONGEVITY_PIVOT_MAX);
  });
});

/** The band label in the Statistics app follows the constants, never a literal. */
describe('E1 - the Range label reads the constants', () => {
  it('StatisticsApp builds "Range" from LONGEVITY_PIVOT_MIN/MAX and hard-codes no band', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../../components/computer/StatisticsApp.tsx'), 'utf8');
    const ranges = src.match(/label: 'Range', value: `[^`]*`/g) ?? [];
    expect(ranges.length).toBeGreaterThan(0);
    for (const r of ranges) expect(r).toContain('${LONGEVITY_PIVOT_MIN}-${LONGEVITY_PIVOT_MAX}');
    expect(src).not.toMatch(/72\s*-\s*92/);
  });
});
