/**
 * Loan actions — applications, payments, prepayment, refinance.
 *
 * Loans live at gameState.loans[] (legacy field, kept). The new banking slice
 * computes credit score from the same data. Payments debit from a chosen banking
 * account; if that fails, the loan accrues a late-payment count.
 */
import React from 'react';
import { GameState, Loan } from '../types';
import { logger } from '@/utils/logger';
import { initialGameState } from '../initialState';
import { isPlayerBlocked } from './_guards';
import { applyMoneyDelta } from './MoneyActions';
import {
  quoteLoan,
  LEGACY_CHECKING_ACCOUNT_ID,
  LEGACY_SAVINGS_ACCOUNT_ID,
} from '@/lib/banking/operations';
import {
  calculatePeriodicPayment,
  creditScoreAPRAdjustment,
  exceedsDTI,
  MIN_SCORE_BY_LOAN_TYPE,
} from '@/lib/banking/amortization';
import { effectiveLoanAPR, LOAN_APR_FLOOR } from '@/lib/banking/rateEnvironment';
import {
  DOWN_PAYMENT_FRACTIONS,
  HIGH_DOWN_APR_DISCOUNT,
  PMI_APR_SURCHARGE,
  TERM_OPTIONS_WEEKS,
} from '@/lib/realEstate/mortgage';
import { AUTO_TERM_WEEKS } from '@/lib/vehicles/auto';
import { weeklyCareerSalary } from '@/lib/careers/weeklySalary';
import { companyIncomePaidWeekly } from '@/lib/economy/passiveIncome';
import { householdPartnerIncome } from './weekly/applyIncome';
import { withArticle } from '@/utils/grammar';

const log = logger.scope('LoanActions');

/**
 * The weekly income a loan application is judged on (the DTI gate) and the
 * "Income" both bank apps show beside it: career salary, what the companies
 * actually pay, and the partner's household share, each through the function
 * the weekly tick pays it with.
 *
 * ECO-2 (swarm 3): Bank Pro summed all three and the phone Bank only the first
 * two, so a married player's loan could be approved on the computer and refused
 * on the phone. Both apps now read this one function. Partner income counts
 * because the tick pays it into the same wallet the loan is drawn from.
 */
export function loanAffordabilityIncome(state: GameState): number {
  const parts = [
    weeklyCareerSalary(state),
    companyIncomePaidWeekly(state),
    householdPartnerIncome(state.relationships),
  ];
  return parts.reduce((sum, n) => sum + (typeof n === 'number' && Number.isFinite(n) ? n : 0), 0);
}

function ensureBanking(state: GameState): GameState {
  if (state.banking) return state;
  return { ...state, banking: initialGameState.banking };
}

export interface LoanQuote {
  rejected: boolean;
  reason?: string;
  offeredAPR?: number;
  weeklyPayment?: number;
  totalRepaid?: number;
}

/**
 * The player's politics-perk APR reduction, as a DECIMAL APR delta.
 *
 * The doc comment here used to claim it returned a decimal; it returned the raw
 * percent. `PoliticalPerk.effects.loanInterestReduction` is documented at
 * `lib/politics/perks.ts:13` as "Percentage reduction (0-100)" and carries the
 * values 2, 5, 8, 12, 15, 20 — while `quoteLoan` consumes it as a decimal APR
 * (`Math.min(0.2, aprReduction)`). So the SMALLEST perk, a Council Member's 2,
 * clamped to 0.2 = twenty APR points and floored every loan type at the 0.025
 * floor from the player's first elected office onward.
 *
 * The sibling fields on the very same effects object are converted correctly —
 * `realEstateTaxBreak / 100` and `businessIncomeBonus / 100` in
 * `lib/economy/passiveIncome.ts` — so this one was simply missed.
 *
 * That also broke the documented anti-arbitrage contract in
 * `lib/banking/rateEnvironment.ts:12-21`: deposits are hard-capped at
 * SAVINGS_APR_HARD_CAP (5.5%) precisely so the cheapest loan stays above them,
 * and a 2.5% loan against a 5.5% CD is a risk-free carry. Hence the second
 * clamp below. 2026-07-31 audit round 3, R3-M2.
 */
