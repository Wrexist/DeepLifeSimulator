/**
 * ContactsActions — favor lifecycle + generic network reach-out.
 *
 * The contact ledger is system-agnostic; this file is the glue between the
 * pure `lib/contacts/favors.ts` helpers and React state updates.
 */

import type { Dispatch, SetStateAction } from 'react';
import { GameState, Relationship } from '../types';
import {
  Favor,
  FavorLedger,
  addFavor as addFavorPure,
  emptyLedger,
  expireFavors as expireFavorsPure,
  redeemFavor as redeemFavorPure,
  BORROWED_CASH_TERM_WEEKS,
  LENT_CASH_TERM_WEEKS,
  OVERDUE_DEBT_BOND_HIT,
  cashLoanRepayableWeek,
  isCashOwedToPlayer,
  openCashDebtTo,
  openCashLoanTo,
  planOverdueDebtCollection,
  termedDebtId,
  favorPhrase,
} from '@/lib/contacts/favors';
import { logger } from '@/utils/logger';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { applyMoneyDelta } from './MoneyActions';
import { recordMetRelationship } from '@/lib/statistics/statisticsTracker';
import { resolveInteraction, addMemory } from '@/lib/social/npcDepth';
import { clampStatByKey } from '@/utils/statUtils';
import {
  currentIntroduction,
  introductionToRelationship,
  meetBlockedReason,
  MEET_ENERGY_COST,
} from '@/lib/social/meetPeople';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import { mindsetEffects, mindsetPrice } from '@/lib/mindset/effects';
import { mirrorChildContactBondToFamily } from '@/lib/parenting/parentingLogic';

const log = logger.scope('ContactsActions');

function ledgerOf(state: GameState): FavorLedger {
  return state.favorLedger ?? emptyLedger();
}

const usd = (n: number): string => `$${Math.round(isFinite(n) ? n : 0).toLocaleString('en-US')}`;

/**
 * SOC2-5: a Contacts action that moved a CHILD's bond moves the Family Bond
 * too, so the paid gesture is not reverted by the next parenting action and
 * the two screens show one number. No-op (same state) for anyone else.
 */
function withChildBondMirrored(state: GameState, contactId: string): GameState {
  const rel = (state.relationships ?? []).find((r) => r?.id === contactId);
  if (!rel || rel.type !== 'child') return state;
  const family = mirrorChildContactBondToFamily(state.family, rel);
  return family === state.family ? state : { ...state, family };
}

// ---------------------------------------------------------------------------
// Overdue debts - squared up before any other dealings with contacts
// ---------------------------------------------------------------------------

/**
 * Collect every borrowed-cash debt that has reached its due week. PURE.
 *
 * The lender takes what cash covers; the rest is booked as overdue bills
 * (`overdueBalance`, v31) - which the weekly arrears pass collects first out of
 * income, which drags the credit score while it stands, and which the canonical
 * net worth already subtracts. Each lender who had to chase you loses
 * `OVERDUE_DEBT_BOND_HIT` bond, once per settlement however many debts they
 * held (older saves can carry several IOUs to one person from before borrowing
 * was limited to one at a time).
 *
 * Returns the SAME state reference when nothing is due, so callers can use
 * identity as "nothing happened". Everything uses fields the save already has:
 * the due week is derived from each IOU's `createdWeek`.
 */
export function settleOverdueContactDebts(state: GameState): { state: GameState; notice: string | null } {
  const week = state.weeksLived;
  if (typeof week !== 'number' || !isFinite(week)) return { state, notice: null };
  const cash = typeof state.stats?.money === 'number' && isFinite(state.stats.money) ? state.stats.money : 0;
  const plan = planOverdueDebtCollection(state.favorLedger, week, cash);
  if (plan.collections.length === 0) return { state, notice: null };

  let next: GameState = { ...state, favorLedger: plan.ledger };
  let toArrears = plan.toArrears;
  if (plan.cashCollected > 0) {
    const paid = applyMoneyDelta(next, -plan.cashCollected, 'Overdue debts collected by contacts');
    // Unreachable in practice (the plan never takes more than the cash on
    // hand), but if the debit is refused the money is still owed - it goes on
    // the overdue bills rather than being forgiven.
    if (paid) next = { ...next, ...paid };
    else toArrears += plan.cashCollected;
  }
  if (toArrears > 0) {
    const standing = typeof state.overdueBalance === 'number' && isFinite(state.overdueBalance)
      ? Math.max(0, state.overdueBalance)
      : 0;
    next = { ...next, overdueBalance: Math.round(standing + toArrears) };
  }

  const lenders = new Set(plan.collections.map((c) => c.contactId));
  const rels = state.relationships ?? [];
  // A lender the player has since removed from their life takes the money but
  // has no bond left to lose.
  const anyLenderKnown = rels.some((r) => r && lenders.has(r.id));
  if (anyLenderKnown) {
    next = {
      ...next,
      relationships: rels.map((r) =>
        r && lenders.has(r.id)
          ? { ...r, relationshipScore: Math.max(0, (r.relationshipScore ?? 0) - OVERDUE_DEBT_BOND_HIT) }
          : r,
      ),
    };
  }

  return { state: next, notice: overdueDebtNotice(plan.collections, rels, toArrears) };
}

/**
 * What the player is told when contacts collect overdue debts - shared by the
 * action path above and the weekly tick, so both say the same thing.
 */
export function overdueDebtNotice(
  collections: readonly { contactId: string; owed: number }[],
  relationships: readonly (Relationship | null | undefined)[],
  toArrears: number,
): string {
  const nameOf = (id: string) => relationships.find((r) => r?.id === id)?.name ?? 'A former contact';
  const anyLenderKnown = collections.some((c) => relationships.some((r) => r?.id === c.contactId));
  const who = collections.map((c) => `${nameOf(c.contactId)} took back the ${usd(c.owed)} you owed`).join('; ');
  const arrearsNote = toArrears > 0 ? ` ${usd(toArrears)} you could not cover went on your overdue bills.` : '';
  return `Past due: ${who}${anyLenderKnown ? ` (bond -${OVERDUE_DEBT_BOND_HIT})` : ''}.${arrearsNote}`;
}

/**
 * Commit `settleOverdueContactDebts` and hand back the settled snapshot.
 *
 * A SEPARATE updater dispatched first, rather than folded into each action's
 * own: both are pure functions of `prev`, so in one batch the action's updater
 * runs against the settled state, and the action's outer checks - run against
 * the settled snapshot returned here - see the same thing it will. Settling
 * twice collects once, because the first pass closes every debt it collects.
 */
function squareUpContactDebts(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
): { state: GameState; notice: string | null } {
  const preview = settleOverdueContactDebts(gameState);
  if (preview.state === gameState) return preview;
  setGameState((prev) => settleOverdueContactDebts(prev).state);
  log.info('Overdue contact debts collected');
  return preview;
}

/**
 * Run a Contacts action after overdue debts are squared up, prefixing what was
 * collected to the action's own message so the player is told both.
 */
function afterSquaringUp<R extends { message: string }>(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  run: (settled: GameState) => R,
): R {
  const squared = squareUpContactDebts(gameState, setGameState);
  const outcome = run(squared.state);
  return squared.notice ? { ...outcome, message: `${squared.notice} ${outcome.message}` } : outcome;
}

/**
 * Record a lightweight Contacts interaction (Call / Hang Out and friends) against
 * a relationship. This is the single source of truth for the recency signal —
 * it stamps `lastInteractionWeek` (so recency dots warm up and the Attention tab
 * clears) and bumps `weeklyInteractions` (the "This wk" fact chip), on top of the
 * relationship-score bump and optional money cost.
 *
 * Moved out of ContactsApp's inline `setGameState` so the UI never mutates state
 * directly (mechanics ground rule #3). The once-per-week gate, the affordability
 * check, the money leg, the score bump, the recency stamp and the action record
 * all happen inside ONE updater against `prev`, so a same-batch double-tap can't
 * charge or bump twice.
 *
 * Overdue debts are collected first (`afterSquaringUp`).
 */
