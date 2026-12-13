/**
 * Applying a mail decision. Pure, so the same code runs whether the player
 * chose or the deadline chose for them.
 *
 * Two callers: `MailActions` (a tap) and `applyMailLapse` (the tick). Keeping
 * one implementation is the point — "ignored it" and "picked the default" must
 * be indistinguishable in their effects, and two code paths would eventually
 * disagree about that.
 */

import type { GameState, MailMessage } from '@/contexts/game/types';
import {
  isRaisePremiumMaxed,
  nextRaisePremium,
  raisePremiumPct,
  resolveRaisePremium,
  RAISE_MIN_PERFORMANCE,
} from '@/lib/careers/raisePremium';
import { getMailState, appendMessages } from './state';
import { SHIELD_WEEKS } from './security';
import { docMoney } from './format';
import { fnv1a32, lifeSalt } from '@/utils/seededRoll';
import { openCareerEntry } from '@/lib/statistics/statisticsTracker';

/** The negotiated premium a first offer can win. One step of the raise ladder. */
export const OFFER_NEGOTIATION_PREMIUM = 1.08;

/**
 * Chance the employer agrees to the improved package.
 *
 * Negotiating used to ALWAYS succeed, so "Accept and start now" was strictly
 * worse than "Ask for more" on every offer ever made - the letter's own copy
 * ("if they agree") promised a risk the code never took. When they say no,
 * they withdraw the offer, which is what makes asking a decision. Same shape
 * as `business_partnership`'s counter-offer (PARTNER_NEGOTIATION_SUCCESS_CHANCE,
 * owner decision EVT-1).
 */
export const OFFER_NEGOTIATION_SUCCESS_CHANCE = 0.65;

/**
 * Whether the employer agrees, decided by the LIFE, the career and the
 * application attempt - never by the week the player happens to tap, so
 * reloading and asking again gets the same answer (§4.3), while a fresh
 * application to the same employer is a fresh conversation.
 */
export function offerNegotiationAgreed(state: GameState, careerId: string, attempt: number): boolean {
  const key = `${lifeSalt(state)}|mail-offer-negotiation|${careerId}|${Math.max(1, Math.floor(attempt || 1))}`;
  return fnv1a32(key) / 0x100000000 < OFFER_NEGOTIATION_SUCCESS_CHANCE;
}

export interface Applied {
  state: GameState;
  outcome: string;
}

/**
 * Append a reply to the thread an action belongs to.
 *
 * This is what makes threads real rather than cosmetic: a follow-up is only
 * written where the game genuinely has something more to say — a recruiter
 * answering, a security team confirming — so a thread means a conversation
 * happened, not that a field was populated.
 */
function withReply(state: GameState, reply: MailMessage): GameState {
  const mail = getMailState(state);
  return { ...state, mail: { ...mail, messages: appendMessages(mail.messages, [reply]) } };
}

/**
 * Accept / negotiate / decline a job offer.
 *
 * Note the already-started guard. `applyCareerApplications` runs its own 1–2
 * week auto-accept and knows nothing about this letter, so by the time a player
 * opens their mail they may already be doing the job. Declining a job you have
 * started is not a thing; saying so is better than silently firing them.
 */