export function politicsAprReduction(state: GameState): number {
  try {
    const careerLevel = state.politics?.careerLevel ?? 0;
    if (!careerLevel) return 0;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getCombinedPerkEffects } = require('@/lib/politics/perks');
    const effects = getCombinedPerkEffects(careerLevel);
    const percent = typeof effects.loanInterestReduction === 'number'
      && Number.isFinite(effects.loanInterestReduction)
      ? Math.max(0, effects.loanInterestReduction)
      : 0;
    return percent / 100;
  } catch {
    return 0;
  }
}

/**
 * Floor for a politics-discounted loan APR.
 *
 * Holding office must not beat the paid Private Banking product, and must never
 * cross the deposit hard cap — otherwise borrow-low/save-high pays. Matches
 * PRIVATE_BANKING_APR_CAP; the 5.5% deposit ceiling sits safely below it.
 */
export const POLITICS_LOAN_APR_FLOOR = 0.06;

/**
 * Private Banking IAP delivers "VIP low-APR loans" — caps every loan's offered
 * rate (and refinances down to it). Returns undefined when not owned so pricing
 * falls through to the normal credit-score + politics formula.
 *
 * BALANCE: this cap MUST stay above the best self-opened deposit APR
 * (CD = 5.5%, HYSA = 4.5%) or it opens a risk-free borrow-low/save-high
 * arbitrage. Set to 6% — still a real discount vs the ~8% base loan rate, but
 * above every deposit rate so parking a loan in a CD loses money.
 */
export const PRIVATE_BANKING_APR_CAP = 0.06;
export function privateBankingAprCap(state: GameState): number | undefined {
  return state.settings?.privateBanking ? PRIVATE_BANKING_APR_CAP : undefined;
}

/**
 * Stamp `progress.hasBeenInDebt` when an updater originates a loan.
 *
 * R4 completion of GL-5. `acceptLoan` set the flag inline and was described as
 * "the ONLY writer" — which was the problem, not the fix. Three other modules
 * originate loans and none of them stamped it:
 *
 *   - `EducationActions.enrollInProgram` (student loan)
 *   - `VehicleActions.purchaseVehicleWithAutoLoan` (auto loan)
 *   - `RealEstateActions.purchaseProperty` (mortgage)
 *
 * So a player who financed a car or a house, paid it off and never once used
 * the generic Loans screen had `hasBeenInDebt === false` forever. That is the
 * gate on the "Debt Free" achievement, and on the R3-P11 "Clean Slate" prestige
 * bonus (2,000 pts) — both of which describe exactly what that player did.
 *
 * Spread into the updater's return object: `...debtProgress(prev, borrowed)`.
 * Returns the previous `progress` untouched when nothing was borrowed, so a
 * cash purchase is a no-op.
 */
export function debtProgress(prev: GameState, borrowed: boolean): Pick<GameState, 'progress'> {
  if (!borrowed) return { progress: prev.progress };
  return { progress: { ...(prev.progress ?? {}), hasBeenInDebt: true } };
}

/**
 * Loan types the Bank app may originate as a free-standing cash loan.
 *
 * D7 (owner decision, 2026-10-23). Mortgage (6.5%) and auto (8%) rates are
 * secured-lending prices - the house or the car backs the debt - but the Bank
 * app's loan sheet offered both as plain cash in the player's pocket, beside a
 * 12% personal loan for the identical thing. Nothing secured them, so "mortgage"
 * was simply the cheapest personal loan in the game. Those rates now exist only
 * on the paths that actually buy the asset:
 * `RealEstateActions.purchaseProperty` (quotePropertyPurchase) and
 * `VehicleActions.purchaseVehicleWithAutoLoan` (quoteVehiclePurchase), which
 * price through `quoteLoan` directly and never come through here. Existing
 * mortgages and auto loans are untouched (refinance keeps the loan's type).
 */
export const STANDALONE_LOAN_TYPES: readonly Loan['type'][] = ['personal', 'business'];