export function recordInteraction(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string,
  action: string,
  cost: number,
  bonus: number
): { success: boolean; message: string } {
  return afterSquaringUp(gameState, setGameState, (settled) =>
    recordInteractionNow(settled, setGameState, contactId, action, cost, bonus));
}

function recordInteractionNow(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string,
  action: string,
  cost: number,
  bonus: number
): { success: boolean; message: string } {
  const rel = gameState.relationships?.find((r) => r.id === contactId);
  if (!rel) return { success: false, message: 'Contact not found.' };
  const ws = gameState.weeksLived ?? 0;
  // Pre-checks for immediate UI feedback; the authoritative re-check is inside
  // the updater below.
  if (rel.actions?.[action] === ws) {
    return { success: false, message: 'Already used this week.' };
  }
  // A Socialite pays more for a hangout (lib/mindset/effects.ts). Priced HERE,
  // from the base the screen passes, so the charge never depends on the screen
  // having applied it; the button reads the same multiplier to show the price.
  const price = mindsetPrice(cost, mindsetEffects(gameState).socialCost);
  if (price > 0 && (gameState.stats?.money ?? 0) < price) {
    return { success: false, message: `Need $${price.toLocaleString('en-US')}.` };
  }

  // VARIED OUTCOME: the same action lands differently depending on the NPC's
  // mood, their memory of you, and whether it satisfies their current want.
  // Deterministic (seeded on weeksLived + id + action) so a reload can't re-roll
  // the result. With no depth fields present the delta collapses to `bonus`
  // (legacy flat behaviour) - the previewed message here matches what the
  // updater applies in the common (no concurrent change) case.
  // A Socialite bonds faster (lib/mindset/effects.ts) - the same multiplier in
  // the preview message and the commit.
  const preview = resolveInteraction(rel, action, bonus, ws, mindsetEffects(gameState).bondGain);

  // Every rejection inside mirrors an outer guard above, so the updater's
  // `return prev` paths are same-batch RACE protection for state, not the
  // reported outcome (which must not depend on React's batching order).
  setGameState((prev) => {
    const rels = prev.relationships ?? [];
    const idx = rels.findIndex((r) => r.id === contactId);
    if (idx === -1) return prev;
    const target = rels[idx];
    const prevWs = prev.weeksLived ?? 0;
    if (target.actions?.[action] === prevWs) return prev; // already used this week
    const prevPrice = mindsetPrice(cost, mindsetEffects(prev).socialCost);
    if (prevPrice > 0 && (prev.stats?.money ?? 0) < prevPrice) return prev; // can't afford

    // Reset the weekly counter when the last interaction was in an earlier week.
    const weeklyInteractions =
      target.lastInteractionWeek === prevWs ? (target.weeklyInteractions ?? 0) + 1 : 1;

    const outcome = resolveInteraction(target, action, bonus, prevWs, mindsetEffects(prev).bondGain);
    const updatedRel: Relationship = {
      ...target,
      relationshipScore: Math.max(0, Math.min(100, (target.relationshipScore ?? 0) + outcome.scoreDelta)),
      actions: { ...(target.actions ?? {}), [action]: prevWs },
      lastInteractionWeek: prevWs,
      weeklyInteractions,
      npcMood: outcome.npcMood ?? target.npcMood,
      // Only advance the want when this action satisfied it.
      npcWant: outcome.npcWant ?? target.npcWant,
      // Record a memory only for notable outcomes (satisfying a want).
      npcMemories: outcome.memory ? addMemory(target.npcMemories ?? [], outcome.memory) : target.npcMemories,
    };
    const newRels = [...rels];
    newRels[idx] = updatedRel;
    let next: GameState = { ...prev, relationships: newRels };
    if (prevPrice > 0) {
      const paid = applyMoneyDelta(next, -prevPrice, `${action} with ${target.name}`);
      if (!paid) return prev; // affordability failed inside the delta - abort
      next = { ...next, ...paid };
    }
    return withChildBondMirrored(next, contactId);
  });

  return { success: true, message: preview.message };
}

/**
 * Record a new IOU between the player and a contact. Caller provides the
 * Favor sans `status` - we always create with status='open'.
 *
 * Idempotent by `favor.id`: a same-batch double-fire (or a producer that runs
 * again on re-render with a stable per-week id) can't append a duplicate favor
 * row. Callers should pass a stable id (e.g. `goodwill-<contactId>-<week>`).
 */
export function recordFavor(
  setGameState: Dispatch<SetStateAction<GameState>>,
  favor: Omit<Favor, 'status'>
): void {
  setGameState((prev) => {
    const ledger = ledgerOf(prev);
    if (ledger.favors.some((f) => f.id === favor.id)) return prev; // already recorded
    return { ...prev, favorLedger: addFavorPure(ledger, favor) } as GameState;
  });
  log.info(`Favor recorded: ${favor.id} (${favor.direction}, ${favor.kind}, value ${favor.value})`);
}

/**
 * Lend cash to a contact - the natural producer of an `owed-to-player` money
 * favor (the redeem side of the ledger, which otherwise had no producers so the
 * Redeem button never rendered). Debits the player now and books an IOU the
 * contact repays via `redeemFavor` (which credits the cash back) once
 * `LENT_CASH_TERM_WEEKS` have passed.
 *
 * Once per week per contact, and ONE loan per contact at a time. Lend + redeem
 * used to round-trip in the same week, so the +2 bond bump was free and
 * repeatable: a probe took a parent from 50 to 70 bond in ten weeks for $0. The
 * term makes the cash really leave for a month, and the one-at-a-time rule caps
 * the bump at once per term per contact.
 *
 * The debit, the IOU, the small goodwill bump and the recency stamp all happen
 * in ONE updater against `prev`, so a same-batch double-tap can neither
 * double-charge nor mint two IOUs (stable per-week id).
 */
export function lendMoney(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string,
  amount: number
): { success: boolean; message: string } {
  return afterSquaringUp(gameState, setGameState, (settled) =>
    lendMoneyNow(settled, setGameState, contactId, amount));
}

/** Why `contactId` cannot be lent cash this week, or null. For the action and the button. */
export function lendBlockedReason(state: GameState, contactId: string): string | null {
  const rel = state.relationships?.find((r) => r.id === contactId);
  if (!rel) return 'Contact not found.';
  const minor = minorMoneyBlockedReason(rel);
  if (minor) return minor;
  if (rel.actions?.['lendmoney'] === (state.weeksLived ?? 0)) {
    return `You already lent ${rel.name} money this week.`;
  }
  const outstanding = openCashLoanTo(ledgerOf(state), contactId);
  if (outstanding) {
    return `${rel.name} still owes you ${usd(outstanding.value)} - one loan at a time.`;
  }
  return null;
}

