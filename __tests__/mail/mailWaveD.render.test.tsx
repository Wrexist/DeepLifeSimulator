/**
 * Stage 7 wave D, DeepMail (audit/S3.md §A3). Presentation only: acting on a
 * scam still goes through the unchanged `actOnScamMail`, asserted on state.
 *
 *   - the empty mailbox is a small lit object (`HeroStage size="thumb"`, the
 *     phone: there is no letter tray in the art budget) above the copy, and
 *     no 56 pt icon disc;
 *   - a payslip row carries its net pay right-aligned in white, never green;
 *   - a phishing message the player fell for is struck through with a "Scam"
 *     chip and fires `cue('failure')` once; a reported one reads "Reported".
 */
import React, { useEffect } from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, MailMessage } from '@/contexts/game/types';
import { accent, getThemeColors } from '@/lib/config/theme';
import HeroStage from '@/components/stage/HeroStage';
import EmptyState from '@/components/ui/EmptyState';
import { studioNightArt } from '@/components/stage/studioNightArt';
import MailApp from '@/components/mobile/Mail/MailApp';
import MailRow from '@/components/mobile/Mail/MailRow';
import { mailPalette } from '@/components/mobile/Mail/mailPalette';
import { cue } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn(() => ({ duration: 0 })) };
});

const WEEK = 300;

let getState: () => GameState;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <MailApp onBack={() => {}} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const msg = (over: Partial<MailMessage> & { id: string }): MailMessage => ({
  senderName: 'Sender',
  senderEmail: 'someone@example.com',
  subject: 'Subject',
  preview: 'Preview',
  body: 'Body',
  atWeek: WEEK,
  read: false,
  starred: false,
  folder: 'inbox',
  category: 'primary',
  ...over,
});

const scam = (over: Partial<MailMessage> = {}): MailMessage =>
  msg({
    id: 'scam-1',
    senderName: 'Your Bank',
    senderEmail: 'security@yourbank-verify.co',
    subject: 'Unusual sign-in: verify now',
    action: { id: 'verify', label: 'Verify my account', kind: 'danger' },
    scam: { lossFraction: 0.1, tells: ['The address is not your bank'] },
    ...over,
  });

const withMail = (messages: MailMessage[], money = 10_000) => {
  const base = createTestGameState({ weeksLived: WEEK });
  return createTestGameState({
    weeksLived: WEEK,
    stats: { ...base.stats, money },
    mail: { messages },
  });
};

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const pressable = (root: ReactTestInstance, label: string | RegExp) =>
  root.findAll((n) =>
    typeof n.props.onPress === 'function' &&
    typeof n.props.accessibilityLabel === 'string' &&
    (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)),
  )[0];
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
const textOf = (n: ReactTestInstance): string =>
  [n.props.children].flat(Infinity).filter((c) => typeof c === 'string' || typeof c === 'number').join('');

function renderRow(message: MailMessage) {
  let tree: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    tree = TestRenderer.create(
      <MailRow message={message} darkMode currentWeek={WEEK} onPress={() => {}} onToggleStar={() => {}} />,
    );
  });
  return tree!;
}

beforeEach(() => {
  (cue as jest.Mock).mockClear();
});

describe('DeepMail empty state: a small object above the copy', () => {
  it('renders the phone at thumb size above the existing copy, with no icon disc', () => {
    const { root, unmount } = mount(withMail([]));
    const [stage, ...rest] = root.findAllByType(HeroStage);
    expect(rest).toHaveLength(0);
    expect(stage.props.testID).toBe('mail-empty-stage');
    expect(stage.props.size).toBe('thumb');
    expect(stage.props.source).toBe(studioNightArt.phone.base);

    const empty = root.findAllByType(EmptyState);
    expect(empty).toHaveLength(1);
    expect(empty[0].props.observation).toBe('Your inbox is clear');
    expect(empty[0].props.icon).toBeUndefined();

    // Order: the object first, the copy under it.
    const [wrapper] = byTestID(root, 'mail-empty');
    const kids = wrapper.children as ReactTestInstance[];
    expect(kids[0].type).toBe(HeroStage);
    expect(kids[1].type).toBe(EmptyState);
    unmount();
  });

  it('draws one object per empty folder: the empty state draws no second, unlit stage', () => {
    const { root, unmount } = mount(withMail([]));
    const empty = root.findAllByType(EmptyState);
    expect(empty[0].props.stage).toBe('none');
    expect(byTestID(root, 'empty-state-stage')).toHaveLength(0);
    // Exactly one picture of an object in the empty mailbox: the lit phone.
    expect(root.findAllByType(HeroStage)).toHaveLength(1);
    unmount();
  });
});