export function isStandaloneLoanType(type: Loan['type']): boolean {
  return STANDALONE_LOAN_TYPES.includes(type);
}

const SECURED_ONLY_REASON = 'Mortgages and auto loans are only offered when you buy a property or vehicle.';

/**
 * Most loans a player may carry at once (M-3). The DTI gate alone could be
 * stacked past intent (missed-payment penalties inflate a loan's `remaining`
 * but not its `weeklyPayment`, so quoteLoan understates debt service).
 */
export const MAX_ACTIVE_LOANS = 6;

/** Loans still owing money - the count `MAX_ACTIVE_LOANS` limits. */
export function activeLoanCount(state: Pick<GameState, 'loans'>): number {
  return (state.loans ?? []).filter(
    (l) => (typeof l?.remaining === 'number' ? l.remaining : 0) > 0
  ).length;
}

/**
 * Synchronous quote for the UI (read-only, doesn't mutate state).
 * Mirrors lib/banking/operations.quoteLoan but flattens the result for component use.
 */
export function getLoanQuote(
  state: GameState,
  request: {
    principal: number;
    termWeeks: number;
    type: Loan['type'];
    weeklyIncome: number;
  }
): LoanQuote {
  if (!isStandaloneLoanType(request.type)) {
    return { rejected: true, reason: SECURED_ONLY_REASON };
  }
  const banking = state.banking ?? initialGameState.banking;
  if (!banking) {
    return { rejected: true, reason: 'Banking not initialized' };
  }
  // The same cap `acceptLoan` enforces (APP2-2). The quote used to skip it, so
  // a seventh loan showed an approved offer, Accept closed the sheet, and
  // `acceptLoan` refused it with only a log line - no loan, no message.
  if (activeLoanCount(state) >= MAX_ACTIVE_LOANS) {
    return { rejected: true, reason: `You already have ${MAX_ACTIVE_LOANS} loans open. Pay one off first.` };
  }
  const result = quoteLoan(banking, state.loans ?? [], {
    ...request,
    aprReduction: politicsAprReduction(state),
    aprFloor: politicsAprReduction(state) > 0 ? POLITICS_LOAN_APR_FLOOR : undefined,
    aprCap: privateBankingAprCap(state),
    loanDelta: banking.rateEnvironment?.loanDelta,
  });
  if (result.rejected) {
    return { rejected: true, reason: result.reason };
  }
  return {
    rejected: false,
    offeredAPR: result.offeredAPR,
    weeklyPayment: result.weeklyPayment,
    totalRepaid: result.totalRepaid,
  };
}

/**
 * True when `state` already holds a loan originated THIS game week from the
 * identical request (name, type, principal, term). That is what a same-batch
 * double tap on Accept leaves behind; a player who really wants a second loan
 * the same week picks a different amount or term.
 */
export function isDuplicateLoanRequest(
  state: Pick<GameState, 'loans' | 'weeksLived'>,
  spec: { name: string; type: Loan['type']; principal: number; termWeeks: number },
): boolean {
  return (state.loans ?? []).some(
    (l) =>
      l?.startWeek === state.weeksLived &&
      l.type === spec.type &&
      l.name === spec.name &&
      l.principal === spec.principal &&
      l.termWeeks === spec.termWeeks,
  );
}

/**
 * Apply for and accept a loan. Adds the principal to the chosen deposit account
 * (typically checking), and creates a Loan with weeklyPayment + autoPay enabled.
 */