function lendMoneyNow(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string,
  amount: number
): { success: boolean; message: string } {
  const rel = gameState.relationships?.find((r) => r.id === contactId);
  if (!rel) return { success: false, message: 'Contact not found.' };
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, message: 'Invalid amount.' };
  }
  const ws = gameState.weeksLived ?? 0;
  // Pre-checks for immediate UI feedback; the authoritative re-checks are inside
  // the updater below.
  const blocked = lendBlockedReason(gameState, contactId);
  if (blocked) return { success: false, message: blocked };
  if ((gameState.stats?.money ?? 0) < amount) {
    return { success: false, message: `Need $${amount.toLocaleString('en-US')} to lend.` };
  }

  // As in recordInteraction: the inner guards mirror the outer ones and exist
  // to protect STATE against a same-batch double-tap.
  setGameState((prev) => {
    const rels = prev.relationships ?? [];
    const idx = rels.findIndex((r) => r.id === contactId);
    if (idx === -1) return prev;
    const target = rels[idx];
    const prevWs = prev.weeksLived ?? 0;
    if (minorMoneyBlockedReason(target)) return prev;
    if (target.actions?.['lendmoney'] === prevWs) return prev; // already lent this week
    if (openCashLoanTo(ledgerOf(prev), contactId)) return prev; // they still owe you

    // Debit the loan atomically; abort if it can no longer be afforded.
    const debit = applyMoneyDelta(prev, -amount, `Lent $${amount.toLocaleString('en-US')} to ${target.name}`);
    if (!debit) return prev;

    // Book the owed-to-player money IOU (stable id → same-batch double-tap safe).
    const favorId = `loan-${contactId}-${prevWs}`;
    const ledger = ledgerOf(prev);
    const nextLedger = ledger.favors.some((f) => f.id === favorId)
      ? ledger
      : addFavorPure(ledger, {
          id: favorId,
          contactId,
          direction: 'owed-to-player',
          kind: 'money',
          value: amount,
          createdWeek: prevWs,
          note: `${target.name} owes you $${amount.toLocaleString('en-US')}`,
        });

    // Lending builds goodwill - small bond bump + recency stamp (mirrors the
    // recency bookkeeping in recordInteraction / handleAskMoney).
    const weeklyInteractions =
      target.lastInteractionWeek === prevWs ? (target.weeklyInteractions ?? 0) + 1 : 1;
    const updatedRel: Relationship = {
      ...target,
      relationshipScore: Math.max(0, Math.min(100, (target.relationshipScore ?? 0) + 2)),
      actions: { ...(target.actions ?? {}), lendmoney: prevWs },
      lastInteractionWeek: prevWs,
      weeklyInteractions,
    };
    const newRels = [...rels];
    newRels[idx] = updatedRel;
    return withChildBondMirrored({ ...prev, ...debit, relationships: newRels, favorLedger: nextLedger }, contactId);
  });

  const repayable = formatLifeWeek(ws + LENT_CASH_TERM_WEEKS, gameState.lifeStartWeek);
  return {
    success: true,
    message: `You lent ${rel.name} $${amount.toLocaleString('en-US')}. They can pay you back from ${repayable}.`,
  };
}

// ---------------------------------------------------------------------------
// Ask to borrow - cash FROM a contact, as a debt with a due date
// ---------------------------------------------------------------------------

/** Refusals in a row after which a contact always says yes. */
export const BORROW_PITY_REFUSALS = 5;

/**
 * Whether a borrow request lands, and for how much. PURE - the roll is passed
 * in, so the preview and the commit agree and the updater stays StrictMode-pure.
 * Success scales with bond; `BORROW_PITY_REFUSALS` straight refusals guarantee
 * the next one.
 */
export function borrowOutcome(rel: Relationship, roll: number): { granted: boolean; amount: number } {
  const score = typeof rel.relationshipScore === 'number' && isFinite(rel.relationshipScore) ? rel.relationshipScore : 0;
  const attempts = rel.moneyRequestAttempts ?? 0;
  const granted = attempts >= BORROW_PITY_REFUSALS || roll < Math.min(0.85, score / 150);
  return { granted, amount: granted ? Math.round(25 + score * 1.5) : 0 };
}

/** Why `contactId` cannot be asked for money this week, or null. For the action and the button. */
/**
 * SOC-17: cash runs between adults. A newborn (bond 75) said yes to a loan of
 * $137 at even odds and then collected it as an overdue debt, which breaks the
 * fiction and is another route that moves a child's Contacts-only bond. One
 * predicate for both money rows, so the button and the action agree.
 */
function minorMoneyBlockedReason(rel: Relationship): string | null {
  if (rel.type !== 'child') return null;
  const age = typeof rel.age === 'number' && Number.isFinite(rel.age) ? rel.age : 0;
  return age < 18 ? `${rel.name} is too young to handle money.` : null;
}

export function borrowBlockedReason(state: GameState, contactId: string): string | null {
  const rel = state.relationships?.find((r) => r.id === contactId);
  if (!rel) return 'Contact not found.';
  const minor = minorMoneyBlockedReason(rel);
  if (minor) return minor;
  if (rel.actions?.['askmoney'] === (state.weeksLived ?? 0)) return 'Already asked this week.';
  const debt = openCashDebtTo(ledgerOf(state), contactId);
  if (debt) return `You still owe ${rel.name} ${usd(debt.value)} - pay it back first.`;
  return null;
}

export interface BorrowResult {
  success: boolean;
  /** Whether the contact said yes. A refusal is still a committed action (bond, pity counter). */
  granted: boolean;
  message: string;
}

/**
 * PURE: what asking `contactId` to borrow does to `state`. `next: null` refuses.
 * Called once on the caller's snapshot for the report and once on `prev`.
 */
function resolveBorrow(
  state: GameState,
  contactId: string,
  roll: number,
): { result: BorrowResult; next: GameState | null } {
  const refuse = (message: string) => ({ result: { success: false, granted: false, message }, next: null });
  const blocked = borrowBlockedReason(state, contactId);
  if (blocked) return refuse(blocked);
  // The week is written into the IOU's id and `createdWeek`, which is what its
  // due date is derived from - a fallback week would book a debt that is due
  // the moment the counter is repaired. Refuse instead (the `askNetworkFavor`
  // reasoning).
  const ws = state.weeksLived;
  if (typeof ws !== 'number' || !isFinite(ws) || ws < 0) {
    return refuse('This save has no usable week counter - reload and try again.');
  }
  const rels = state.relationships ?? [];
  const idx = rels.findIndex((r) => r.id === contactId);
  const target = rels[idx];
  const { granted, amount } = borrowOutcome(target, roll);
  // Asking counts as a contact - stamp recency so the dot warms and the
  // Attention tab clears (weeklyInteractions resets in a fresh week).
  const weeklyInteractions = target.lastInteractionWeek === ws ? (target.weeklyInteractions ?? 0) + 1 : 1;
  const updatedRel: Relationship = {
    ...target,
    relationshipScore: Math.max(0, (target.relationshipScore ?? 0) + (granted ? -3 : -5)),
    actions: { ...(target.actions ?? {}), askmoney: ws },
    moneyRequestAttempts: granted ? 0 : (target.moneyRequestAttempts ?? 0) + 1,
    lastMoneyRequest: ws,
    lastInteractionWeek: ws,
    weeklyInteractions,
  };
  const newRels = [...rels];
  newRels[idx] = updatedRel;
  const asked: GameState = withChildBondMirrored({ ...state, relationships: newRels }, contactId);
  if (!granted) {
    return { result: { success: true, granted: false, message: `${target.name} said no this time. (-5)` }, next: asked };
  }
  const grant = applyMoneyDelta(asked, amount, `Borrowed from ${target.name}`);
  if (!grant) return refuse(`${target.name} could not lend you anything right now.`);
  // A real owed-by-player IOU. Its due date is `createdWeek + BORROWED_CASH_TERM_WEEKS`
  // (derived, not stored); past it, `settleOverdueContactDebts` collects it.
  // Stable per-week id (once-per-week gate), so a double tap cannot mint two.
  // A TERMED id: only these carry a due date (see `TERMED_DEBT_ID_PREFIX`).
  const iouId = termedDebtId(contactId, ws);
  const ledger = ledgerOf(state);
  const nextLedger = ledger.favors.some((f) => f.id === iouId)
    ? ledger
    : addFavorPure(ledger, {
        id: iouId,
        contactId,
        direction: 'owed-by-player',
        kind: 'money',
        value: amount,
        createdWeek: ws,
        note: `Borrowed ${usd(amount)} from ${target.name}`,
      });
  const due = formatLifeWeek(ws + BORROWED_CASH_TERM_WEEKS, state.lifeStartWeek);
  return {
    result: {
      success: true,
      granted: true,
      message: `${target.name} lent you ${usd(amount)} (-3). Pay it back by ${due}.`,
    },
    next: { ...asked, ...grant, favorLedger: nextLedger },
  };
}

/**
 * "Ask to borrow" - cash from a personal contact, booked as a debt that falls
 * due `BORROWED_CASH_TERM_WEEKS` later.
 *
 * It used to live inline in ContactsApp and book an IOU with no due date that
 * nothing ever read: $25 + 1.5 x bond, guaranteed after five refusals, never
 * repaid, never counted. Relationships became a cash faucet, which §4.7 says
 * they must never be. Now:
 *   - one open debt per lender - repay before asking the same person again;
 *   - past the due week it is collected (cash first, the rest as overdue
 *     bills) with a bond hit, the next time the player takes a contact or
 *     Favors action - see `settleOverdueContactDebts`.
 *
 * `roll` is drawn by the caller (0..1) so this stays a pure preview/commit pair.
 */