export function applyCareerOffer(
  prev: GameState,
  careerId: string,
  choiceId: string
): Applied {
  const careers = Array.isArray(prev.careers) ? prev.careers : [];
  const index = careers.findIndex((c) => c && c.id === careerId);
  if (index === -1) return { state: prev, outcome: 'That role is no longer open.' };

  const career = careers[index];

  if (career.accepted || prev.currentJob === careerId) {
    return {
      state: prev,
      outcome:
        choiceId === 'decline'
          ? 'Too late - you already started. Resign from the Work tab if you want out.'
          : 'You had already started. Nothing to sign.',
    };
  }

  // The letter answers ONE pending application. Once that application is
  // gone (withdrawn, or the job started and was later quit) the letter is
  // stale, and so is any hire it would make: a lapse used to re-hire a player
  // into the job they had just quit, overwrite a different current job (two
  // careers left `accepted`), un-retire a pensioner or hire from a cell
  // (CEM-1). The checks mirror `applyForJob`'s, because this is a hire path.
  if (!career.applied) {
    return { state: prev, outcome: 'This offer is no longer open.' };
  }

  const next = [...careers];

  if (choiceId === 'decline') {
    next[index] = { ...career, applied: false, accepted: false, applicationWeeksPending: 0 };
    return {
      state: { ...prev, careers: next },
      outcome: 'Offer declined. Your application has been withdrawn.',
    };
  }

  if (prev.currentJob) {
    return { state: prev, outcome: 'You took another job. This offer is no longer open.' };
  }
  if (prev.isRetired) {
    return { state: prev, outcome: 'You have retired. This offer is no longer open.' };
  }
  if ((prev.jailWeeks ?? 0) > 0) {
    return { state: prev, outcome: 'You could not start while in jail. This offer is no longer open.' };
  }

  const negotiated = choiceId === 'negotiate';
  if (negotiated && !offerNegotiationAgreed(prev, careerId, career.applicationAttempts ?? 1)) {
    next[index] = { ...career, applied: false, accepted: false, applicationWeeksPending: 0 };
    return {
      state: { ...prev, careers: next },
      outcome: 'They would not move on the package, and the offer has been withdrawn. You can apply again.',
    };
  }
  next[index] = {
    ...career,
    accepted: true,
    applicationWeeksPending: 0,
    // Tenure restarts with the hire, as on the other two hire paths
    // (`applyForJob`, `applyCareerApplications`). Without it a rehire kept the
    // old stint's start and walked past the experience gate, and a first hire
    // read the raise cooldown baseline as -Infinity (CEM-2).
    startedWeeksLived: prev.weeksLived || 0,
    // Writes the SAME field the raise system writes, through the SAME clamp —
    // an existing lever moved to where it belongs, not a second pay multiplier
    // that could stack past the cap.
    ...(negotiated ? { raiseMultiplier: resolveRaisePremium(OFFER_NEGOTIATION_PREMIUM) } : {}),
  };

  return {
    state: {
      ...prev,
      careers: next,
      currentJob: careerId,
      // Open the job's careerHistory entry with the hire, as `applyForJob` does
      // on an instant acceptance - without it the tick paid every week of this
      // job and recorded none of them (Statistics "Roles 0 / Career $0").
      lifetimeStatistics: openCareerEntry(prev.lifetimeStatistics, careerId, prev.weeksLived || 0),
    },
    outcome: negotiated
      ? 'They agreed. You start on the improved package.'
      : 'Signed. You start immediately.',
  };
}

/**
 * Close the open offer letter for `careerId` once the weekly tick has hired
 * the player into it (I1-2 / F3-2, swarm 3).
 *
 * `applyCareerApplications` starts the job after its 1-2 week delay and knows
 * nothing about the letter, so the letter used to keep offering "Accept",
 * "Negotiate" and "Decline" for a job already being done, until its deadline
 * stamped it. It is settled here the way a lapse settles it: the default
 * choice, marked as not answered, with the same words. Returns `state`
 * unchanged (same reference) when there is no open letter for that career.
 */
export function closeOfferLetterOnHire(state: GameState, careerId: string): GameState {
  const mail = getMailState(state);
  let changed = false;
  const messages = mail.messages.map((m) => {
    const decision = m.decision;
    if (
      !decision ||
      decision.chosenId ||
      decision.resolver.kind !== 'careerOffer' ||
      decision.resolver.careerId !== careerId
    ) {
      return m;
    }
    changed = true;
    return {
      ...m,
      decision: {
        ...decision,
        chosenId: decision.lapseChoiceId,
        resolvedAs: 'lapsed' as const,
        outcome: 'You started without replying.',
      },
    };
  });
  return changed ? { ...state, mail: { ...mail, messages } } : state;
}

