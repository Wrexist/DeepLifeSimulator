/**
 * U1-5 (swarm 3): the dev simulator flagged week 5 as out of bounds, but the
 * week of the month runs 1-5 (`resolveCalendar` gives four months a year a
 * fifth week), so every such month logged a false "invalid week" bug. Pinned on
 * the source: the simulator is dev tooling that drives the whole provider tree.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { resolveCalendar } from '@/utils/weekCounters';

const source = readFileSync(join(__dirname, '../../lib/simulation/ComprehensiveGameSimulator.ts'), 'utf8');

describe('ComprehensiveGameSimulator week bounds', () => {
  it('the calendar really produces a week 5', () => {
    const weeks = new Set<number>();
    for (let w = 0; w < 104; w++) weeks.add(resolveCalendar(w).weekOfMonth);
    expect(Math.max(...weeks)).toBe(5);
  });

  it('no week-of-month check treats week 5 as invalid', () => {
    expect(source).not.toMatch(/[wW]eek\s*>\s*4\b/);
    expect(source).toMatch(/newWeek\s*>\s*5/);
    expect(source).toMatch(/week\s*>\s*5/);
  });
});