export const acceptLoan = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  spec: {
    principal: number;
    termWeeks: number;
    type: Loan['type'];
    name: string;
    weeklyIncome: number;
    /** Account to receive the loan principal. */
    depositAccountId: string;
    autoPay?: boolean;
  }
) => {
  // D7: a pure check on the request, not on state, so it is safe outside the
  // updater. Secured rates are only sold with the asset they secure.
  if (!isStandaloneLoanType(spec.type)) {
    log.info(`Loan rejected: ${SECURED_ONLY_REASON}`);
    return;
  }
  setGameState((prev) => {
    // P1-3: dead players can't take out loans.
    if (isPlayerBlocked(prev)) return prev;
    const state = ensureBanking(prev);
    if (!state.banking) return prev;

    // M-3: hard cap on concurrent active loans (see MAX_ACTIVE_LOANS).
    // getLoanQuote applies the same test, so the sheet says so up front.
    if (activeLoanCount(state) >= MAX_ACTIVE_LOANS) {
      log.info(`Loan rejected: already at the ${MAX_ACTIVE_LOANS}-loan limit`);
      return prev;
    }

    // Same-batch double submit (§4.4): two taps before the first commit run
    // this updater twice, the second against the first's result, and the cap
    // and DTI above usually still pass - two loans, the principal twice. The
    // loan id carries a random suffix, so the identity is the request itself
    // in this game week.
    if (isDuplicateLoanRequest(state, spec)) {
      log.info('Loan rejected: this exact loan was already taken this week');
      return prev;
    }

    const quote = quoteLoan(state.banking, state.loans ?? [], {
      principal: spec.principal,
      termWeeks: spec.termWeeks,
      type: spec.type,
      weeklyIncome: spec.weeklyIncome,
      aprReduction: politicsAprReduction(state),
      aprFloor: politicsAprReduction(state) > 0 ? POLITICS_LOAN_APR_FLOOR : undefined,
      aprCap: privateBankingAprCap(state),
      loanDelta: state.banking.rateEnvironment?.loanDelta,
    });
    if (quote.rejected) {
      log.info(`Loan rejected: ${quote.reason}`);
      return prev;
    }

    const depositIdx = state.banking.accounts.findIndex((a) => a.id === spec.depositAccountId);
    if (depositIdx === -1) {
      log.warn(`Loan deposit failed: account ${spec.depositAccountId} not found`);
      return prev;
    }

    const newLoan: Loan = {
      id: `loan-${spec.type}-${state.weeksLived}-${Math.floor(Math.random() * 1e6).toString(36)}`,
      name: spec.name,
      principal: spec.principal,
      remaining: spec.principal,
      rateAPR: quote.offeredAPR,
      originalAPR: quote.offeredAPR,
      termWeeks: spec.termWeeks,
      weeklyPayment: quote.weeklyPayment,
      startWeek: state.weeksLived,
      autoPay: spec.autoPay ?? true,
      type: spec.type,
      weeksRemaining: spec.termWeeks,
      interestRate: quote.offeredAPR,
      onTimePayments: 0,
      latePayments: 0,
    };

    // R10-1: do NOT also credit the deposit account's balance. The weekly tick's
    // `mirrorAccountsFromLegacy` only syncs `checking-default` from `stats.money`;
    // any other account (e.g. savings) keeps a balance crediting it here adds on
    // top of the `stats.money` credit below → the principal is counted twice and
    // withdrawing yields a second copy. Cash (`stats.money`) is authoritative;
    // checking-default reflects it on the next tick. `depositIdx` is still
    // validated above so a bad account id rejects the loan.
    const banking = {
      ...state.banking,
      creditScore: {
        ...state.banking.creditScore,
        inquiries: [
          ...state.banking.creditScore.inquiries,
          { weeksLived: state.weeksLived, type: spec.type === 'mortgage' ? 'mortgage' as const : 'loan' as const },
        ],
      },
    };

    // R5-B: also credit `stats.money` with the principal. The weekly tick's
    // `mirrorAccountsFromLegacy` overwrites the checking-default balance with
    // `stats.money` on every advance - without this, the loan principal would
    // vanish on the next weekly tick and the player would be left with the
    // repayment obligation and no cash.
    // Route the principal credit through applyMoneyDelta so it respects MONEY_CEILING
    // and the isFinite guard (a raw `money + principal` write could overflow to Infinity).
    const credit = applyMoneyDelta(state, spec.principal, `Loan principal: ${spec.name}`);
    if (!credit) return prev;
    return {
      ...state,
      loans: [...(state.loans ?? []), newLoan],
      banking,
      // GL-5: `progress.hasBeenInDebt` was initialised to `false` in
      // initialState and set nowhere in the repo, so the "Debt Free"
      // achievement - which requires having been in debt, then clearing it -
      // could never be met no matter how a player borrowed and repaid. It sat
      // permanently at 0%. Taking on a loan IS entering debt.
      ...debtProgress(state, true),
      ...credit,
    };
  });
};

