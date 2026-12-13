/**
 * I1-2 / F3-2 (swarm 3): when the weekly application tick hires the player,
 * the open offer letter for that job is closed.
 *
 * `applyCareerApplications` starts the job after its 1-2 week delay without
 * knowing about the letter, so the inbox kept offering Accept / Negotiate /
 * Decline for a job already being done until the deadline stamped it.
 */
import { runPersona } from '../helpers/earlyGameSim';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState, MailMessage } from '@/contexts/game/types';
import { jobOfferLetter } from '@/lib/mail/offers';
import { closeOfferLetterOnHire } from '@/lib/mail/resolve';

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    discardSlot: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

jest.setTimeout(300_000);

const offerFor = (s: GameState, careerId: string): MailMessage | undefined =>
  (s.mail?.messages ?? []).find(
    (m) => m.decision?.resolver.kind === 'careerOffer' && m.decision.resolver.careerId === careerId,
  );

/** A state with a pending, already-reviewed application for `careerId` and its open letter. */
function withPendingOffer(s: GameState, careerId: string): GameState {
  const pending: GameState = {
    ...s,
    currentJob: undefined,
    isRetired: false,
    jailWeeks: 0,
    careers: (s.careers ?? []).map((c) =>
      c.id === careerId
        ? { ...c, applied: true, accepted: false, applicationWeeksPending: 1, applicationAttempts: 1 }
        : { ...c, applied: false, accepted: false },
    ),
  };
  const letter = jobOfferLetter(pending, pending.weeksLived ?? 0);
  if (!letter) throw new Error('no offer letter for the pending application');
  return { ...pending, mail: { ...(pending.mail ?? { messages: [] }), messages: [letter] } };
}

describe('closeOfferLetterOnHire', () => {
  const base = createTestGameState({ weeksLived: 300 });
  const careerId = (base.careers ?? [])[0].id;

  it('closes the open letter for the hired career with the lapse wording', () => {
    const s = withPendingOffer(base, careerId);
    const after = closeOfferLetterOnHire(s, careerId);
    const d = offerFor(after, careerId)!.decision!;
    expect(d.chosenId).toBe(d.lapseChoiceId);
    expect(d.resolvedAs).toBe('lapsed');
    expect(d.outcome).toBe('You started without replying.');
  });

  it('leaves a letter for another career, and returns the same state when nothing is open', () => {
    const s = withPendingOffer(base, careerId);
    expect(closeOfferLetterOnHire(s, 'some_other_job')).toBe(s);
    const closed = closeOfferLetterOnHire(s, careerId);
    expect(closeOfferLetterOnHire(closed, careerId)).toBe(closed);
  });
});

describe('the application tick closes the offer letter it makes stale', () => {
  it('after the tick hires, the letter is answered (failed before: still open with three choices)', async () => {
    let careerId = '';
    const result = await runPersona({
      name: 'offer letter closed on tick hire',
      weeks: 3,
      seed: 3,
      scenarioId: 'food_courier',
      policy: () => undefined,
      mutateSeed: (s: GameState) => {
        careerId = (s.careers ?? []).find((c) => (c.levels?.length ?? 0) > 0)!.id;
        return withPendingOffer(s, careerId);
      },
      stopWhen: (s) => s.currentJob === careerId,
    });
    const s = result.finalState;
    expect(s.currentJob).toBe(careerId);
    const d = offerFor(s, careerId)!.decision!;
    expect(d.chosenId).toBe(d.lapseChoiceId);
    expect(d.resolvedAs).toBe('lapsed');
    expect(d.outcome).toBe('You started without replying.');
  });
});