export function borrowMoney(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string,
  roll: number,
): BorrowResult {
  return afterSquaringUp(gameState, setGameState, (settled) => {
    const preview = resolveBorrow(settled, contactId, roll);
    if (preview.next) setGameState((prev) => resolveBorrow(prev, contactId, roll).next ?? prev);
    return preview.result;
  });
}

/**
 * Redeem (close) an open favor. If it's a money IOU owed-to-player,
 * also credit the cash. Money owed-by-player should be paid via the regular
 * money flow; this function only flips the ledger state and returns the favor.
 */
/**
 * Why `favor` cannot be redeemed from `state`, or null when it can.
 *
 * Extracted 2026-08-15. Three of these rejections used to live ONLY inside
 * `redeemFavor`'s updater - the expiry gate, the invalid-amount gate and a
 * refused non-money payout - and were reported through a `let redeemed` flag
 * read after `setGameState`. That read is only reliable for the FIRST
 * functional update of a React batch (see
 * `__tests__/refactor/updaterTimingContract.test.tsx`), so a legitimate redeem
 * that happened not to be first reported "Could not redeem this favor right
 * now" for a favour it had just paid out. Same defect as the 2026-08-15
 * player report.
 *
 * One predicate, called outside for the report and inside as the race guard,
 * so the two can never disagree - and the player now gets the REAL reason
 * ("expired", "invalid amount") instead of a generic "could not".
 *
 * `resolveNonMoneyFavor` is pure, so calling it here as well as in the commit
 * costs only the allocation.
 */
export function favorRedeemBlocker(state: GameState, favor: Favor): string | null {
  if (favor.status !== 'open') return 'Favor already closed';

  /**
   * Past its expiry counts as closed even if the tick has not stamped it yet.
   *
   * `expireFavors` runs in the weekly tick, so between the expiry week arriving
   * and the next tick a favour sits `open` with `expiresWeek` behind it. That
   * gap only became reachable when network favours introduced expiries the
   * player can hold for weeks. Refusing makes the deadline mean the same thing
   * whether or not a tick has run.
   *
   * The `?? 0` fallback stays ON PURPOSE (unlike favour CREATION, which
   * refuses): an absent week counter means the deadline cannot be evaluated,
   * and the lenient reading pays out a favour the player genuinely earned,
   * while the strict reading denies it over a field unrelated to the favour.
   * A non-finite counter is corruption rather than absence and IS rejected -
   * `nowWeek >= NaN` is false, so it would otherwise skip the gate.
   */
  const nowWeek = state.weeksLived ?? 0;
  if (favor.expiresWeek !== undefined) {
    if (
      typeof favor.expiresWeek !== 'number' ||
      !isFinite(favor.expiresWeek) ||
      !isFinite(nowWeek)
    ) {
      return 'This favor has an unusable expiry date.';
    }
    if (nowWeek >= favor.expiresWeek) return 'This favor has expired.';
  }

  // Cash IOU owed-to-player → the amount must be usable BEFORE anything flips.
  // A redeemed-but-unpaid IOU is unrecoverable.
  if (isCashOwedToPlayer(favor)) {
    if (typeof favor.value !== 'number' || !isFinite(favor.value) || favor.value <= 0) {
      return 'This favor has an invalid amount.';
    }
    /**
     * Lent cash comes back after `LENT_CASH_TERM_WEEKS`, not the week it left.
     * Same-week redemption made lending a free, repeatable +2 bond. A
     * non-finite week counter cannot show the term has passed, so it refuses -
     * the same reading the expiry gate above gives corruption.
     */
    const repayable = cashLoanRepayableWeek(favor);
    if (!isFinite(nowWeek)) return 'This loan cannot be called in right now.';
    if (nowWeek < repayable) {
      const wait = Math.ceil(repayable - nowWeek);
      return `They can pay you back in ${wait} week${wait === 1 ? '' : 's'}.`;
    }
    return null;
  }

  /**
   * Non-money favour → its effect must not be REFUSED.
   *
   * `resolveNonMoneyFavor` returns `rejected` only when the player is still
   * owed something (a discount credit that could not be applied), so the favour
   * stays open. A `noop` - reputation already capped, no heat to clear, intro
   * already made - still closes it: the contact HAS done the thing, and leaving
   * it open would let the player farm the same IOU until the state moved.
   */
  if (resolveNonMoneyFavor(state, favor).outcome === 'rejected') {
    return 'That favor cannot be called in right now.';
  }
  return null;
}

export function redeemFavor(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  favorId: string
): { success: boolean; message: string; favor?: Favor } {
  return afterSquaringUp(gameState, setGameState, (settled) => redeemFavorNow(settled, setGameState, favorId));
}

function redeemFavorNow(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  favorId: string
): { success: boolean; message: string; favor?: Favor } {
  const ledger = ledgerOf(gameState);
  const target = ledger.favors.find((f) => f.id === favorId);
  if (!target) return { success: false, message: 'Favor not found' };
  const blocked = favorRedeemBlocker(gameState, target);
  if (blocked) return { success: false, message: blocked, favor: target };

  // H-8/H-9: fold the cash credit and the ledger flip into ONE updater that
  // re-checks the favor's status against `prev`. The previous code gated on the
  // stale `gameState`, credited money in one setGameState call, then flipped the
  // ledger in a separate call - so two rapid taps both passed the outer gate and
  // both paid out (a credit never overdraft-rejects) while the ledger closed
  // once: a same-batch double-credit money printer. Re-checking `prev` here makes
  // the second tap a no-op.
  setGameState((prev) => {
    const prevLedger = ledgerOf(prev);
    const fresh = prevLedger.favors.find((f) => f.id === favorId);
    if (!fresh) return prev;
    // Same predicate as the outer report - here it is the same-batch race guard
    // (already redeemed this batch, or the state moved under us).
    if (favorRedeemBlocker(prev, fresh)) return prev;

    // Cash IOU owed-to-player → flip and credit together.
    if (fresh.kind === 'money' && fresh.direction === 'owed-to-player') {
      const value = fresh.value;
      // Re-narrowed for the type checker; `favorRedeemBlocker` already refused
      // an unusable amount above.
      if (typeof value !== 'number' || !isFinite(value) || value <= 0) return prev;
      const flipped = {
        ...prev,
        favorLedger: redeemFavorPure(prevLedger, favorId),
      } as GameState;
      const credit = applyMoneyDelta(flipped, value, `Favor redeemed from ${fresh.contactId}`);
      if (!credit) return prev; // credit rejected → leave the favor open
      return { ...flipped, ...credit };
    }

    /**
     * Non-money favor → apply its EFFECT, then flip the ledger.
     *
     * This used to flip and nothing else, which meant `influence`, `discount`,
     * `safety` and `intro` were four favor kinds whose Redeem button changed a
     * label and no state. Nothing produced them at the time, so it was
     * invisible; `askNetworkFavor` (X-2) makes them reachable, and a reachable
     * no-op is a lie the player can see.
     */
    const effect = resolveNonMoneyFavor(prev, fresh);
    if (effect.outcome === 'rejected') return prev; // race guard; mirrored outside
    const withEffect = effect.outcome === 'applied' ? effect.state : prev;
    return {
      ...withEffect,
      favorLedger: redeemFavorPure(ledgerOf(withEffect), favorId),
    } as GameState;
  });
  log.info(`Redeemed favor ${favorId}`);
  return { success: true, message: 'Favor redeemed', favor: target };
}

/**
 * Repay an owed-by-player money IOU. Debits the player's cash and flips the
 * favor to `redeemed`. A pure money sink - the borrowed cash was already granted
 * when the IOU was created, so repaying only returns money to zero-out the debt
 * (no printing).
 *
 * Same double-tap guard as `redeemFavor`: the debit + ledger flip happen in ONE
 * updater that re-checks the favor's status against `prev`, so two rapid taps
 * only debit once. `applyMoneyDelta`'s overdraft reject keeps an unaffordable
 * repay from ever closing the debt.
 *
 * Repaying a debt that is already past due IS the overdue collection: it is
 * squared up first, with the same bond cost and the same cash-then-overdue-bills
 * split, so paying late by hand and being collected from are one outcome.
 */