/**
 * Prepay a chunk against a loan's principal (no penalty in this game).
 */
export const prepayLoan = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  loanId: string,
  fromAccountId: string,
  amount: number
) => {
  setGameState((prev) => {
    // ECO-7: no transactions once the player is dead.
    if (isPlayerBlocked(prev)) return prev;
    const state = ensureBanking(prev);
    if (!state.banking || !state.loans) return prev;
    const loanIdx = state.loans.findIndex((l) => l.id === loanId);
    if (loanIdx === -1) return prev;
    const loan = state.loans[loanIdx];
    const acctIdx = state.banking.accounts.findIndex((a) => a.id === fromAccountId);
    if (acctIdx === -1) return prev;
    const account = state.banking.accounts[acctIdx];

    // The two mirror accounts are only re-synced from their legacy fields on
    // the weekly tick, so mid-week they can be stale in either direction. The
    // pay modal caps against the LIVE pool - validate and clamp against the
    // same source, or a stale-low mirror silently under-pays and a stale-high
    // mirror pays with money the player no longer has. Each mirror has its OWN
    // pool: checking is cash, savings is `bankSavings`. ECO-7: savings used to
    // be treated as cash too, so a prepay from it took cash and left savings.
    const fundedFromCash = fromAccountId === LEGACY_CHECKING_ACCOUNT_ID;
    const fundedFromSavings = fromAccountId === LEGACY_SAVINGS_ACCOUNT_ID;
    const liveCash =
      typeof state.stats.money === 'number' && isFinite(state.stats.money) ? state.stats.money : 0;
    const liveSavings =
      typeof state.bankSavings === 'number' && isFinite(state.bankSavings) ? Math.max(0, state.bankSavings) : 0;
    const fundingBalance = fundedFromCash ? liveCash : fundedFromSavings ? liveSavings : account.balance;

    const payAmount = Math.min(fundingBalance, amount, loan.remaining);
    if (payAmount <= 0) return prev;

    const accounts = [...state.banking.accounts];
    accounts[acctIdx] = { ...account, balance: Math.max(0, fundingBalance - payAmount) };
    const banking = { ...state.banking, accounts };

    const loans = [...state.loans];
    const remaining = loan.remaining - payAmount;
    if (remaining <= 0.01) {
      loans.splice(loanIdx, 1);
      log.info(`Loan ${loan.name} paid off via prepayment`);
    } else {
      // M-fix: do NOT re-amortize over the same term. Re-amortizing lowered the
      // weekly payment after each tiny prepay, which let players game DTI to stack
      // more loans. Keep the ORIGINAL weekly payment so the prepayment simply ends
      // the loan sooner (the extra principal is retired ahead of schedule).
      loans[loanIdx] = { ...loan, remaining };
    }

    // EXPLOIT FIX (H-1): when prepaying from the mirrored checking account, the
    // debit above only touched the account balance, which the next mirror tick
    // restored from stats.money - free debt repayment. Debit authoritative
    // stats.money so the prepayment actually costs the player.
    if (fundedFromCash) {
      const currentMoney = typeof state.stats.money === 'number' && isFinite(state.stats.money) ? state.stats.money : 0;
      return {
        ...state,
        loans,
        banking,
        stats: { ...state.stats, money: Math.max(0, currentMoney - payAmount) },
      };
    }
    // Same reasoning for the savings mirror: the authoritative pool is
    // `bankSavings`, which the next mirror tick copies into the account.
    if (fundedFromSavings) {
      return { ...state, loans, banking, bankSavings: Math.max(0, liveSavings - payAmount) };
    }

    return { ...state, loans, banking };
  });
};

