/**
 * F3-1 (swarm 3): a lapsed job-offer letter read "You started without
 * replying." even when the lapse refused to hire (the application was gone,
 * the player had another job, retired or was in jail), so the letter said both
 * "You started" and "This offer is no longer open." The prefix now appears only
 * when the lapse actually hired.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { jobOfferLetter } from '@/lib/mail/offers';
import { applyMailLapse } from '@/contexts/game/actions/weekly/applyMailLapse';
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

function pendingWithLetter(over: Partial<GameState> = {}): GameState {
  const s = createTestGameState({
    weeksLived: 301,
    currentJob: undefined,
    lifetimeStatistics: getDefaultStatistics(),
    careers: [career('fast_food', { applied: true, applicationAttempts: 1 }), career('retail')],
  });
  const letter = jobOfferLetter(s, 301)!;
  return { ...s, mail: { messages: [letter] }, ...over };
}

const lapsedOutcome = (s: GameState): string => {
  const after = applyMailLapse({ state: { ...s, weeksLived: 304 }, week: 304 }).state!;
  const msg = after.mail!.messages.find((m) => m.decision?.resolver.kind === 'careerOffer')!;
  expect(msg.decision!.resolvedAs).toBe('lapsed');
  return msg.decision!.outcome ?? '';
};

describe('F3-1: the lapse prefix only follows a real hire', () => {
  it('a pending application that lapses into the job keeps the prefix', () => {
    expect(lapsedOutcome(pendingWithLetter())).toMatch(/^You started without replying\. /);
  });

  it('jailed: refused, and the letter does not say "You started"', () => {
    const out = lapsedOutcome(pendingWithLetter({ jailWeeks: 3 }));
    expect(out).not.toMatch(/You started/);
    expect(out).toMatch(/no longer open/i);
  });

  it('retired: refused, no prefix', () => {
    const out = lapsedOutcome(pendingWithLetter({ isRetired: true }));
    expect(out).not.toMatch(/You started without replying/);
  });

  it('already in another job: refused, no prefix', () => {
    const s = pendingWithLetter();
    const out = lapsedOutcome({
      ...s,
      currentJob: 'retail',
      careers: s.careers.map((c) => (c.id === 'retail' ? { ...c, applied: true, accepted: true } : c)),
    });
    expect(out).not.toMatch(/You started without replying/);
  });

  it('already started by the tick: "You had already started", no prefix', () => {
    const s = pendingWithLetter();
    const out = lapsedOutcome({
      ...s,
      currentJob: 'fast_food',
      careers: s.careers.map((c) => (c.id === 'fast_food' ? { ...c, accepted: true } : c)),
    });
    expect(out).toBe('You had already started. Nothing to sign.');
  });
});
