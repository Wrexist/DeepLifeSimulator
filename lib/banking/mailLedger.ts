/**
 * The bank account's transaction list, read from the paper trail (IM4-07).
 *
 * The mail generator (`lib/mail/templates.ts`) already writes the documents a
 * real account produces: a payslip every 4 weeks, a recurring-charges receipt
 * and a bank statement every 8, a tuition bill each term. Only documents whose
 * total is money that actually moved on the cash account become signed rows;
 * which ones those are is `lib/mail/documentMoney.ts`. Each carries its
 * figures as formatted `docMoney` strings, computed by the tick from what it
 * really moved. This module turns those documents into rows, newest first and
 * grouped by the week they arrived. Read-only: it writes nothing and grants
 * nothing.
 *
 * It is NOT a full ledger. Weekly costs between documents (food, bills that
 * mail does not itemise, purchases) have no document, so the screen says the
 * list comes from the account's mail rather than calling it complete.
 *
 * Only verified senders count. A scam is never `verified` (lib/mail/scam.ts),
 * so a phishing "invoice" can never appear as a charge.
 */
import type { GameState, MailMessage } from '@/contexts/game/types';
import { allMessages } from '@/lib/mail/state';
import { documentMoneyOf } from '@/lib/mail/documentMoney';

/**
 * `billed` is a bill whose total is a billing summary collected weekly by the
 * tick (tuition for a term, a six-month premium): shown unsigned and muted as
 * "Billed", never as money that left in that week.
 */
export type LedgerKind = 'income' | 'charge' | 'balance' | 'billed';

export interface LedgerEntry {
  id: string;
  /** Absolute `weeksLived` the document arrived. */
  week: number;
  /** Who issued it ("Payroll Services", "Meridian Property Management"). */
  issuer: string;
  /** What it is ("Net pay", "Rent invoice - Mar 4, 2026"). */
  memo: string;
  kind: LedgerKind;
  /**
   * Signed for `income` (+) and `charge` (-). For `balance` (a statement's
   * closing figure) it is the balance itself, and for `billed` the amount on
   * the bill; neither is a movement.
   */
  amount: number;
}

export interface LedgerWeek {
  week: number;
  entries: LedgerEntry[];
}

/**
 * Inverse of `docMoney` / `docWhole`: "$1,234.56" or "-$1,234.56" to a
 * number, null for anything else. Kept strict, so a label that happens to be
 * text ("Senior Analyst") is never read as money.
 */
export function parseDocMoney(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const m = /^(-)?\$(\d{1,3}(?:,\d{3})*)(?:\.(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, '')) + (m[3] ? Number(m[3]) / 100 : 0);
  return m[1] ? -n : n;
}

function entryFor(msg: MailMessage): LedgerEntry | null {
  const doc = msg.attachment;
  if (!doc || !doc.total || !msg.verified || msg.scam) return null;
  if (typeof msg.atWeek !== 'number' || !Number.isFinite(msg.atWeek)) return null;
  // What the total MEANS comes from the template that wrote it, not from the
  // document's kind: an estimate is an invoice that charged nothing, and a
  // loan statement is a balance on another account (lib/mail/documentMoney.ts).
  const money = documentMoneyOf(msg);
  if (money === 'none') return null;
  const total = parseDocMoney(doc.total.value);
  if (total === null) return null;
  const base = { id: msg.id, week: msg.atWeek, issuer: doc.issuer || msg.senderName };
  if (money === 'balance') {
    if (doc.kind !== 'statement') return null;
    return { ...base, memo: doc.total.label, kind: 'balance', amount: total };
  }
  if (total === 0) return null;
  if (money === 'billed') {
    return { ...base, memo: doc.title, kind: 'billed', amount: Math.abs(total) };
  }
  // money === 'moved'
  switch (doc.kind) {
    case 'payslip':
      return { ...base, memo: doc.total.label, kind: 'income', amount: Math.abs(total) };
    case 'invoice':
    case 'receipt':
      return { ...base, memo: doc.title, kind: 'charge', amount: -Math.abs(total) };
    default:
      return null;
  }
}

/** The ledger, newest week first; within a week, the mail's own order. */
export function mailLedger(state: GameState | null | undefined): LedgerWeek[] {
  const weeks: LedgerWeek[] = [];
  for (const msg of allMessages(state)) {
    let entry: LedgerEntry | null = null;
    try {
      entry = entryFor(msg);
    } catch {
      entry = null; // one malformed document loses its row, never the list
    }
    if (!entry) continue;
    const last = weeks[weeks.length - 1];
    if (last && last.week === entry.week) last.entries.push(entry);
    else weeks.push({ week: entry.week, entries: [entry] });
  }
  return weeks;
}

/** "+$3,750.00" / "-$950.00": the full figure with its sign, never shortened. */
export function formatLedgerAmount(entry: LedgerEntry): string {
  const abs = Math.abs(entry.amount);
  const whole = Math.floor(abs);
  const cents = Math.round((abs - whole) * 100);
  const carried = cents === 100 ? whole + 1 : whole;
  const body = `$${carried.toLocaleString('en-US')}.${String(cents === 100 ? 0 : cents).padStart(2, '0')}`;
  if (entry.kind === 'balance' || entry.kind === 'billed') return entry.amount < 0 ? `-${body}` : body;
  return `${entry.amount < 0 ? '-' : '+'}${body}`;
}
