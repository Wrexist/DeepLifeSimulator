/**
 * IM4-07: both bank apps' primary account page lists transactions read from
 * mail, grouped by week, newest first, with signed amounts in full. Bank Pro
 * no longer repeats the balance in a third-width tile.
 */
import React, { useEffect } from 'react';
import { Text } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import BankApp from '@/components/mobile/BankApp';
import AdvancedBankApp from '@/components/computer/AdvancedBankApp';
import MailLedgerList from '@/components/banking/MailLedgerList';
import StatStrip from '@/components/ui/StatStrip';
import { accent } from '@/lib/config/theme';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, MailMessage } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}

const doc = (id: string, atWeek: number, kind: 'payslip' | 'invoice' | 'receipt' | 'statement', total: string, title: string): MailMessage => ({
  id, senderName: 'DeepLife Bank', senderEmail: 'bank@deeplife.example', subject: title, preview: '', body: '',
  atWeek, read: true, starred: false, folder: 'inbox', category: 'finance', verified: true,
  attachment: { kind, title, issuer: `${title} issuer`, reference: 'R-1', rows: [], total: { label: kind === 'payslip' ? 'Net pay' : 'Total', value: total } },
});

const MAIL: MailMessage[] = [
  doc('mail-payslip-200', 200, 'payslip', '$3,750.00', 'Payslip'),
  doc('mail-charges-200', 200, 'receipt', '$950.00', 'Recurring charges'),
  // A term's tuition, collected weekly: billed, not a charge this week.
  doc('mail-tuition-200', 200, 'invoice', '$3,000.00', 'Tuition'),
  // An estimate moved no money and is not on the list at all.
  doc('mail-service-200', 200, 'invoice', '$612.00', 'Service estimate'),
  doc('mail-statement-204', 204, 'statement', '$9,282,387,123.28', 'Account statement'),
];
const mutate = (s: GameState): GameState => ({ ...s, weeksLived: 210, lifeStartWeek: 100, mail: { messages: MAIL } });

const byId = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const textOf = (n: ReactTestInstance): string => [n.props.children].flat().join('');
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

/** Open the primary (cash) account's page from the deck. */
function openPrimary(root: ReactTestInstance, deck = 'wallet-deck') {
  for (let i = 0; i < 3; i++) {
    if (root.findAll((n) => n.type === MailLedgerList).length > 0) return;
    const card = root.findAll((n) => n.props.testID === `${deck}-card-account:checking-default` && n.props.accessibilityRole === 'button')[0];
    act(() => card.props.onPress());
  }
}

function expectLedger(root: ReactTestInstance) {
  const weeks = root.findAll((n) => typeof n.type === 'string' && /^bank-mail-ledger-week-\d+$/.test(String(n.props.testID)));
  // Newest week first; "Week 105" is absolute 204 on a life that began at 100.
  expect(weeks.map((w) => w.props.testID)).toEqual(['bank-mail-ledger-week-204', 'bank-mail-ledger-week-200']);
  expect(weeks[0].findAllByType(Text).map(textOf)).toContain('Week 105');
  const pay = byId(root, 'bank-mail-ledger-amount-mail-payslip-200')[0];
  const rent = byId(root, 'bank-mail-ledger-amount-mail-charges-200')[0];
  const tuition = byId(root, 'bank-mail-ledger-amount-mail-tuition-200')[0];
  expect(textOf(tuition)).toBe('$3,000.00');
  expect(byId(root, 'bank-mail-ledger-billed-mail-tuition-200')).toHaveLength(1);
  expect(byId(root, 'bank-mail-ledger-row-mail-service-200')).toHaveLength(0);
  const stm = byId(root, 'bank-mail-ledger-amount-mail-statement-204')[0];
  expect(textOf(pay)).toBe('+$3,750.00');
  expect(textOf(rent)).toBe('-$950.00');
  expect(textOf(stm)).toBe('$9,282,387,123.28');
  // The sign is the only colour.
  expect(flatten(pay.props.style).color).toBe(accent.success);
  expect(flatten(rent.props.style).color).toBe(accent.dangerText);
  // Numbers never truncate: no line clamp and no shrinking.
  for (const n of [pay, rent, stm]) {
    expect(n.props.numberOfLines).toBeUndefined();
    expect(n.props.adjustsFontSizeToFit).toBeUndefined();
  }
}

describe('IM4-07: transactions from mail', () => {
  it('the phone Bank lists them on the primary account', () => {
    const view = renderWithProviders(<Seed mutate={mutate}><BankApp onBack={() => {}} /></Seed>);
    openPrimary(view.renderer.root);
    expectLedger(view.renderer.root);
    view.unmount();
  });

  it('Bank Pro lists the same rows, and no longer repeats the balance in a tile', () => {
    const view = renderWithProviders(<Seed mutate={mutate}><AdvancedBankApp onBack={() => {}} /></Seed>);
    const root = view.renderer.root;
    openPrimary(root, 'bank-pro-deck');
    expectLedger(root);
    const labels = root.findAllByType(StatStrip).flatMap((s) => (s.props.items as { label: string }[]).map((i) => i.label));
    expect(labels).not.toContain('Balance');
    view.unmount();
  });

  it('says where the rows come from, and what an empty list is waiting for', () => {
    const view = renderWithProviders(<MailLedgerList state={{ mail: { messages: [] }, lifeStartWeek: 0 }} darkMode />);
    expect(byId(view.renderer.root, 'bank-mail-ledger-empty')).toHaveLength(1);
    const all = view.renderer.root.findAllByType(Text).map(textOf).join('|');
    expect(all).toContain('From your payslips, bills and statements');
    view.unmount();
  });
});