/**
 * The PMI surcharge / high-down discount a mortgage was originated with
 * (ECON-5), derived rather than stored: the loan's `principal` over the
 * linked property's `purchasePrice` is the origination LTV, and
 * `originateMortgage` picks the adjustment from the down-payment tier that LTV
 * came from (10% down -> +PMI, 40% down -> discount). Refinance used to rebuild
 * the APR without it, so a 10%-down borrower dropped the 0.5% PMI the same week
 * for the price of a hard inquiry. 0 for any non-mortgage loan, and for a
 * mortgage with no linked property (e.g. a short-sale deficiency).
 */
export function mortgageOriginationAprAdjustment(
  state: Pick<GameState, 'realEstate'>,
  loan: Pick<Loan, 'id' | 'type' | 'principal'>,
): number {
  if (loan.type !== 'mortgage') return 0;
  const property = (state.realEstate ?? []).find((p) => p.mortgageId === loan.id);
  const price = property?.purchasePrice;
  if (!(typeof price === 'number' && isFinite(price) && price > 0)) return 0;
  if (!(typeof loan.principal === 'number' && isFinite(loan.principal) && loan.principal > 0)) return 0;
  const downFraction = 1 - loan.principal / price;
  const EPS = 1e-6;
  if (downFraction <= DOWN_PAYMENT_FRACTIONS.low + EPS) return PMI_APR_SURCHARGE;
  if (downFraction >= DOWN_PAYMENT_FRACTIONS.high - EPS) return -HIGH_DOWN_APR_DISCOUNT;
  return 0;
}

/**
 * The terms the refinance sheet offers for a loan type (ECON-5). A mortgage
 * offered only 52 or 104 weeks, which multiplied a 30-year payment ~10x and
 * failed DTI almost every time, so refinancing never worked for the loan it
 * matters most for. Mortgages get the mortgage terms, auto loans the auto
 * terms, the rest the short terms they always had.
 */
export function refinanceTermOptions(type: Loan['type']): { label: string; weeks: number }[] {
  const years = (weeks: number) => `${weeks / 52} year${weeks === 52 ? '' : 's'} (${weeks} wks)`;
  const list =
    type === 'mortgage'
      ? Object.values(TERM_OPTIONS_WEEKS)
      : type === 'auto'
        ? Object.values(AUTO_TERM_WEEKS)
        : [52, 104];
  return list.map((weeks) => ({ label: years(weeks), weeks }));
}

/**
 * Refinance an existing loan into a new APR + term. Caller picks the new term.
 * The new APR comes from the borrower's current credit score and loan type.
 *
 * Priced like a NEW loan (ACT-1, 2026-10-21): the live rate environment's
 * `loanDelta` is applied, exactly as `quoteLoan` applies it, so a loan taken in
 * a recession can no longer be refinanced straight back to the base rate (and
 * a boom discount is honoured the same way). A refinance that RAISES the weekly
 * payment (a shorter term) must also pass the same DTI test a new loan does,
 * with the new payment replacing this loan's. One that lowers it never needs
 * to: it can only improve the borrower's DTI, and refusing it would trap a
 * struggling borrower in the payment they cannot meet.
 *
 * Pure: returns the SAME state reference on refusal, so the action can run it
 * on the snapshot for the message and again inside the updater for the commit.
 */
