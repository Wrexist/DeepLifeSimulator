/**
 * ECON-3: the "Quarterly" Innovation Challenge ran on a 52-week cycle, so it
 * was open only in weeks 1-12 of each year.
 */
import { COMPETITIONS, competitionResultWeek, getActiveCompetitions, QUARTER_WEEKS } from '../competitions';

const isOpen = (week: number) => getActiveCompetitions(week).some((c) => c.id === 'quarterly_innovation');

describe('ECON-3 quarterly competition cadence', () => {
  it('opens in every quarter of the year', () => {
    for (let q = 0; q < 4; q++) {
      const weeks = Array.from({ length: QUARTER_WEEKS }, (_, i) => q * QUARTER_WEEKS + i + 1);
      expect(weeks.some(isOpen)).toBe(true);
    }
  });

  it('is quiet on week 13 of each cycle and open on weeks 1-12', () => {
    for (const base of [0, 13, 26, 39, 52, 936]) {
      expect(isOpen(base + 13)).toBe(false);
      for (let w = 1; w <= 12; w++) expect(isOpen(base + w)).toBe(true);
    }
  });

  it('every entry is judged before its next window opens', () => {
    for (const comp of COMPETITIONS) {
      for (let week = 937; week < 937 + 104; week++) {
        if (!getActiveCompetitions(week).some((c) => c.id === comp.id)) continue;
        const result = competitionResultWeek(comp, week);
        expect(result).toBeGreaterThan(week);
        // Walk forward to the next opening that follows a closed week.
        let next = week + 1;
        let sawClosed = false;
        while (next < week + 200) {
          const open = getActiveCompetitions(next).some((c) => c.id === comp.id);
          if (!open) sawClosed = true;
          else if (sawClosed) break;
          next++;
        }
        expect(result).toBeLessThanOrEqual(next);
      }
    }
  });
});
