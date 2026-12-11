/**
 * Stage 2 S2D batch 3: the in-app form cards (banking, education, politics,
 * dark web, crypto DCA) moved from a hand-made overlay onto `Sheet`.
 *
 * Every one of them closed from Android back, its own X and a tap on the dim
 * backdrop. Each test mounts the form visible, checks its own content renders
 * INSIDE the one Sheet, and that back, the scrim and the X each call the
 * original `onClose` exactly once. Prop-driven forms: no provider needed.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Sheet from '@/components/ui/Sheet';
import { scrim } from '@/lib/config/theme';
import { createTestGameState } from '../helpers/createTestGameState';
import { EDUCATION_PROGRAMS } from '@/lib/education/programs';

import AddBillModal from '@/components/banking/AddBillModal';
import AmountInputModal from '@/components/banking/AmountInputModal';
import ApplyCardModal from '@/components/banking/ApplyCardModal';
import LoanQuoteModal from '@/components/banking/LoanQuoteModal';
import OpenAccountModal from '@/components/banking/OpenAccountModal';
import EnrollModal from '@/components/education/EnrollModal';
import EnactPolicyModal from '@/components/politics/EnactPolicyModal';
import LaunderModal from '@/components/darkweb/LaunderModal';
import StartJobModal from '@/components/darkweb/StartJobModal';
import DCAModal from '@/components/crypto/DCAModal';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => false;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});

const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;
const flat = (style: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const walk = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') Object.assign(out, s);
  };
  walk(style);
  return out;
};
const textIn = (node: ReactTestInstance): string =>
  node
    .findAll((n) => isHost(n, 'Text'))
    .map((n) => [].concat(n.props.children ?? []).join(''))
    .join(' | ');

const state = createTestGameState({ stats: { money: 60_000 }, educations: [], loans: [] });
const program = EDUCATION_PROGRAMS.find((p) => p.id === 'business_degree') ?? EDUCATION_PROGRAMS[0];
const accounts = state.banking?.accounts ?? [];

/** Each form, built around the `onClose` under test, and a string it renders. */
const FORMS: ReadonlyArray<[string, (onClose: () => void) => React.ReactElement, string]> = [
  ['AddBillModal', (onClose) => (
    <AddBillModal visible accounts={accounts} currentWeek={10} darkMode onAdd={jest.fn()} onClose={onClose} />
  ), 'Add Bill'],
  ['AmountInputModal', (onClose) => (
    <AmountInputModal visible title="Deposit" darkMode onConfirm={jest.fn()} onClose={onClose} />
  ), 'Deposit'],
  ['ApplyCardModal', (onClose) => (
    <ApplyCardModal visible creditScore={720} darkMode onApply={jest.fn()} onClose={onClose} />
  ), 'Apply Now'],
  ['LoanQuoteModal', (onClose) => (
    <LoanQuoteModal visible gameState={state} weeklyIncome={1000} darkMode onAccept={jest.fn()} onClose={onClose} />
  ), 'Accept Loan'],
  ['OpenAccountModal', (onClose) => (
    <OpenAccountModal visible availableCash={5000} darkMode currentWeek={10} onOpen={jest.fn()} onClose={onClose} />
  ), 'Open Account'],
  ['EnrollModal', (onClose) => (
    <EnrollModal
      visible
      template={program}
      gameState={state}
      darkMode
      onConfirm={jest.fn()}
      onClose={onClose}
    />
  ), program.name],
  ['EnactPolicyModal', (onClose) => (
    <EnactPolicyModal visible darkMode careerLevel={3} enactedIds={[]} cash={50_000} onEnact={jest.fn()} onClose={onClose} />
  ), 'Enact a policy'],
  ['LaunderModal', (onClose) => (
    <LaunderModal visible dirtyBtc={1} launderingSkillLevel={1} darkMode onSubmit={jest.fn()} onClose={onClose} />
  ), 'Submit to Mixer'],
  ['StartJobModal', (onClose) => (
    <StartJobModal visible darkWeb={state.darkWeb!} weeksLived={100} darkMode onStart={jest.fn()} onClose={onClose} />
  ), 'Start Job'],
  ['DCAModal', (onClose) => (
    <DCAModal visible cryptos={state.cryptos} accounts={accounts} cashAvailable={2000} darkMode onSubmit={jest.fn()} onClose={onClose} />
  ), 'Schedule'],
];

function mount(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

function parts(r: ReactTestRenderer) {
  const sheets = r.root.findAllByType(Sheet);
  expect(sheets).toHaveLength(1);
  const sheet = sheets[0];
  return {
    sheet,
    modal: sheet.find((n) => isHost(n, 'Modal')),
    scrimPress: sheet.find((n) => isHost(n, 'Pressable') && flat(n.props.style).backgroundColor === scrim.modal),
  };
}

describe.each(FORMS)('Stage 2 S2D batch 3: %s presents through Sheet', (_name, build, marker) => {
  it('renders its content inside the Sheet, as a centred card', () => {
    const r = mount(build(jest.fn()));
    const { sheet } = parts(r);
    expect(sheet.props.variant).toBe('center');
    expect(textIn(sheet)).toContain(marker);
    act(() => r.unmount());
  });

  it.each(['back', 'scrim', 'X'] as const)('%s calls onClose exactly once', (path) => {
    const onClose = jest.fn();
    const r = mount(build(onClose));
    const { sheet, modal, scrimPress } = parts(r);
    act(() => {
      if (path === 'back') modal.props.onRequestClose();
      else if (path === 'scrim') scrimPress.props.onPress();
      else sheet.find((n) => n.props.accessibilityLabel === 'Close' && typeof n.props.onPress === 'function').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });
});