export function resolveRefinanceLoan(
  prev: GameState,
  loanId: string,
  newTermWeeks: number,
  weeklyIncome: number,
): { ok: boolean; message: string; next: GameState } {
  const refuse = (message: string) => ({ ok: false, message, next: prev });
  if (isPlayerBlocked(prev)) return refuse('You cannot refinance right now.');
  const state = ensureBanking(prev);
  if (!state.banking || !state.loans) return refuse('Loan not found.');
  const loanIdx = state.loans.findIndex((l) => l.id === loanId);
  if (loanIdx === -1) return refuse('Loan not found.');
  const loan = state.loans[loanIdx];
  if (!(typeof loan.remaining === 'number' && isFinite(loan.remaining) && loan.remaining > 0)) {
    return refuse('This loan is already paid off.');
  }
  if (!Number.isSafeInteger(newTermWeeks) || newTermWeeks <= 0) return refuse('Invalid term.');

  if (state.banking.creditScore.score < MIN_SCORE_BY_LOAN_TYPE[loan.type]) {
    return refuse(`Need a credit score of ${MIN_SCORE_BY_LOAN_TYPE[loan.type]} to refinance ${withArticle(loan.type)} loan.`);
  }

  const baseByType: Record<Loan['type'], number> = {
    personal: 0.12,
    auto: 0.08,
    business: 0.10,
    mortgage: 0.065,
  };
  const cap = privateBankingAprCap(state);
  // Same floor as a new quote. Refinance recomputes the APR inline rather
  // than through `quoteLoan`, so it needs the politics floor applied here or
  // it becomes the cheaper route to the sub-deposit-cap rate. R3-M2.
  const politicsReduction = politicsAprReduction(state);
  const floor = politicsReduction > 0 ? POLITICS_LOAN_APR_FLOOR : LOAN_APR_FLOOR;
  // ECON-5: the mortgage's PMI / high-down adjustment goes in with the credit
  // terms, ahead of the floor, the cap and the rate environment - the order
  // `quoteLoan` uses at origination.
  let newAPR = Math.max(
    floor,
    baseByType[loan.type] +
      creditScoreAPRAdjustment(state.banking.creditScore.score) +
      mortgageOriginationAprAdjustment(state, loan) -
      politicsReduction
  );
  if (typeof cap === 'number') {
    newAPR = Math.min(newAPR, Math.max(floor, cap));
  }
  // The live rate environment, applied after the cap exactly as `quoteLoan`
  // applies it - otherwise refinancing was the way out of a recession premium.
  const loanDelta = state.banking.rateEnvironment?.loanDelta;
  if (typeof loanDelta === 'number' && isFinite(loanDelta) && loanDelta !== 0) {
    newAPR = effectiveLoanAPR(newAPR, { depositMult: 1, loanDelta });
  }
  const newWeekly = calculatePeriodicPayment(loan.remaining, newAPR, newTermWeeks);

  if (newWeekly > (loan.weeklyPayment ?? 0)) {
    const otherPayments = state.loans.reduce(
      (sum, l, i) => (i === loanIdx ? sum : sum + (typeof l.weeklyPayment === 'number' && isFinite(l.weeklyPayment) ? l.weeklyPayment : 0)),
      0,
    );
    if (exceedsDTI(weeklyIncome, otherPayments, newWeekly)) {
      return refuse('Debt-to-income ratio too high for a shorter term. Try the longer term.');
    }
  }

  const loans = [...state.loans];
  loans[loanIdx] = {
    ...loan,
    rateAPR: newAPR,
    interestRate: newAPR,
    termWeeks: newTermWeeks,
    weeksRemaining: newTermWeeks,
    weeklyPayment: newWeekly,
  };

  return {
    ok: true,
    message: `Refinanced at ${(newAPR * 100).toFixed(2)}% APR: $${Math.round(newWeekly).toLocaleString('en-US')}/wk for ${newTermWeeks} weeks.`,
    next: {
      ...state,
      loans,
      banking: {
        ...state.banking,
        creditScore: {
          ...state.banking.creditScore,
          inquiries: [
            ...state.banking.creditScore.inquiries,
            { weeksLived: state.weeksLived, type: loan.type === 'mortgage' ? 'mortgage' as const : 'loan' as const },
          ],
        },
      },
    },
  };
}

/**
 * Refinance a loan. Resolved once on the snapshot for the player-facing
 * message and once inside the updater against `prev` for the commit, so the
 * charge-free re-pricing stays atomic (CLAUDE.md 4.4).
 */
export const refinanceLoan = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  loanId: string,
  newTermWeeks: number,
  weeklyIncome: number,
): { success: boolean; message: string } => {
  const preview = resolveRefinanceLoan(gameState, loanId, newTermWeeks, weeklyIncome);
  if (!preview.ok) return { success: false, message: preview.message };
  setGameState((prev) => resolveRefinanceLoan(prev, loanId, newTermWeeks, weeklyIncome).next);
  log.info(`Refinanced ${loanId}: ${preview.message}`);
  return { success: true, message: preview.message };
};