/**
 * Pay down the arrears balance — the first and only player-facing action on
 * `overdueBalance`, which until now was written by the tick, collected
 * automatically and otherwise a spectator sport.
 *
 * Pays the smaller of cash and balance, so a partial payment is possible and an
 * empty account is a no-op rather than a negative balance.
 */
export function applyArrearsPayment(prev: GameState, choiceId: string): Applied {
  if (choiceId !== 'pay') {
    return { state: prev, outcome: 'Left to the weekly collection.' };
  }

  const overdue = Math.max(0, Math.round(prev.overdueBalance ?? 0));
  const cash = Math.max(0, Math.round(prev.stats?.money ?? 0));
  const payment = Math.min(cash, overdue);

  if (payment <= 0) {
    return {
      state: prev,
      outcome:
        overdue <= 0
          ? 'The balance is already clear.'
          : 'There is nothing in the account to pay it with.',
    };
  }

  const remaining = overdue - payment;

  return {
    state: {
      ...prev,
      stats: { ...prev.stats, money: cash - payment },
      overdueBalance: remaining,
    },
    outcome:
      remaining > 0
        ? `Paid. ${docMoney(remaining)} still outstanding.`
        : 'Paid in full. The balance is clear.',
  };
}

/**
 * Take an outside offer to your manager.
 *
 * An outside offer is how people actually get raises, and the game already has
 * the machinery: `raiseMultiplier`, its clamp, its cooldown and its performance
 * floor. So this is not a new pay lever - it is the existing one, reached a
 * different way, with a different risk profile.
 *
 * The trade: a normal raise request is a ROLL against your performance and can
 * be repeated every 8 weeks. Leverage is a CERTAINTY if you are worth keeping,
 * and it spends the same window - you cannot do both. Below the performance
 * floor your manager calls the bluff, which is a formal warning, because that
 * is what happens when you threaten to leave a job you are not doing well.
 */
export function applyRecruiterLeverage(
  prev: GameState,
  careerId: string,
  choiceId: string,
  atWeek: number
): Applied {
  if (choiceId !== 'leverage') {
    return { state: prev, outcome: 'You let it go. The offer will not stay open.' };
  }

  const careers = Array.isArray(prev.careers) ? prev.careers : [];
  const index = careers.findIndex((c) => c && c.id === careerId);
  const career = index === -1 ? null : careers[index];

  if (!career || !career.accepted || prev.currentJob !== careerId) {
    return { state: prev, outcome: 'You are not working there any more.' };
  }
  if (isRaisePremiumMaxed(career.raiseMultiplier)) {
    return { state: prev, outcome: 'You are already at the top of this role’s band.' };
  }

  const performance = typeof career.performance === 'number' ? career.performance : 50;
  const next = [...careers];

  // The bluff is called. Same floor the raise system uses - two copies of that
  // number would let one path reward what the other punishes.
  if (performance < RAISE_MIN_PERFORMANCE) {
    next[index] = {
      ...career,
      warningsReceived: (career.warningsReceived ?? 0) + 1,
      lastRaiseWeeksLived: atWeek,
    };
    return {
      state: {
        ...withReply(
          { ...prev, careers: next, stats: { ...prev.stats, happiness: Math.max(0, (prev.stats?.happiness ?? 0) - 6) } },
          {
            id: `mail-leverage-reply-${atWeek}`,
            threadId: `recruiter-${careerId}`,
            senderName: 'Your line manager',
            senderEmail: 'hr@deeplife-payroll.com',
            verified: true,
            subject: 'Re: your conversation this morning',
            preview: 'That did not land the way you hoped.',
            body:
              'I have noted our conversation.\n\n' +
              'To be direct: your recent performance does not support the case you ' +
              'made. I have recorded a formal note. If the outside offer is better, ' +
              'you should take it.',
            atWeek,
            read: false,
            starred: false,
            folder: 'inbox',
            category: 'primary',
          }
        ),
      },
      outcome: 'They called it. A formal warning, and no raise.',
    };
  }

  const premium = nextRaisePremium(career.raiseMultiplier);
  next[index] = { ...career, raiseMultiplier: premium, lastRaiseWeeksLived: atWeek };

  return {
    state: withReply(
      { ...prev, careers: next },
      {
        id: `mail-leverage-reply-${atWeek}`,
        threadId: `recruiter-${careerId}`,
        senderName: 'Your line manager',
        senderEmail: 'hr@deeplife-payroll.com',
        verified: true,
        subject: 'Re: your conversation this morning',
        preview: `Matched. Premium now +${raisePremiumPct(premium)}%.`,
        body:
          'We would rather not lose you.\n\n' +
          `Payroll has been instructed to match. Your premium is now ` +
          `+${raisePremiumPct(premium)}% on base. I would appreciate it if the ` +
          'next conversation started here rather than there.',
        atWeek,
        read: false,
        starred: false,
        folder: 'inbox',
        category: 'primary',
      }
    ),
    outcome: `Matched. Your premium is now +${raisePremiumPct(premium)}%.`,
  };
}