export function repayFavor(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  favorId: string
): { success: boolean; message: string; favor?: Favor } {
  const squared = squareUpContactDebts(gameState, setGameState);
  const before = ledgerOf(gameState).favors.find((f) => f.id === favorId);
  const after = ledgerOf(squared.state).favors.find((f) => f.id === favorId);
  if (squared.notice && before?.status === 'open' && after && after.status !== 'open') {
    // This very debt was the overdue one - squaring up settled it.
    return { success: true, message: squared.notice, favor: after };
  }
  const outcome = repayFavorNow(squared.state, setGameState, favorId);
  return squared.notice ? { ...outcome, message: `${squared.notice} ${outcome.message}` } : outcome;
}

function repayFavorNow(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  favorId: string
): { success: boolean; message: string; favor?: Favor } {
  const ledger = ledgerOf(gameState);
  const target = ledger.favors.find((f) => f.id === favorId);
  if (!target) return { success: false, message: 'Favor not found' };
  if (target.status !== 'open') return { success: false, message: 'Favor already closed' };
  if (target.direction !== 'owed-by-player' || target.kind !== 'money') {
    return { success: false, message: 'Only cash debts you owe can be repaid.' };
  }
  if (typeof target.value !== 'number' || !isFinite(target.value) || target.value <= 0) {
    return { success: false, message: 'This debt has an invalid amount.' };
  }
  if ((gameState.stats?.money ?? 0) < target.value) {
    return { success: false, message: `Need $${target.value.toLocaleString('en-US')} to repay.` };
  }

  // Every inner rejection mirrors an outer guard above (not found / closed /
  // wrong direction or kind / invalid amount / unaffordable).
  setGameState((prev) => {
    const prevLedger = ledgerOf(prev);
    const fresh = prevLedger.favors.find((f) => f.id === favorId);
    if (!fresh || fresh.status !== 'open') return prev; // already repaid this batch
    if (fresh.direction !== 'owed-by-player' || fresh.kind !== 'money') return prev;
    if (typeof fresh.value !== 'number' || !isFinite(fresh.value) || fresh.value <= 0) {
      return prev;
    }
    // Debit BEFORE flipping; if unaffordable, keep the debt open.
    const debit = applyMoneyDelta(prev, -fresh.value, `Repaid loan to ${fresh.contactId}`);
    if (!debit) return prev;
    return {
      ...prev,
      ...debit,
      favorLedger: redeemFavorPure(prevLedger, favorId),
    } as GameState;
  });

  log.info(`Repaid favor ${favorId} ($${target.value})`);
  return { success: true, message: 'Debt repaid.', favor: target };
}

/**
 * Mark every favor whose expiresWeek has passed as expired. Called from the
 * weekly tick.
 */
export function tickFavors(
  setGameState: Dispatch<SetStateAction<GameState>>,
  currentWeek: number
): void {
  setGameState((prev) => {
    const before = ledgerOf(prev);
    const after = expireFavorsPure(before, currentWeek);
    if (after === before) return prev;
    return { ...prev, favorLedger: after } as GameState;
  });
}

// ---------------------------------------------------------------------------
// X-2 - network contacts you can actually deal with
// ---------------------------------------------------------------------------

/**
 * PLAYER REPORT (BBQ, 2026-08-11): "Contacts are vendors which you can't
 * associate with (business, political)."
 *
 * He was right, and the gap was wider than the missing button. `favors.ts`
 * declares four non-money favor kinds - `influence`, `discount`, `safety`,
 * `intro` - explicitly for political and vendor contacts, and NOTHING in the
 * game produced any of them. `ContactsApp` only ever created `money` favors,
 * from personal contacts. So the network half of the Contacts app was a
 * read-only directory: hero, Overview, Tags, "Back to network".
 *
 * The button alone would not have fixed it. `redeemFavor` handles a non-money
 * favor by flipping the ledger entry and doing nothing else, so shipping an
 * "Ask a favor" action on its own would have produced a Redeem button that
 * changes a label and no state - the same "UI names an outcome the code does
 * not produce" defect this whole audit is about, freshly minted. So the ask and
 * the payoff land together.
 *
 * Everything here rides on state that already exists. No new field, no
 * migration: the cooldown IS the ledger (one open favor per contact), and each
 * payoff routes through a system already in the save.
 */

/** How long an unredeemed network favor stays callable. */
export const NETWORK_FAVOR_EXPIRY_WEEKS = 12;

/**
 * Weeks between two favours from the same network contact, counted from the
 * last ASK (exploit sweep, 2026-10-19).
 *
 * "One open favour per contact" was the only limit, and a favour can be
 * redeemed the week it is asked, so ask -> redeem re-armed every week: a
 * dark-web vendor's discount paid up to $25,000 cash weekly and a lobbyist +6
 * reputation weekly, forever. Counted from `createdWeek` of the newest
 * network favour for that contact, which the ledger already keeps after
 * redemption - no new save field.
 */
export const NETWORK_FAVOR_COOLDOWN_WEEKS = 12;

/** Weeks until `contactId` can be asked for another network favour (0 = now). */
export function networkFavorCooldownLeft(ledger: FavorLedger, contactId: string, week: number): number {
  let last = Number.NEGATIVE_INFINITY;
  for (const f of ledger.favors ?? []) {
    if (f.contactId !== contactId || !f.id.startsWith('network-favor-')) continue;
    if (typeof f.createdWeek === 'number' && isFinite(f.createdWeek)) last = Math.max(last, f.createdWeek);
  }
  if (!isFinite(last) || !isFinite(week)) return 0;
  return Math.max(0, Math.ceil(last + NETWORK_FAVOR_COOLDOWN_WEEKS - week));
}

/** Bond a gift's recipient needs before the generosity leaves them owing you one. */
export const GOODWILL_FAVOR_MIN_BOND = 70;

/**
 * Weeks between two goodwill favours from the same person (ACT-8, 2026-10-21).
 *
 * A generous gift at a strong bond records an `intro` favour, and redeeming an
 * intro mints a new friend. "One OPEN goodwill favour per contact" was the only
 * limit, so gift -> redeem re-armed every week: an unbounded supply of new
 * contacts from one partner. Counted from the newest goodwill favour's
 * `createdWeek`, which the ledger keeps after redemption - no new save field,
 * the same shape as `networkFavorCooldownLeft`.
 */
export const GOODWILL_FAVOR_COOLDOWN_WEEKS = NETWORK_FAVOR_COOLDOWN_WEEKS;

/**
 * The goodwill favour a gift to `contactId` earns right now, or null. Pure, so
 * the gift handler and a test read one rule.
 */
export function goodwillFavorFor(state: GameState, contactId: string): Omit<Favor, 'status'> | null {
  const rel = (state.relationships ?? []).find((r) => r && r.id === contactId);
  if (!rel || (rel.relationshipScore ?? 0) < GOODWILL_FAVOR_MIN_BOND) return null;
  const ledger = ledgerOf(state);
  const week = state.weeksLived ?? 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const f of ledger.favors ?? []) {
    if (f.contactId !== contactId || f.direction !== 'owed-to-player') continue;
    // Any open favour still blocks, whatever produced it.
    if (f.status === 'open') return null;
    if (f.id.startsWith('goodwill-') && typeof f.createdWeek === 'number' && isFinite(f.createdWeek)) {
      last = Math.max(last, f.createdWeek);
    }
  }
  if (isFinite(last) && week < last + GOODWILL_FAVOR_COOLDOWN_WEEKS) return null;
  return {
    id: `goodwill-${contactId}-${week}`,
    contactId,
    direction: 'owed-to-player',
    kind: 'intro',
    value: 25,
    createdWeek: week,
    note: `${rel.name ?? 'They'} owes you a favor after your generosity`,
  };
}

/** Standing a network contact needs before they will owe you anything. */
export const NETWORK_FAVOR_MIN_STRENGTH = 40;

/** Reputation granted by an `influence` favor. */
export const INFLUENCE_FAVOR_REPUTATION = 6;

