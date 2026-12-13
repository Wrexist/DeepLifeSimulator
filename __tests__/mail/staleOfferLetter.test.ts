/**
 * CEM-1 / CEM-2 (swarm 3): the job-offer letter answers ONE pending
 * application, and a hire through it restarts tenure like the other hire paths.
 *
 * Before the fix the only guard was "already started", so a letter still open
 * after the tick hired the player could, on a later lapse or tap, re-hire
 * someone who had quit, overwrite a different current job, un-retire a
 * pensioner or hire from a cell. And the letter never stamped
 * `startedWeeksLived`, so a rehire kept the old stint's tenure.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { applyCareerOffer } from '@/lib/mail/resolve';
import { jobOfferLetter } from '@/lib/mail/offers';
import { applyMailLapse } from '@/contexts/game/actions/weekly/applyMailLapse';
import { resolveQuitJob } from '@/contexts/game/actions/JobActions';
import { getDefaultStatistics } from '@/lib/statistics/statisticsTracker';

const career = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  levels: [{ name: `${id} staff`, salary: 500 }],
  level: 0,
  description: '',
  requirements: {} as never,
  progress: 0,
  applied: false,
  accepted: false,
  ...extra,
});

/** A pending application for `fast_food`, with its open offer letter in the mailbox. */
function pendingWithLetter(week = 301): GameState {
  const s = createTestGameState({
    weeksLived: week,
    currentJob: undefined,
    lifetimeStatistics: getDefaultStatistics(),
    careers: [career('fast_food', { applied: true, applicationAttempts: 1 }), career('retail')],
  });
  const letter = jobOfferLetter(s, week)!;
  return { ...s, mail: { messages: [letter] } };
}

/** The tick's hire (applyCareerApplications' shape), leaving the letter open. */
function tickHires(s: GameState): GameState {
  return {
    ...s,
    weeksLived: (s.weeksLived ?? 0) + 1,
    currentJob: 'fast_food',
    careers: s.careers.map((c) =>
      c.id === 'fast_food' ? { ...c, accepted: true, startedWeeksLived: (s.weeksLived ?? 0) + 1 } : c
    ),
  };
}

const lapseAt = (s: GameState, week: number) => applyMailLapse({ state: { ...s, weeksLived: week }, week }).state!;

describe('CEM-1: a stale offer letter cannot hire', () => {
  it('quit and hired elsewhere: the lapse leaves the new job alone (no two accepted careers)', () => {
    let s = tickHires(pendingWithLetter());
    s = resolveQuitJob(s);
    s = {
      ...s,
      currentJob: 'retail',
      careers: s.careers.map((c) => (c.id === 'retail' ? { ...c, applied: true, accepted: true } : c)),
    };
    const after = lapseAt(s, 304);
    expect(after.currentJob).toBe('retail');
    expect(after.careers.filter((c) => c.accepted).map((c) => c.id)).toEqual(['retail']);
  });

  it('quit with no new job: the lapse does not re-hire into the job just left', () => {
    const s = resolveQuitJob(tickHires(pendingWithLetter()));
    const after = lapseAt(s, 304);
    expect(after.currentJob).toBeUndefined();
    expect(after.careers.find((c) => c.id === 'fast_food')!.accepted).toBe(false);
  });

  it('quit, then tap Accept on the still-open letter: refused', () => {
    const s = resolveQuitJob(tickHires(pendingWithLetter()));
    const { state, outcome } = applyCareerOffer(s, 'fast_food', 'accept');
    expect(state).toBe(s);
    expect(outcome).toMatch(/no longer open/i);
  });

  it('quit, then retire: the lapse does not break the retirement latch', () => {
    const s = { ...resolveQuitJob(tickHires(pendingWithLetter())), isRetired: true };
    const after = lapseAt(s, 304);
    expect(after.currentJob).toBeUndefined();
    expect(after.isRetired).toBe(true);
  });

  it('retired with the application still pending: no hire', () => {
    const s = { ...pendingWithLetter(), isRetired: true };
    const { state } = applyCareerOffer(s, 'fast_food', 'accept');
    expect(state.currentJob).toBeUndefined();
  });

  it('in jail with the application pending: the lapse does not hire from a cell', () => {
    const s = { ...pendingWithLetter(), jailWeeks: 3 };
    const after = lapseAt(s, 304);
    expect(after.currentJob).toBeUndefined();
    expect(after.careers.find((c) => c.id === 'fast_food')!.accepted).toBe(false);
  });

  it('a genuinely pending application still lapses into the job (the floor is unchanged)', () => {
    const after = lapseAt(pendingWithLetter(), 304);
    expect(after.currentJob).toBe('fast_food');
  });
});

describe('CEM-2: a hire through the letter restarts tenure', () => {
  it('stamps startedWeeksLived with the hire week on accept', () => {
    const s = pendingWithLetter(500);
    const { state } = applyCareerOffer(s, 'fast_food', 'accept');
    expect(state.careers.find((c) => c.id === 'fast_food')!.startedWeeksLived).toBe(500);
  });

  it('a rehire does not keep the old stint start', () => {
    const s = pendingWithLetter(500);
    const old = {
      ...s,
      careers: s.careers.map((c) => (c.id === 'fast_food' ? { ...c, startedWeeksLived: 100 } : c)),
    };
    const { state } = applyCareerOffer(old, 'fast_food', 'accept');
    expect(state.careers.find((c) => c.id === 'fast_food')!.startedWeeksLived).toBe(500);
  });
});