/**
 * Rotate credentials after a breach notice.
 *
 * The only lever the player has over their own fraud exposure - everything else
 * feeding `scamRisk` pushes it up. Charged from `prev` and refused when
 * unaffordable, so it cannot be bought on credit the game does not have.
 */
export function applySecurityShield(
  prev: GameState,
  choiceId: string,
  cost: number,
  weeks: number,
  atWeek: number
): Applied {
  if (choiceId !== 'rotate') {
    return { state: prev, outcome: 'Left as it is. The list is still out there.' };
  }

  const cash = Math.max(0, Math.round(prev.stats?.money ?? 0));
  if (cash < cost) {
    return {
      state: prev,
      outcome: `Rotation costs ${docMoney(cost)} and you have ${docMoney(cash)}.`,
    };
  }

  const mail = getMailState(prev);
  const until = atWeek + Math.max(1, Math.floor(weeks || SHIELD_WEEKS));

  return {
    state: {
      ...prev,
      stats: { ...prev.stats, money: cash - cost },
      mail: { ...mail, shieldUntilWeek: until },
    },
    outcome: `Rotated. Attempts against you are far less likely for ${weeks} weeks.`,
  };
}

/**
 * Pay off, or refuse, an extortion demand.
 *
 * Refusing is not a free "no" - that would make the decision a formality. It
 * costs reputation and adds heat, which is exactly the pressure that produced
 * the demand in the first place.
 */
export function applyExtortion(
  prev: GameState,
  choiceId: string,
  demand: number
): Applied {
  if (choiceId === 'pay') {
    const cash = Math.max(0, Math.round(prev.stats?.money ?? 0));
    const paid = Math.min(cash, Math.max(0, Math.round(demand)));
    if (paid <= 0) {
      return { state: prev, outcome: 'Nothing to pay them with. They will follow through.' };
    }
    return {
      state: { ...prev, stats: { ...prev.stats, money: cash - paid } },
      outcome: `${docMoney(paid)} paid. It goes quiet.`,
    };
  }

  const heat = Math.max(0, Math.min(100, prev.darkWeb?.heat ?? 0));
  return {
    state: {
      ...prev,
      stats: {
        ...prev.stats,
        reputation: Math.max(0, (prev.stats?.reputation ?? 0) - 8),
        happiness: Math.max(0, (prev.stats?.happiness ?? 0) - 6),
      },
      ...(prev.darkWeb
        ? { darkWeb: { ...prev.darkWeb, heat: Math.min(100, heat + 12) } }
        : {}),
    },
    outcome: 'They followed through. Reputation down, heat up.',
  };
}