/** Dark-web heat cleared by a `safety` favor. */
export const SAFETY_FAVOR_HEAT_RELIEF = 20;

/**
 * What each kind of network contact can be asked for.
 *
 * Personal kinds (`family`, `partner`, `friend`) are absent on purpose - they
 * already have Call / Hang Out / lend, and `money` is their favor.
 */
export const FAVOR_KIND_BY_CONTACT: Record<string, Favor['kind']> = {
  lobbyist: 'influence',
  alliance: 'influence',
  vendor: 'discount',
  business: 'intro',
  employee: 'safety',
};

/**
 * One stable id per contact per week, so a double-tap cannot mint two.
 *
 * @param contactId - the aggregated contact's id
 * @param week - `weeksLived` at the moment of asking
 * @returns a deterministic favour id
 */
export const networkFavorId = (contactId: string, week: number): string =>
  `network-favor-${contactId}-${week}`;

/** The minimum a caller must know about a contact to ask it for a favour. */
export interface NetworkFavorContact {
  id: string;
  name: string;
  /** `ContactKind` from the aggregator - matched against FAVOR_KIND_BY_CONTACT. */
  kind: string;
  /** 0..100, derived per source system by `aggregateContacts`. */
  strength: number;
}

export interface AskFavorResult {
  success: boolean;
  message: string;
  favorId?: string;
}

/**
 * Ask a network contact to owe you one.
 *
 * Scarcity without a new save field: a contact can carry only ONE open favor at
 * a time, and it expires. "You cannot call in a second favor while the first is
 * outstanding" is both the natural rule and, conveniently, already recorded in
 * the ledger - so the cooldown needs nowhere to live.
 *
 * `strength` is passed in rather than read here because it is DERIVED per
 * source system (lobbyist retainer, vendor reputation, company headcount) and
 * has no single home on `GameState`; `aggregateContacts` is what knows it.
 */
export function askNetworkFavor(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contact: NetworkFavorContact
): AskFavorResult {
  const kind = FAVOR_KIND_BY_CONTACT[contact.kind];
  if (!kind) {
    return { success: false, message: 'This contact is not part of your network.' };
  }
  if (!isFinite(contact.strength) || contact.strength < NETWORK_FAVOR_MIN_STRENGTH) {
    return {
      success: false,
      message: `${contact.name} does not know you well enough yet.`,
    };
  }

  // Snapshot pre-check, for immediate UI feedback only. The authoritative
  // version runs against `prev` inside the updater below.
  const ledger = ledgerOf(gameState);
  if (ledger.favors.some((f) => f.contactId === contact.id && f.status === 'open')) {
    return { success: false, message: `${contact.name} already owes you one.` };
  }

  const preview = resolveAskNetworkFavor(gameState, contact, kind);
  if (!preview.next) return preview.result;
  setGameState((prev) => resolveAskNetworkFavor(prev, contact, kind).next ?? prev);
  log.info(`Network favor asked: ${preview.result.favorId} (${kind})`);
  return preview.result;
}

/**
 * PURE: what does asking `contact` for a `kind` favour do to `state`?
 *
 * `next: null` means refuse. Called once against the caller's snapshot for the
 * outcome and once against `prev` for the state.
 *
 * ── Why (2026-08-15) ──────────────────────────────────────────────────────
 *
 * This used to hold a "pessimistic capture" - `let outcome` assigned inside the
 * updater and read after it - added on the advice of `updaterResultRatchet`,
 * which at the time treated that shape as the fix. It is not: a capture is only
 * readable for the FIRST functional update of a React batch, so on any deferred
 * dispatch it reported "Could not ask right now." for a favour that HAD been
 * booked. Three of its refusals had no outer mirror at all, so they could only
 * ever be reported this way; each now returns its real reason.
 */
function resolveAskNetworkFavor(
  state: GameState,
  contact: { id: string; name: string; strength: number },
  kind: Favor['kind'],
): { result: AskFavorResult; next: GameState | null } {
  {
    if (state.showDeathPopup) {
      return { result: { success: false, message: 'Could not ask right now.' }, next: null };
    }
    const prevLedger = ledgerOf(state);

    /**
     * REFUSE rather than fall back to week 0.
     *
     * Creation is the asymmetric half. `prevWeek` is written into three durable
     * places - the id, `createdWeek` and `expiresWeek` - so a `?? 0` fallback on
     * a save whose real week is 500 books a favour stamped week 0 that expires
     * at week 12, i.e. one that is already dead the moment the field is
     * repaired. Refusing the ask costs the player one tap; booking that favour
     * costs them the favour, silently and unrecoverably.
     *
     * Redemption deliberately does NOT mirror this - see the note there.
     */
    const prevWeek = state.weeksLived;
    if (typeof prevWeek !== 'number' || !isFinite(prevWeek) || prevWeek < 0) {
      log.warn(`Cannot ask a favor without a usable week counter`, { weeksLived: state.weeksLived });
      return {
        result: { success: false, message: 'This save has no usable week counter - reload and try again.' },
        next: null,
      };
    }
    // The id is derived from `prev`, NOT from the snapshot read above. It encodes
    // the week deliberately - that encoding is half the double-tap guard - so
    // building it from a stale snapshot would let a favor carry an id saying one
    // week while `createdWeek` and `expiresWeek` said the next, if a tick landed
    // between render and commit. Worse, the stale id could collide with a
    // already-closed favor from that earlier week and refuse a legitimate ask.
    const id = networkFavorId(contact.id, prevWeek);
    if (prevLedger.favors.some((f) => f.id === id)) {
      return { result: { success: false, message: `You already asked ${contact.name} this week.` }, next: null };
    }
    if (prevLedger.favors.some((f) => f.contactId === contact.id && f.status === 'open')) {
      return { result: { success: false, message: `${contact.name} already owes you one.` }, next: null };
    }
    const wait = networkFavorCooldownLeft(prevLedger, contact.id, prevWeek);
    if (wait > 0) {
      return {
        result: { success: false, message: `${contact.name} will owe you again in ${wait} week${wait === 1 ? '' : 's'}.` },
        next: null,
      };
    }
    const favor: Omit<Favor, 'status'> = {
      id,
      contactId: contact.id,
      direction: 'owed-to-player',
      kind,
      // Scales with standing, so a stronger contact is worth more to know.
      // Clamped to the 0..100 the `strength` field documents: every producer in
      // `lib/contacts/aggregator.ts` already clamps, but this function is
      // exported and a future caller has no such guarantee.
      value: Math.max(1, Math.min(100, Math.round(contact.strength))),
      createdWeek: prevWeek,
      expiresWeek: prevWeek + NETWORK_FAVOR_EXPIRY_WEEKS,
      note: `${contact.name} owes you ${favorPhrase(kind)}`,
    };
    return {
      // `favorId` is the id as of `state`. When `state` is the caller's snapshot
      // and a tick lands before the commit, the STORED id encodes the committed
      // week instead - that encoding is half the double-tap guard and must come
      // from `prev`. No caller reads `favorId` (ContactsApp uses success/message),
      // and reporting a snapshot-derived id is honest about what is knowable
      // synchronously; the capture that used to promise the committed one was
      // unreadable half the time anyway.
      result: { success: true, message: `${contact.name} owes you ${favorPhrase(kind)}.`, favorId: id },
      next: { ...state, favorLedger: addFavorPure(prevLedger, favor) } as GameState,
    };
  }
}

/**
 * What a non-money favor's payoff did.
 *
 * THREE outcomes, not two. `applyNonMoneyFavor` originally answered with
 * `GameState | null`, and `null` had to mean both "the effect was a genuine
 * no-op" (reputation already at the cap, no heat to clear, an intro already
 * made) and "the payout was REFUSED". Those want opposite handling: a no-op
 * still closes the favor, because the contact has done the thing and leaving it
 * open would let the player farm the same IOU until the state moved - but a
 * refusal must leave it open, or the player loses the favor and gets nothing.
 *
 * Only the `discount` branch can refuse, and only via `applyMoneyDelta`. That
 * path is not reachable today: `favorPayout` returns a finite non-negative
 * number, and `applyMoneyDelta` refuses only a non-finite amount or an
 * overdrafting debit - at `MONEY_CEILING` it CLAMPS and succeeds. So this is a
 * latent conflation rather than a live bug. It is separated anyway, because
 * "safe only because a helper three calls away happens to never produce NaN" is
 * exactly the kind of coupling that stops being true without anyone noticing.
 */
