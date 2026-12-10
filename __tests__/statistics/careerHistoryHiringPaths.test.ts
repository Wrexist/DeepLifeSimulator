/**
 * Every hire records the job, so Statistics' "Career" card cannot read
 * "Roles 0 / Career $0" for somebody who is working.
 *
 * The weekly tick credits a paid week only to an OPEN `careerHistory` entry for
 * `currentJob`. `applyForJob` opens one on an instant acceptance, but the mail
 * offer letter (`applyCareerOffer`, which a tap OR the lapse runs for every
 * delayed application) set `currentJob` and opened nothing - so the job was
 * paid every week (Weeks worked and Top salary moved) and never recorded.
 *
 * Two fixes, both asserted here: the letter opens the entry with the hire, and
 * the tick opens one for a paid week that has none, which is what repairs a
 * save already hired that way (and a Dev Tools life) without a migration.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { applyCareerOffer, offerNegotiationAgreed } from '@/lib/mail/resolve';
import { applyLifetimeStatistics } from '@/contexts/game/actions/weekly/applyLifetimeStatistics';
import { getCareerSummary, getDefaultStatistics, openCareerEntry } from '@/lib/statistics/statisticsTracker';

const SALARY = 1200;

/** A life with a pending application for `tech`, the state the offer letter is written for. */
function applied(weeksLived = 300): GameState {
  return createTestGameState({
    weeksLived,
    currentJob: undefined,
    lifetimeStatistics: getDefaultStatistics(),
    careers: [
      {
        id: 'tech',
        levels: [{ name: 'Engineer', salary: SALARY }],
        level: 0,
        description: '',
        requirements: {} as never,
        progress: 0,
        applied: true,
        accepted: false,
      },
    ],
  });
}

/** One weekly tick's statistics pass for a paid week, as GameActionsContext calls it. */
function payWeek(state: GameState, careerSalary = SALARY): GameState {
  const { updatedLifetimeStatistics } = applyLifetimeStatistics({
    prevState: state,
    newBornChildrenCount: 0,
    careerSalary,
    safeNetWorth: 0,
    totalIncome: careerSalary,
    nextWeeksLived: (state.weeksLived ?? 0) + 1,
  });
  return { ...state, weeksLived: (state.weeksLived ?? 0) + 1, lifetimeStatistics: updatedLifetimeStatistics };
}

const summaryOf = (s: GameState) =>
  getCareerSummary({ ...getDefaultStatistics(), ...(s.lifetimeStatistics ?? {}) });

describe('the mail offer letter records the hire', () => {
  it.each(['accept', 'negotiate-agreed'] as const)('%s opens a careerHistory entry dated to the hire', (kind) => {
    let s = applied();
    if (kind === 'negotiate-agreed') {
      // Find a life whose employer agrees; the negotiation answer is seeded per life.
      for (let i = 0; i < 200 && !offerNegotiationAgreed(s, 'tech', 1); i++) {
        s = { ...s, lineageId: `career-history-probe-${i}` };
      }
    }
    const { state } = applyCareerOffer(s, 'tech', kind === 'accept' ? 'accept' : 'negotiate');
    expect(state.currentJob).toBe('tech');
    const open = state.lifetimeStatistics!.careerHistory.filter((e) => e.job === 'tech' && e.endWeek === undefined);
    expect(open).toEqual([{ job: 'tech', weeks: 0, earnings: 0, startWeek: 300 }]);
    expect(summaryOf(state).totalJobs).toBe(1);
  });

  it('a declined offer records nothing', () => {
    const { state } = applyCareerOffer(applied(), 'tech', 'decline');
    expect(state.lifetimeStatistics!.careerHistory).toEqual([]);
  });

  it('the hired job then accrues on the real tick: Roles 1, Career $ = what was paid', () => {
    let s = applyCareerOffer(applied(), 'tech', 'accept').state;
    for (let i = 0; i < 5; i++) s = payWeek(s);
    const summary = summaryOf(s);
    expect(summary.totalJobs).toBe(1);
    expect(summary.totalWeeks).toBe(5);
    expect(summary.totalEarnings).toBe(5 * SALARY);
    // One entry, not one per week - the tick found the letter's entry open.
    expect(s.lifetimeStatistics!.careerHistory).toHaveLength(1);
  });
});

describe('the tick records a paid week that has no open entry', () => {
  /** The shape the bug left behind: working and paid, no entry (old mail hire, or Dev Tools). */
  function hiredWithoutEntry(): GameState {
    const s = applied();
    return {
      ...s,
      currentJob: 'tech',
      careers: s.careers.map((c) => ({ ...c, accepted: true })),
      lifetimeStatistics: { ...getDefaultStatistics(), totalWeeksWorked: 5, highestSalary: SALARY },
    };
  }

  it('opens the entry on the next paid week and keeps accruing into it', () => {
    let s = hiredWithoutEntry();
    expect(summaryOf(s).totalJobs).toBe(0); // the screenshot: Weeks worked 5, Roles 0
    s = payWeek(s);
    expect(s.lifetimeStatistics!.careerHistory).toEqual([
      { job: 'tech', startWeek: 300, weeks: 1, earnings: SALARY, title: 'Engineer' },
    ]);
    s = payWeek(s);
    const summary = summaryOf(s);
    expect(summary.totalJobs).toBe(1);
    expect(summary.totalEarnings).toBe(2 * SALARY);
    expect(s.lifetimeStatistics!.careerHistory).toHaveLength(1);
  });

  it('an unpaid week opens nothing', () => {
    const s = payWeek(hiredWithoutEntry(), 0);
    expect(s.lifetimeStatistics!.careerHistory).toEqual([]);
  });

  it('a CLOSED entry for the same job does not absorb the week; a new stint is opened', () => {
    const s0 = hiredWithoutEntry();
    const closed = { job: 'tech', startWeek: 100, endWeek: 150, weeks: 50, earnings: 50 * SALARY };
    const s = payWeek({ ...s0, lifetimeStatistics: { ...s0.lifetimeStatistics!, careerHistory: [closed] } });
    expect(s.lifetimeStatistics!.careerHistory[0]).toEqual(closed);
    expect(s.lifetimeStatistics!.careerHistory).toHaveLength(2);
    expect(summaryOf(s).totalJobs).toBe(2);
  });
});

describe('openCareerEntry', () => {
  it('is idempotent on an open entry and passes a save with no statistics through', () => {
    const once = openCareerEntry(getDefaultStatistics(), 'tech', 10)!;
    expect(openCareerEntry(once, 'tech', 20)).toBe(once);
    expect(openCareerEntry(undefined, 'tech', 10)).toBeUndefined();
  });
});

describe('the other Statistics zeros are written by ordinary play', () => {
  it('a birth on the tick counts toward Children', () => {
    const s = applied();
    const { updatedLifetimeStatistics } = applyLifetimeStatistics({
      prevState: s,
      newBornChildrenCount: 1,
      nextRelationshipCount: (s.relationships ?? []).length + 1,
      careerSalary: 0,
      safeNetWorth: 0,
      totalIncome: 0,
      nextWeeksLived: (s.weeksLived ?? 0) + 1,
    });
    expect(updatedLifetimeStatistics!.totalChildren).toBe(1);
    expect(updatedLifetimeStatistics!.totalRelationships).toBe(1);
  });
});
