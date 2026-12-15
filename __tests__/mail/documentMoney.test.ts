/**
 * Immersive 2 Stage E fix (juror P1, P2-2): whether a mail document records
 * money that moved is said explicitly per template, read at display time from
 * the message id, and never stored.
 */
import * as fs from 'fs';
import * as path from 'path';
import { DOCUMENT_MONEY, documentMoneyOf, mailTemplateSuffix } from '@/lib/mail/documentMoney';
import { generateWeeklyMail } from '@/lib/mail/generate';
import { createTestGameState } from '../helpers/createTestGameState';

describe('documentMoney', () => {
  it('reads the template from a generated id', () => {
    expect(mailTemplateSuffix('mail-payslip-104')).toBe('payslip');
    expect(mailTemplateSuffix('mail-tax-year-520')).toBe('tax-year');
    expect(mailTemplateSuffix('payslip')).toBeNull();
    expect(mailTemplateSuffix(undefined)).toBeNull();
  });

  it('an estimate, rent, loan and portfolio statements move nothing on the cash account', () => {
    expect(documentMoneyOf({ id: 'mail-service-9' })).toBe('none');
    expect(documentMoneyOf({ id: 'mail-rent-14' })).toBe('none');
    expect(documentMoneyOf({ id: 'mail-loans-13' })).toBe('none');
    expect(documentMoneyOf({ id: 'mail-brokerage-4' })).toBe('none');
    expect(documentMoneyOf({ id: 'mail-payslip-8' })).toBe('moved');
    expect(documentMoneyOf({ id: 'mail-charges-7' })).toBe('moved');
    expect(documentMoneyOf({ id: 'mail-tuition-6' })).toBe('billed');
    expect(documentMoneyOf({ id: 'mail-insurance-15' })).toBe('billed');
    expect(documentMoneyOf({ id: 'mail-statement-3' })).toBe('balance');
    // Unknown is "says nothing about money", never a guess.
    expect(documentMoneyOf({ id: 'mail-something-new-3' })).toBe('none');
    expect(documentMoneyOf({ id: 'mail-constructor-3' })).toBe('none');
  });

  it('every template that attaches a document has said what its total means', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../lib/mail/templates.ts'), 'utf8');
    const chunks = src.split(/\nconst [A-Za-z]+: MailTemplate = /).slice(1);
    const withDoc = chunks
      .filter((c) => c.includes('attachment:'))
      .map((c) => /idSuffix: '([^']+)'/.exec(c)?.[1])
      .filter((x): x is string => !!x);
    expect(withDoc.length).toBeGreaterThanOrEqual(10);
    for (const suffix of withDoc) expect(Object.keys(DOCUMENT_MONEY)).toContain(suffix);
  });

  it('the generator still mints ids the table can read', () => {
    const state = createTestGameState({ weeksLived: 104 });
    const mail = generateWeeklyMail({ state, week: 104, facts: { careerSalary: 900, incomeTax: 100 } });
    for (const m of mail.filter((x) => x.attachment)) expect(mailTemplateSuffix(m.id)).not.toBeNull();
  });
});