export type FavorEffect =
  | { outcome: 'applied'; state: GameState }
  | { outcome: 'noop' }
  | { outcome: 'rejected' };

/**
 * The payoff for a non-money favor.
 *
 * Pure and exported so the redeem path and any preview read ONE definition -
 * the thing that keeps a button's promise and its result from drifting (the
 * lesson from the acquisition modal).
 *
 *   influence → reputation. A political ask cashed in as standing.
 *   safety    → dark-web heat relief. Protection, which is what `safety` means.
 *   discount  → the markdown, paid as cash. The vendor owed you a better price;
 *               you are collecting it after the fact.
 *   intro     → a new friend. An introduction that produces a person is the
 *               only honest reading, and relationship creation already exists
 *               (X-3's `promoteMatchToFriend` built the same shape).
 */
export function resolveNonMoneyFavor(prev: GameState, favor: Favor): FavorEffect {
  switch (favor.kind) {
    case 'influence': {
      const current = prev.stats?.reputation ?? 0;
      const next = clampStatByKey('reputation', current + INFLUENCE_FAVOR_REPUTATION);
      if (next === current) return { outcome: 'noop' };
      return { outcome: 'applied', state: { ...prev, stats: { ...prev.stats, reputation: next } } };
    }
    case 'safety': {
      const dw = prev.darkWeb;
      if (!dw) return { outcome: 'noop' };
      const heat = typeof dw.heat === 'number' && isFinite(dw.heat) ? dw.heat : 0;
      const next = Math.max(0, heat - SAFETY_FAVOR_HEAT_RELIEF);
      if (next === heat) return { outcome: 'noop' };
      return { outcome: 'applied', state: { ...prev, darkWeb: { ...dw, heat: next } } };
    }
    case 'discount': {
      // Routed through applyMoneyDelta so it respects MONEY_CEILING and lands
      // in dailySummary like every other credit.
      const payout = favorPayout(favor);
      // A malformed stored value prices at 0 - nothing is owed, so the favor is
      // spent rather than refused. Refusing would leave an unredeemable entry
      // open on the board forever.
      if (payout <= 0) return { outcome: 'noop' };
      const credit = applyMoneyDelta(prev, payout, `Vendor discount from ${favor.contactId}`);
      // Refused, NOT a no-op: the player is owed this money, so the favor stays
      // open for another attempt.
      if (!credit) return { outcome: 'rejected' };
      return { outcome: 'applied', state: { ...prev, ...credit } };
    }
    case 'intro': {
      const id = `intro-${favor.contactId}-${favor.createdWeek}`;
      if ((prev.relationships ?? []).some((r) => r.id === id)) return { outcome: 'noop' };
      /**
       * A COMPLETE record. The first cut supplied four fields and reached for
       * `as Relationship` to silence the rest - but `personality`, `gender` and
       * `age` are required, and this object is persisted into `relationships`
       * where the weekly health pass, the Contacts app and the family tree all
       * read it. A cast that makes a partial record compile does not make the
       * consumers safe; it just moves the failure to whoever reads it first.
       *
       * The traits are derived from the favour rather than rolled, so the same
       * introduction is the same person on every load - `Math.random()` here
       * would re-roll them on a reload.
       */
      const seed = hashString(`${favor.contactId}:${favor.createdWeek}`);
      const introduced: Relationship = {
        id,
        name: introNameFor(favor),
        type: 'friend',
        // Same starting score as a Spark-promoted friend: known, not close, and
        // comfortably clear of the neglect threshold.
        relationshipScore: 45,
        personality: INTRO_PERSONALITIES[seed % INTRO_PERSONALITIES.length],
        gender: seed % 2 === 0 ? 'male' : 'female',
        // A professional introduction is a working adult, not a classmate.
        age: 28 + (seed % 22),
      };
      return {
        outcome: 'applied',
        state: {
          ...prev,
          relationships: [...(prev.relationships ?? []), introduced],
          ...recordMetRelationship(prev, id),
        },
      };
    }
    default:
      return { outcome: 'noop' };
  }
}

/**
 * The state delta alone, or `null` for anything that did not apply.
 *
 * Fine for a PREVIEW, which only needs to know whether a payoff would land. The
 * redeem path calls `resolveNonMoneyFavor` directly, because it is the one
 * caller that has to tell a refusal from a no-op.
 */
export function applyNonMoneyFavor(prev: GameState, favor: Favor): GameState | null {
  const effect = resolveNonMoneyFavor(prev, favor);
  return effect.outcome === 'applied' ? effect.state : null;
}

/** Personalities an introduced contact can have. Indexed deterministically. */
const INTRO_PERSONALITIES = ['ambitious', 'friendly', 'analytical', 'charming', 'reserved'] as const;

/** Stable non-cryptographic hash, so an introduction is the same person on every load. */
function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Cash a `discount` favor is worth - its value, validated. */
function favorPayout(favor: Favor): number {
  const v = Number(favor.value);
  if (!isFinite(v) || v <= 0) return 0;
  // The stored value is standing (1..100); a discount is worth real money, so
  // scale it into a sum that reads as a markdown rather than pocket change.
  return Math.round(Math.min(100, v) * 250);
}

/** A name for someone introduced through the network. */
function introNameFor(favor: Favor): string {
  const from = favor.note?.replace(/ owes you a .*$/, '') ?? 'A contact';
  return `${from}'s associate`;
}

// ---------------------------------------------------------------------------
// X-3 — remove a contact · invest in a bond
// ---------------------------------------------------------------------------

/**
 * PLAYER REPORT (BBQ, 2026-08-21): "there needs to be a way to remove or make
 * inactive [contacts]" / "would like options in this area of contacts to raise
 * the relationship or remove them."
 *
 * Two personal-contact actions, same module conventions as `recordInteraction`
 * above: pre-checks for immediate feedback, authoritative re-check + effect +
 * cost inside ONE updater against `prev`, so a same-batch double-tap pays and
 * applies once.
 */

/** Relationship types that are FAMILY — they outlive the player's patience. */
const FAMILY_RELATIONSHIP_TYPES = new Set(['parent', 'child', 'spouse', 'sibling', 'grandparent', 'grandchild']);

export function isFamilyRelationship(rel: Pick<Relationship, 'type'> | null | undefined): boolean {
  return !!rel && typeof rel.type === 'string' && FAMILY_RELATIONSHIP_TYPES.has(rel.type);
}

/**
 * Remove a personal contact from `relationships`.
 *
 * Family (parents, children, spouse, siblings, grandparents/grandchildren) is
 * refused — the family tree owns them, and another system is responsible for
 * what crosses a life boundary. Friends/acquaintances/rivals can be cut loose.
 */
export function removeContact(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string
): { success: boolean; message: string } {
  const rel = gameState.relationships?.find((r) => r.id === contactId);
  if (!rel) return { success: false, message: 'Contact not found.' };
  if (isFamilyRelationship(rel)) {
    return { success: false, message: `${rel.name} is family - they stay in your life.` };
  }
  // SOC-7: removing a partner was a free break up - no -20 happiness, no Spark
  // un-promote, and it silently deleted an engagement (with its paid wedding
  // deposit) or a pregnancy. A partner leaves through Break up.
  if (rel.type === 'partner') {
    return { success: false, message: `${rel.name} is your partner - break up with them instead.` };
  }
  // The filter re-applies both guards against `prev`, so a same-batch promotion
  // to partner is never removed - without a reject path the outcome cannot hide.
  setGameState((prev) => ({
    ...prev,
    relationships: (prev.relationships ?? []).filter(
      (r) => r?.id !== contactId || isFamilyRelationship(r) || r.type === 'partner'
    ),
  }));
  log.info('Contact removed', { contactId });
  return { success: true, message: `${rel.name} is no longer part of your life.` };
}

