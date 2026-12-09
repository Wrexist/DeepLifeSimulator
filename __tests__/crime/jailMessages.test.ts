/**
 * LIFE-4 / LIFE-6: jail and street-job copy says what the code does.
 *  - "+-3 Happiness" for activities whose gain is negative.
 *  - "Caught. Jailed 1 weeks".
 *  - `risk` lines promising consequences the failure branch never applies
 *    (Escape Attempt: wanted level on failure; contraband: solitary; gang:
 *    respect) instead of the ones it does.
 */
import { initialGameState } from '@/contexts/game/initialState';
import {
  caughtSentenceText,
  jailActivityGainParts,
  signedDelta,
} from '@/contexts/game/actions/JobActions';

const activity = (id: string) => {
  const a = initialGameState.jailActivities.find((x) => x.id === id);
  if (!a) throw new Error(`no jail activity ${id}`);
  return a;
};

describe('jail activity success lines', () => {
  it.each(initialGameState.jailActivities.map((a) => [a.id, a]))('%s has no "+-" delta', (_id, a) => {
    expect(jailActivityGainParts(a).join(', ')).not.toMatch(/\+-/);
  });

  it('a negative happiness gain reads as a loss', () => {
    expect(jailActivityGainParts(activity('solitary_reflection'))).toContain('-3 Happiness');
    expect(jailActivityGainParts(activity('prison_gang_join'))).toContain('-5 Happiness');
  });

  it('signedDelta signs both ways', () => {
    expect(signedDelta(4)).toBe('+4');
    expect(signedDelta(-3)).toBe('-3');
    expect(signedDelta(0)).toBe('+0');
  });
});

describe('caught street-job sentence', () => {
  it('pluralises the weeks', () => {
    expect(caughtSentenceText({ jailWeeks: 1 })).toBe('Jailed 1 week');
    expect(caughtSentenceText({ jailWeeks: 3 })).toBe('Jailed 3 weeks');
  });
  it('a job with no jailWeeks quotes the 1 week the arrest adds', () => {
    expect(caughtSentenceText({})).toBe('Jailed 1 week');
  });
  it('every shipped street job produces a well-formed line', () => {
    for (const job of initialGameState.streetJobs) {
      expect(caughtSentenceText(job)).toMatch(/^Jailed (1 week|\d+ weeks)$/);
    }
  });
});

describe('jail activity risk copy', () => {
  it('Escape Attempt ties wanted level to success, and names the failure costs', () => {
    const risk = activity('escape_attempt').risk ?? '';
    expect(risk).toMatch(/3 weeks/);
    expect(risk).toMatch(/10 health/);
    expect(risk).toMatch(/Success[^.]*wanted level/);
    expect(risk).not.toMatch(/Failure[^.]*wanted level/);
  });
  it('Contraband Trade names the +1 week, not solitary', () => {
    const risk = activity('contraband_trade').risk ?? '';
    expect(risk).toMatch(/1 week/);
    expect(risk).not.toMatch(/solitary/i);
  });
  it('the gang names the happiness it costs, not respect', () => {
    const a = activity('prison_gang_join');
    expect(a.risk).toMatch(new RegExp(`${a.failurePenalty} happiness`));
    expect(a.risk).not.toMatch(/respect/i);
  });
});
