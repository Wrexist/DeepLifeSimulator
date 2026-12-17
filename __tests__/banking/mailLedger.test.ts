/**
 * IM4-07: the bank's transaction list is read from the documents mail already
 * writes. Signed, grouped by week, newest first, verified senders only.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { generateWeeklyMail } from '@/lib/mail/generate';
import { docMoney, docWhole } from '@/lib/mail/format';
import { formatLedgerAmount, mailLedger, parseDocMoney } from '@/lib/banking/mailLedger';
import type { GameState, MailMessage } from '@/contexts/game/types';

const doc = (id: string, atWeek: number, kind: NonNullable<MailMessage['attachment']>['kind'], total: string, extra: Partial<MailMessage> = {}): MailMessage => ({
  id,
  senderName: 'Sender',
  senderEmail: 's@bank.example',
  subject: id,
  preview: '',
  body: '',
  atWeek,
  read: true,
  starred: false,
  folder: 'inbox',
  category: 'finance',
  verified: true,
  attachment: { kind, title: `${kind} title`, issuer: `${kind} issuer`, reference: 'R-1', rows: [], total: { label: `${kind} total`, value: total } },
  ...extra,
});
const withMail = (messages: MailMessage[]): GameState => createTestGameState({ mail: { messages } });

describe('parseDocMoney', () => {
  it('inverts docMoney and docWhole exactly', () => {
    for (const n of [0, 0.5, 12.34, 950, 3750, 1_234_567.89, -42.1, -9_282_387_123.28]) {
      expect(parseDocMoney(docMoney(n))).toBeCloseTo(n, 2);
    }
    expect(parseDocMoney(docWhole(3750))).toBe(3750);
  });

  it('refuses anything that is not a money figure', () => {
    for (const v of ['Senior Analyst', '12.5%', '$12,34', '', undefined, 3750, '3750']) {
      expect(parseDocMoney(v)).toBeNull();
    }
  });
});

describe('mailLedger', () => {
  it('signs payslips in and receipts out, keeps the cash statement as a balance', () => {
    const weeks = mailLedger(withMail([
      doc('mail-payslip-10', 10, 'payslip', '$3,750.00'),
      doc('mail-charges-12', 12, 'receipt', '$40.00'),
      doc('mail-statement-12', 12, 'statement', '$9,282,387,123.28'),
    ]));
    expect(weeks.map((w) => w.week)).toEqual([12, 10]);
    const all = weeks.flatMap((w) => w.entries);
    const by = (id: string) => all.find((e) => e.id === id)!;
    expect(by('mail-payslip-10')).toMatchObject({ kind: 'income', amount: 3750 });
    expect(by('mail-charges-12')).toMatchObject({ kind: 'charge', amount: -40 });
    expect(by('mail-statement-12')).toMatchObject({ kind: 'balance', amount: 9_282_387_123.28 });
    expect(formatLedgerAmount(by('mail-payslip-10'))).toBe('+$3,750.00');
    expect(formatLedgerAmount(by('mail-charges-12'))).toBe('-$40.00');
    // A balance is the full figure with no sign and nothing shortened.
    expect(formatLedgerAmount(by('mail-statement-12'))).toBe('$9,282,387,123.28');
  });

  it('lists only documents that moved money: an estimate, rent, loan and portfolio statements are not rows', () => {
    const weeks = mailLedger(withMail([
      doc('mail-service-9', 9, 'invoice', '$612.00'),
      doc('mail-rent-14', 14, 'invoice', '$2,400.00'),
      doc('mail-loans-13', 13, 'statement', '$18,000.00'),
      doc('mail-brokerage-4', 4, 'statement', '$5,000.00'),
      // An id no template minted says nothing about money.
      doc('rent', 10, 'invoice', '$950.00'),
    ]));
    expect(weeks).toEqual([]);
  });

  it('a bill collected weekly is Billed, unsigned, never a charge', () => {
    const entries = mailLedger(withMail([
      doc('mail-tuition-18', 18, 'invoice', '$3,000.00'),
      doc('mail-insurance-15', 15, 'invoice', '$720.00'),
    ])).flatMap((w) => w.entries);
    expect(entries.map((e) => e.kind)).toEqual(['billed', 'billed']);
    expect(entries.map(formatLedgerAmount)).toEqual(['$3,000.00', '$720.00']);
  });

  it('never lists a scam, an unverified sender, a notice or a contract', () => {
    const weeks = mailLedger(withMail([
      doc('mail-charges-5', 5, 'receipt', '$500.00', { verified: false, scam: { lossFraction: 0.1, tells: ['No verified badge.'] } }),
      doc('mail-payslip-5', 5, 'payslip', '$500.00', { verified: false }),
      doc('mail-overdue-5', 5, 'notice', '$100.00'),
      doc('mail-offer-tech-1', 5, 'contract', '$1,000.00'),
    ]));
    expect(weeks).toEqual([]);
  });

  it('is empty and does not throw on a save with no mail or a malformed one', () => {
    expect(mailLedger(createTestGameState())).toEqual([]);
    expect(mailLedger(null)).toEqual([]);
    const broken = withMail([doc('mail-payslip-3', 3, 'payslip', '$10.00'), { ...doc('mail-payslip-4', 3, 'payslip', 'n/a') }]);
    expect(mailLedger(broken).flatMap((w) => w.entries).map((e) => e.id)).toEqual(['mail-payslip-3']);
  });

  it('reads the real generator: every payslip in the ledger equals its net pay', () => {
    const state = createTestGameState({
      weeksLived: 100,
      currentJob: 'tech',
      careers: [
        { id: 'tech', levels: [{ name: 'Engineer', salary: 1200 }], level: 0, description: '', requirements: {}, progress: 0, applied: true, accepted: true },
      ],
    });
    const messages: MailMessage[] = [];
    for (let week = 100; week < 117; week++) {
      messages.push(...generateWeeklyMail({ state: { ...state, weeksLived: week }, week, facts: { careerSalary: 1200, incomeTax: 180, weeklyRent: 300 } }));
    }
    const entries = mailLedger(withMail(messages)).flatMap((w) => w.entries);
    const payslips = messages.filter((m) => m.attachment?.kind === 'payslip');
    expect(payslips.length).toBeGreaterThan(0);
    for (const p of payslips) {
      const e = entries.find((x) => x.id === p.id)!;
      expect(e.kind).toBe('income');
      expect(e.amount).toBe(parseDocMoney(p.attachment!.total!.value));
      expect(e.amount).toBeGreaterThan(0);
    }
    // Rent is billed for eight weeks plus arrears and collected weekly: no row.
    const rent = messages.filter((m) => m.id.startsWith('mail-rent-'));
    expect(rent.length).toBeGreaterThan(0);
    for (const r of rent) expect(entries.find((x) => x.id === r.id)).toBeUndefined();
  });
});