describe('DeepMail rows: the payslip amount is a figure, not a verdict', () => {
  it('shows the net pay right of the subject, in the text colour, never green', () => {
    const tree = renderRow(
      msg({
        id: 'pay-1',
        subject: 'Your payslip',
        verified: true,
        attachment: {
          kind: 'payslip',
          title: 'Payslip',
          issuer: 'Payroll',
          reference: 'PAY-1',
          rows: [{ label: 'Basic pay', value: '$1,800.00' }],
          total: { label: 'Net pay', value: '$1,500.00' },
        },
      }),
    );
    const [amount] = byTestID(tree.root, 'mail-row-amount').filter((n) => (n.type as unknown) === 'Text');
    expect(textOf(amount)).toBe('$1,500.00');
    const color = flatten(amount.props.style).color;
    expect(color).toBe(getThemeColors(true).text);
    expect([accent.success, mailPalette(true).positive, mailPalette(false).positive]).not.toContain(color);
    act(() => tree.unmount());
  });

  it('a non-payslip document carries no amount (the control)', () => {
    const tree = renderRow(
      msg({
        id: 'inv-1',
        attachment: {
          kind: 'invoice',
          title: 'Invoice',
          issuer: 'Utility',
          reference: 'INV-1',
          rows: [],
          total: { label: 'Due', value: '$80.00' },
        },
      }),
    );
    expect(byTestID(tree.root, 'mail-row-amount')).toHaveLength(0);
    act(() => tree.unmount());
  });
});

describe('DeepMail phishing: falling for it', () => {
  it('the row of a taken scam is struck through with a "Scam" chip', () => {
    const tree = renderRow(scam({ actionTaken: 'accepted', lostAmount: 1_000, read: true }));
    const [subject] = byTestID(tree.root, 'mail-row-struck').filter((n) => (n.type as unknown) === 'Text');
    expect(flatten(subject.props.style).textDecorationLine).toBe('line-through');
    const [chip] = byTestID(tree.root, 'mail-row-scam');
    expect(chip).toBeDefined();
    expect(JSON.stringify(tree.toJSON())).toContain('Scam');
    act(() => tree.unmount());
  });

  it('a reported scam reads "Reported", an unresolved one is not struck', () => {
    const reported = renderRow(scam({ actionTaken: 'reported', folder: 'spam' }));
    expect(byTestID(reported.root, 'mail-row-reported').length).toBeGreaterThan(0);
    act(() => reported.unmount());
    const open = renderRow(scam());
    expect(byTestID(open.root, 'mail-row-struck')).toHaveLength(0);
    act(() => open.unmount());
  });

  it('acting on the scam fires cue("failure") once and the action still charges as before', () => {
    const { root, unmount } = mount(withMail([scam()], 10_000));
    press(pressable(root, /Unusual sign-in/));
    press(pressable(root, 'Verify my account'));
    act(() => {});

    const failures = (cue as jest.Mock).mock.calls.filter((c) => c[0] === 'failure');
    expect(failures).toHaveLength(1);
    const after = getState();
    const m = after.mail!.messages.find((x) => x.id === 'scam-1')!;
    expect(m.actionTaken).toBe('accepted');
    expect(after.stats.money).toBe(10_000 - (m.lostAmount ?? 0));
    expect(m.lostAmount).toBeGreaterThan(0);

    // A second tap on a resolved message is silent.
    const again = pressable(root, 'Verify my account');
    if (again) press(again);
    expect((cue as jest.Mock).mock.calls.filter((c) => c[0] === 'failure')).toHaveLength(1);
    unmount();
  });

  it('reporting it fires no failure cue', () => {
    const { root, unmount } = mount(withMail([scam()]));
    press(pressable(root, /Unusual sign-in/));
    press(pressable(root, 'Report phishing'));
    expect((cue as jest.Mock).mock.calls.filter((c) => c[0] === 'failure')).toHaveLength(0);
    unmount();
  });
});
