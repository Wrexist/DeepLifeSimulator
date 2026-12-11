/**
 * Home zone 3, "Now" (immersive Stage 5, S1 §2 Home target): one pure ranking
 * of the compact rows under the lead card. Each condition, the order, and the
 * elder gate that keeps "Retirement opens at 65, in 45 years" out of an
 * age-20 life's first scroll.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { pickHomeLead, rankHomeRows, showsElderRow } from '@/lib/home/rankHomeRows';
import { AMBITION_PICKER_AFTER_CHAPTER } from '@/lib/ambitions/pickerTiming';
import { EARLY_RETIRE_MIN_AGE } from '@/lib/retirement/constants';

const WEEKS_PER_YEAR = 52;

/** A life of the given age whose `getAge` reads it from the counter (v43). */
function ofAge(age: number, overrides: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    lifeStartWeek: 0,
    weeksLived: (age - 18) * WEEKS_PER_YEAR,
    date: { ...base.date, age },
    pendingEvents: [],
    weekResult: undefined,
    overdueBalance: 0,
    rental: undefined,
    ambitionId: undefined,
    completedChapters: [],
    isRetired: false,
    ...overrides,
  });
}

const decision = { id: 'e1', description: 'Something happens.', choices: [] } as unknown as GameState['pendingEvents'][number];
const letter = { ...decision, id: 'e2', channel: 'mail' } as unknown as GameState['pendingEvents'][number];

describe('rankHomeRows - each condition', () => {
  it('a quiet young life has nothing to rank', () => {
    expect(rankHomeRows(ofAge(20))).toEqual([]);
  });

  it('arrears: overdue money or a tenancy behind on rent', () => {
    expect(rankHomeRows(ofAge(20, { overdueBalance: 120 }))).toEqual(['arrears']);
    expect(rankHomeRows(ofAge(20, { rental: { tierId: 'shared-room', startedWeek: 0, missedWeeks: 2 } }))).toEqual(['arrears']);
    expect(rankHomeRows(ofAge(20, { rental: { tierId: 'shared-room', startedWeek: 0, missedWeeks: 0 } }))).toEqual([]);
  });

  it('decisions: counts modal events only, like the inbox pill (letters live in mail)', () => {
    expect(rankHomeRows(ofAge(20, { pendingEvents: [decision] }))).toEqual(['decisions']);
    expect(rankHomeRows(ofAge(20, { pendingEvents: [letter] }))).toEqual([]);
  });

  it('recap: after a lived week with a result, and not when Week Summary is off', () => {
    const lived = ofAge(20, { weekResult: { netChange: 30, incomeEarned: 100 } });
    expect(rankHomeRows(lived)).toEqual(['recap']);
    const off = { ...lived, settings: { ...lived.settings, weeklySummaryEnabled: false } };
    expect(rankHomeRows(off)).toEqual([]);
  });

  it('next goal: only when the goals are not the lead', () => {
    const s = ofAge(20);
    expect(rankHomeRows(s, { lead: 'goals' })).toEqual([]);
    expect(rankHomeRows(s)).toEqual([]);
    expect(rankHomeRows(s, { lead: 'tip' })).toEqual(['nextGoal']);
    expect(rankHomeRows(s, { lead: 'prestige' })).toEqual(['nextGoal']);
  });

  it('ambition: while none is chosen and Chapter 1 is done (the picker gate)', () => {
    expect(rankHomeRows(ofAge(20, { completedChapters: [AMBITION_PICKER_AFTER_CHAPTER] }))).toEqual(['ambition']);
    expect(rankHomeRows(ofAge(20, { completedChapters: [] }))).toEqual([]);
    expect(rankHomeRows(ofAge(20, { completedChapters: [AMBITION_PICKER_AFTER_CHAPTER], ambitionId: 'tycoon' }))).toEqual([]);
  });
});

describe('rankHomeRows - the elder gate', () => {
  it('not at 20, 30 or 44', () => {
    for (const age of [20, 30, EARLY_RETIRE_MIN_AGE - 1]) {
      expect(showsElderRow(ofAge(age))).toBe(false);
      expect(rankHomeRows(ofAge(age))).not.toContain('elder');
    }
  });

  it('from the early-retirement age, at retirement age, and once retired', () => {
    expect(rankHomeRows(ofAge(EARLY_RETIRE_MIN_AGE))).toEqual(['elder']);
    expect(rankHomeRows(ofAge(66))).toEqual(['elder']);
    expect(rankHomeRows(ofAge(30, { isRetired: true }))).toEqual(['elder']);
  });
});

describe('rankHomeRows - order', () => {
  it('arrears > decisions > recap > next goal > ambition > elder', () => {
    const everything = ofAge(50, {
      overdueBalance: 500,
      pendingEvents: [decision],
      weekResult: { netChange: -30 },
      completedChapters: [AMBITION_PICKER_AFTER_CHAPTER],
    });
    expect(rankHomeRows(everything, { lead: 'tip' })).toEqual([
      'arrears',
      'decisions',
      'recap',
      'nextGoal',
      'ambition',
      'elder',
    ]);
  });

  it('is pure: the same state ranks the same way and is not mutated', () => {
    const s = ofAge(50, { overdueBalance: 10, pendingEvents: [decision] });
    const snapshot = JSON.stringify(s);
    expect(rankHomeRows(s)).toEqual(rankHomeRows(s));
    expect(JSON.stringify(s)).toBe(snapshot);
    expect(rankHomeRows(null)).toEqual([]);
  });
});

describe('pickHomeLead', () => {
  it('a lethal tip beats a prestige, a prestige beats a tip, then goals', () => {
    expect(pickHomeLead({ lethalTip: true, prestigeAvailable: true, hasTip: true })).toBe('tip');
    expect(pickHomeLead({ lethalTip: false, prestigeAvailable: true, hasTip: true })).toBe('prestige');
    expect(pickHomeLead({ lethalTip: false, prestigeAvailable: false, hasTip: true })).toBe('tip');
    expect(pickHomeLead({ lethalTip: false, prestigeAvailable: false, hasTip: false })).toBe('goals');
  });
});