/** Cash for one Bond attempt - grows with the current score, so late points cost real money. */
export const RELATIONSHIP_BOND_BASE_COST = 400;
export const RELATIONSHIP_BOND_SCORE_MULTIPLIER = 60;

export function relationshipBondCost(currentScore: number): number {
  const score =
    typeof currentScore === 'number' && isFinite(currentScore) && currentScore > 0
      ? Math.min(100, Math.floor(currentScore))
      : 0;
  return RELATIONSHIP_BOND_BASE_COST + score * RELATIONSHIP_BOND_SCORE_MULTIPLIER;
}

/**
 * Raise a relationship by investing time AND money (a proper gesture, not a tap).
 * Gains diminish toward 100: roughly +8 when cold, +2 near max. The cost is
 * re-derived from `prev` inside the updater so a stale snapshot cannot buy a
 * cheaper bond, and the once-per-week gate rides the existing per-action map.
 */
export function raiseRelationship(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string
): { success: boolean; message: string } {
  return afterSquaringUp(gameState, setGameState, (settled) => raiseRelationshipNow(settled, setGameState, contactId));
}

function raiseRelationshipNow(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>,
  contactId: string
): { success: boolean; message: string } {
  const rel = gameState.relationships?.find((r) => r.id === contactId);
  if (!rel) return { success: false, message: 'Contact not found.' };
  const ws = gameState.weeksLived ?? 0;
  const actionKey = 'bond';
  // Snapshot pre-checks, for instant UI feedback only.
  if (rel.actions?.[actionKey] === ws) {
    return { success: false, message: `Already made a gesture toward ${rel.name} this week.` };
  }
  if ((rel.relationshipScore ?? 0) >= 100) {
    return { success: true, message: `${rel.name} couldn't think higher of you already.` };
  }
  const previewCost = relationshipBondCost(rel.relationshipScore ?? 0);
  if ((gameState.stats?.money ?? 0) < previewCost) {
    return { success: false, message: `A meaningful gesture costs $${previewCost.toLocaleString('en-US')} - you have $${Math.floor(gameState.stats?.money ?? 0).toLocaleString('en-US')}.` };
  }

  setGameState((prev) => {
    const rels = prev.relationships ?? [];
    const idx = rels.findIndex((r) => r?.id === contactId);
    if (idx === -1) return prev;
    const target = rels[idx];
    const prevWs = prev.weeksLived ?? 0;
    // Authoritative gates against `prev` - a second tap in the same React
    // batch lands here with the week marker already stamped and no-ops.
    if (target.actions?.[actionKey] === prevWs) return prev;
    const score = target.relationshipScore ?? 0;
    if (score >= 100) return prev;
    const freshCost = relationshipBondCost(score);
    // applyMoneyDelta is the PURE charge (§4.4): it debits inside THIS updater
    // and returns null when prev can't afford it - the atomic reject.
    const charge = applyMoneyDelta(prev, -freshCost, `Quality time with ${target.name}`);
    if (!charge) return prev; // could not afford - reject atomically
    // Diminishing returns: gain shrinks as the bond strengthens (8 → 2).
    const gain = Math.max(2, Math.round((100 - score) / 12));
    const weeklyInteractions =
      target.lastInteractionWeek === prevWs ? (target.weeklyInteractions ?? 0) + 1 : 1;
    const nextRels = [...rels];
    nextRels[idx] = {
      ...target,
      relationshipScore: Math.max(0, Math.min(100, score + gain)),
      lastInteractionWeek: prevWs,
      weeklyInteractions,
      actions: { ...(target.actions ?? {}), [actionKey]: prevWs },
    };
    return withChildBondMirrored({ ...prev, ...charge, relationships: nextRels }, contactId);
  });

  log.info('Relationship bond raised', { contactId });
  const afterScore = Math.min(100, (rel.relationshipScore ?? 0) + Math.max(2, Math.round((100 - (rel.relationshipScore ?? 0)) / 12)));
  return { success: true, message: `You spent real time with ${rel.name} · Bond ${afterScore}/100.` };
}

// ---------------------------------------------------------------------------
// Program 11 — meeting somebody new
// ---------------------------------------------------------------------------

/**
 * The whole outcome of saying hello, as a PURE function of a state.
 *
 * The `resolveMatchPromotion` shape (`SparkActions`), which is the sound fix
 * CLAUDE.md §4.1 and `updaterResultRatchet.test.ts` both prescribe: every
 * rejection path is reachable from OUTSIDE the updater, so the reported outcome
 * never depends on React's batching order, and the updater simply re-runs the
 * same function against `prev`. No cross-updater variable exists to go stale.
 */
export function resolveMeeting(
  prev: GameState,
): { ok: true; next: GameState; name: string; relationshipId: string; where: string } | { ok: false; message: string } {
  const intro = currentIntroduction(prev);
  if (!intro) {
    return { ok: false, message: meetBlockedReason(prev) ?? 'Nobody new right now.' };
  }
  const blocked = meetBlockedReason(prev);
  if (blocked) return { ok: false, message: blocked };
  if ((prev.relationships ?? []).some((r) => r?.id === intro.id)) {
    return { ok: false, message: `You already know ${intro.name}.` };
  }

  let next: GameState = prev;
  if (intro.venue.cost > 0) {
    const paid = applyMoneyDelta(prev, -intro.venue.cost, `Coffee with ${intro.name}`);
    // Unreachable in practice - `meetBlockedReason` already refused an
    // unaffordable venue - but it is the atomic charge, so it decides.
    if (!paid) return { ok: false, message: `You would need $${intro.venue.cost} to get the coffees in.` };
    next = { ...next, ...paid };
  }

  return {
    ok: true,
    name: intro.name,
    where: intro.venue.label,
    relationshipId: intro.id,
    next: {
      ...next,
      stats: {
        ...next.stats,
        energy: clampStatByKey('energy', (next.stats?.energy ?? 0) - MEET_ENERGY_COST),
      },
      relationships: [
        ...(next.relationships ?? []),
        introductionToRelationship(intro, weeksInThisLife(next)),
      ],
      // Counted once per PERSON: `met-w<window>` is offered again after a
      // removal, and used to count again (S1).
      ...recordMetRelationship(next, intro.id),
    },
  };
}

/**
 * Take the introduction the current week is offering.
 *
 * The gap this closes, in one line: before this, the ONLY producers of a
 * `Relationship` were Spark (tier 2) and the `intro` favour on a travel
 * business contact (tier 3), so a player below tier 2 could not meet anybody.
 * `lib/social/meetPeople.ts` carries the full reasoning and the derivation.
 *
 * Everything happens in ONE updater re-resolved against `prev` (§4.4): the
 * energy, the venue's cost and the appended relationship. The idempotence key
 * is the relationship's own id, which encodes the meeting window - so a
 * same-batch double tap re-resolves, finds the person already there, and
 * returns `prev`; no "already met" flag has to be stored anywhere.
 */
export function meetSomeone(
  gameState: GameState,
  setGameState: Dispatch<SetStateAction<GameState>>
): { success: boolean; message: string; relationshipId?: string } {
  const preview = resolveMeeting(gameState);

  if (preview.ok) {
    setGameState((prev) => {
      // Re-resolved against `prev`, not the snapshot above: a week may have
      // ticked between the tap and the commit, which would make this a
      // different person, and a same-batch double tap lands here with the
      // person already added.
      const committed = resolveMeeting(prev);
      if (!committed.ok || committed.relationshipId !== preview.relationshipId) return prev;
      return committed.next;
    });
    log.info('Met someone new', { id: preview.relationshipId, week: weeksInThisLife(gameState) });
  }

  // ONE return, both branches, read off the pure resolver rather than assumed
  // from the fact that a dispatch happened. `updaterResultRatchet.test.ts`
  // counts the opposite shape - an unconditional `return { success: true }`
  // after an updater that can reject - and it counts it because that shape has
  // shipped "you bought it" for a purchase that never happened.
  return preview.ok
    ? {
        success: true,
        message: `You got talking to ${preview.name} ${preview.where}.`,
        relationshipId: preview.relationshipId,
      }
    : { success: false, message: preview.message };
}
