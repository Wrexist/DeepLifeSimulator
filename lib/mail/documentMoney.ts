/**
 * Whether a mail document records money that actually moved (Immersive 2
 * Stage E fix, juror P1 / P2-2).
 *
 * A document's `kind` says what it looks like (an invoice, a statement), not
 * whether the account changed. A vehicle service ESTIMATE is an invoice that
 * charges nothing; a rent invoice bills eight weeks that are then collected one
 * week at a time; a loan statement is a balance on a different account. So the
 * bank's transaction list (`lib/banking/mailLedger.ts`) cannot read `kind`
 * alone.
 *
 * Messages are stored in the save, so this is NOT a stored field. It is read
 * at display time from the template that wrote the document: every generated
 * id is `mail-<idSuffix>-<week>` (`compose` in `lib/mail/templates.ts`), and
 * the suffix names the template. Presentation metadata only; nothing here is
 * written to a save.
 *
 * - `moved`: the total is money that left or reached the cash account in the
 *   period the document covers (a payslip's net pay, the recurring-charges
 *   receipt).
 * - `billed`: a bill whose total is a billing summary, collected weekly by the
 *   tick rather than in one lump (tuition for the term, a six-month insurance
 *   premium). Shown unsigned and muted as "Billed", never as a charge.
 * - `balance`: the cash account's own statement; its total is a balance, not a
 *   movement.
 * - `none`: no movement on the cash account. The service estimate (no charge
 *   until work is authorised), the rent invoice (eight weeks plus any unpaid
 *   arrears, collected weekly; the amount actually paid in a given week is not
 *   on the document, so it is left out rather than guessed), loan and
 *   portfolio statements (balances on other accounts), notices and contracts.
 *
 * An id this table does not know (a new template, an offer, a notice built
 * outside `compose`) reads as `none`: a document only reaches the ledger once
 * somebody has said what its total means.
 */
import type { MailMessage } from '@/contexts/game/types';

export type DocumentMoney = 'moved' | 'billed' | 'balance' | 'none';

/** By template id suffix (`compose`'s `idSuffix`). */
export const DOCUMENT_MONEY: Readonly<Record<string, DocumentMoney>> = {
  payslip: 'moved',
  charges: 'moved',
  statement: 'balance',
  tuition: 'billed',
  insurance: 'billed',
  rent: 'none',
  service: 'none',
  loans: 'none',
  brokerage: 'none',
  'tax-year': 'none',
  overdue: 'none',
};

/** The template suffix of a generated id, or null for an id `compose` did not mint. */
export function mailTemplateSuffix(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const m = /^mail-(.+)-\d+$/.exec(id);
  return m ? m[1] : null;
}

/** What a message's document total means for the cash account. */
export function documentMoneyOf(msg: Pick<MailMessage, 'id'> | null | undefined): DocumentMoney {
  const suffix = mailTemplateSuffix(msg?.id);
  if (!suffix) return 'none';
  return Object.prototype.hasOwnProperty.call(DOCUMENT_MONEY, suffix) ? DOCUMENT_MONEY[suffix] : 'none';
}
