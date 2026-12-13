/**
 * Stage 7 wave A (S3 A6 / B1): Bank and Bank Pro as a Wallet deck.
 *
 * - `WalletDeck` renders one card per account / card / owing loan, labels the
 *   front card in TEXT ("Primary" or its role) and as selected, and a tap on a
 *   peeking card brings it to the front.
 * - Bank: the deck is on the stage, the sponsored bonus is a plain row (never
 *   a filled primary) wired to the same `claimAdCashBonus` handler, net worth
 *   and credit score are rows, and the account page has no Recipe B wash.
 * - Bank Pro: the same deck on the overview, the statement white with only a
 *   late fee above zero in `dangerText`, and the tax drill-down a plain row.
 *
 * Render-level throughout: the assertions read what the screen draws.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import WalletDeck, {
  walletCardsFor,
  resolveFrontKey,
  walletCardLabel,
  type WalletCardModel,
} from '@/components/bank/WalletDeck';
import BankApp from '@/components/mobile/BankApp';
import { WealthHistory } from '@/components/finance/FinanceOverview';
import AdvancedBankApp from '@/components/computer/AdvancedBankApp';
import WatchAdRewardButton from '@/components/WatchAdRewardButton';
import CreditScoreGauge from '@/components/banking/CreditScoreGauge';
import Button from '@/components/ui/Button';
import AppStage from '@/components/stage/AppStage';
import AppScaffold from '@/components/stage/AppScaffold';
import * as BankingActions from '@/contexts/game/actions/BankingActions';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { accent, withAlpha } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import type { BankAccount, CreditCard, GameState, Loan } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

type Node = TestRenderer.ReactTestInstance;
type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: Node): string =>
  [n.props.children].flat().filter((c) => typeof c === 'string' || typeof c === 'number').join('');

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const base = createTestGameState();
const ACCOUNTS: BankAccount[] = base.banking!.accounts.map((a) =>
  a.id === 'checking-default' ? { ...a, balance: 4820 } : { ...a, balance: 2300 },
);
const CARD: CreditCard = {
  id: 'card-1',
  name: 'Starter Card',
  tier: 'starter',
  creditLimit: 1000,
  balance: 120,
  baseAPR: 0.24,
  rewardsRate: 0.01,
  rewardsType: 'cashback',
  pendingRewards: 0,
  openedWeek: 0,
  minCreditScore: 0,
};
const LOAN: Loan = {
  id: 'loan-1',
  name: 'Car Loan',
  principal: 10000,
  remaining: 8000,
  rateAPR: 0.07,
  termWeeks: 260,
  weeklyPayment: 45,
  startWeek: 0,
  autoPay: true,
  type: 'auto',
  weeksRemaining: 200,
  interestRate: 0.07,
};
const PAID_LOAN: Loan = { ...LOAN, id: 'loan-paid', name: 'Paid Loan', remaining: 0 };

const CARDS = walletCardsFor(ACCOUNTS, [CARD], [LOAN, PAID_LOAN]);

/** A host that owns the front key, as Bank and Bank Pro do. */
function Host({ cards, onOpen }: { cards: WalletCardModel[]; onOpen?: (c: WalletCardModel) => void }) {
  const [front, setFront] = useState<string | null>(null);
  return <WalletDeck cards={cards} frontKey={front} onSelect={setFront} onOpen={onOpen} />;
}

const cardButtons = (root: Node) =>
  root.findAll((n) => typeof n.props.testID === 'string' && /^wallet-deck-card-[^-]+:[^]*$/.test(n.props.testID) && n.props.accessibilityRole === 'button');
const buttonFor = (root: Node, key: string) =>
  root.findAll((n) => n.props.testID === `wallet-deck-card-${key}` && n.props.accessibilityRole === 'button')[0];
const roleText = (root: Node, key: string) =>
  root.findAll((n) => n.props.testID === `wallet-deck-card-${key}-face-role` && (n.type as unknown) === 'Text')[0];

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

describe('walletCardsFor - derived, not invented', () => {
  it('one card per account, credit card and owing loan; a paid loan is not a card', () => {
    expect(CARDS.map((c) => c.key)).toEqual([
      'account:checking-default',
      'account:savings-default',
      'card:card-1',
      'loan:loan-1',
    ]);
  });

  it('the cash account is Primary; types, amounts and amount labels come from the save', () => {
    const [checking, savings, card, loan] = CARDS;
    expect(checking).toMatchObject({ kind: 'checking', role: 'Primary', amount: 4820, amountLabel: 'Balance' });
    expect(savings).toMatchObject({ kind: 'savings', role: 'Savings', amount: 2300 });
    expect(card).toMatchObject({ kind: 'credit', role: 'Credit card', amount: 120, amountLabel: 'Owed' });
    expect(loan).toMatchObject({ kind: 'loan', role: 'Auto loan', amount: 8000, amountLabel: 'Remaining' });
  });

  it('the front defaults to Primary and falls back when the requested card is gone', () => {
    expect(resolveFrontKey(CARDS, null)).toBe('account:checking-default');
    expect(resolveFrontKey(CARDS, 'card:card-1')).toBe('card:card-1');
    expect(resolveFrontKey(CARDS, 'account:closed')).toBe('account:checking-default');
    expect(resolveFrontKey([], null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The deck
// ---------------------------------------------------------------------------

describe('WalletDeck', () => {
  let r: TestRenderer.ReactTestRenderer;
  afterEach(() => act(() => r.unmount()));

  it('renders one card button per account, the front labelled in text and as selected', () => {
    act(() => {
      r = TestRenderer.create(<Host cards={CARDS} />);
    });
    const buttons = cardButtons(r.root);
    expect(buttons).toHaveLength(CARDS.length);
    const front = buttonFor(r.root, 'account:checking-default');
    expect(front.props.accessibilityState).toEqual({ selected: true });
    expect(front.props.accessibilityLabel).toBe(walletCardLabel(CARDS[0], true));
    expect(front.props.accessibilityLabel).toContain('Everyday Checking');
    expect(front.props.accessibilityLabel).toContain('$4,820');
    // The front card says what it is in words, not only by position.
    expect(textOf(roleText(r.root, 'account:checking-default'))).toBe('Primary');
    for (const key of ['account:savings-default', 'card:card-1', 'loan:loan-1']) {
      expect(buttonFor(r.root, key).props.accessibilityState).toEqual({ selected: false });
      expect(roleText(r.root, key)).toBeUndefined();
    }
    // Every card names its account and amount for a screen reader.
    expect(buttonFor(r.root, 'card:card-1').props.accessibilityLabel).toBe('Starter Card, Credit card, owed $120');
  });

  it('tapping a peeking card brings it to the front', () => {
    act(() => {
      r = TestRenderer.create(<Host cards={CARDS} />);
    });
    act(() => {
      buttonFor(r.root, 'account:savings-default').props.onPress();
    });
    expect(buttonFor(r.root, 'account:savings-default').props.accessibilityState).toEqual({ selected: true });
    expect(textOf(roleText(r.root, 'account:savings-default'))).toBe('Savings');
    expect(buttonFor(r.root, 'account:checking-default').props.accessibilityState).toEqual({ selected: false });
    // The front card is drawn last, so it sits on top of the stack.
    const order = cardButtons(r.root).map((b) => b.props.testID);
    expect(order[order.length - 1]).toBe('wallet-deck-card-account:savings-default');
  });

  it('the front card opens through onOpen; a peek never does', () => {
    const onOpen = jest.fn();
    act(() => {
      r = TestRenderer.create(<Host cards={CARDS} onOpen={onOpen} />);
    });
    act(() => {
      buttonFor(r.root, 'loan:loan-1').props.onPress();
    });
    expect(onOpen).not.toHaveBeenCalled();
    act(() => {
      buttonFor(r.root, 'loan:loan-1').props.onPress();
    });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ key: 'loan:loan-1' }));
  });

  it('the front balance is a white NumberHero that counts; no last-four is invented', () => {
    act(() => {
      r = TestRenderer.create(<Host cards={CARDS} />);
    });
    const amount = r.root.findAll((n) => n.props.testID === 'wallet-deck-card-account:checking-default-face-amount' && n.props.countUp !== undefined)[0];
    expect(amount.props.size).toBe('large');
    expect(amount.props.countUp).toBe(true);
    expect(amount.props.tint).toBe('#FFFFFF');
    expect(JSON.stringify(r.toJSON())).not.toMatch(/•{2,}|\*{4}/);
  });
});

// ---------------------------------------------------------------------------
// The two hosts
// ---------------------------------------------------------------------------

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(mutate);
  }, [mutate, set]);
  return <>{children}</>;
}

const withBank = (extra: Partial<GameState['banking']> = {}, loans: Loan[] = []) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money: 4820 },
  bankSavings: 2300,
  loans,
  banking: { ...s.banking!, creditCards: [CARD], ...extra },
});

/** Every colour any element in the tree is painted with. */
const paints = (root: Node): unknown[] =>
  root.findAll(() => true).flatMap((n) => {
    const st = flat(n.props.style);
    return [st.backgroundColor, st.borderColor, st.color];
  });

/** The Recipe B wash: the per-type tint the old card faces and account heroes filled with. */
const RECIPE_B = [0.1, 0.14].flatMap((a) => [withAlpha(accent.info, a), withAlpha(accent.success, a), withAlpha(accent.warning, a)]);

describe('Bank (S3 A6)', () => {
  const mutate = withBank({}, [LOAN]);
  const render = () => renderWithProviders(<Seed mutate={mutate}><BankApp onBack={() => {}} /></Seed>);

  it('is the AppScaffold with the deck on a number-only stage in the Bank hue', () => {
    const view = render();
    const scaffold = view.renderer.root.findByType(AppScaffold);
    expect(scaffold.props.title).toBe('Bank');
    const stage = view.renderer.root.findByType(AppStage);
    expect(stage.props.source).toBeUndefined();
    expect(stage.props.hue).toBe(appStageHue('bank'));
    const deck = view.renderer.root.findByType(WalletDeck);
    expect(deck.props.cards.map((c: WalletCardModel) => c.key)).toEqual([
      'account:checking-default',
      'account:savings-default',
      'card:card-1',
      'loan:loan-1',
    ]);
    view.unmount();
  });

  it('has no filled primary: the actions under the deck are equal secondary buttons', () => {
    const view = render();
    const buttons = view.renderer.root.findAllByType(Button);
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    expect(buttons.every((b) => b.props.emphasis === 'secondary')).toBe(true);
    expect(buttons.map((b) => b.props.label)).toEqual(expect.arrayContaining(['Deposit', 'Withdraw', 'Open account']));
    view.unmount();
  });

  // Acceptance P1-6: equal `flex: 1` thirds clipped "Open account" at 393 and
  // 375. Each button now takes its label's width (never shrinks below it) and
  // the row wraps on a narrow screen.
  it('the action row sizes each button to its label and wraps rather than clipping one', () => {
    const view = render();
    const open = view.renderer.root.findAllByType(Button).find((b) => b.props.label === 'Open account')!;
    const btn = StyleSheet.flatten(open.props.style);
    expect(btn.flexShrink).toBe(0);
    expect(btn.flexBasis).toBe('auto');
    expect(btn.flexGrow).toBe(1);
    const wrappingRows = view.renderer.root.findAll((n) => {
      const st = StyleSheet.flatten(n.props?.style);
      return !!st && st.flexDirection === 'row' && st.flexWrap === 'wrap' && n.findAllByType(Button).length >= 2;
    });
    expect(wrappingRows.length).toBeGreaterThan(0);
    const rowStyle = StyleSheet.flatten(wrappingRows[0].props.style);
    expect(rowStyle.flexWrap).toBe('wrap');
    view.unmount();
  });

  it('the deposit buttons follow the front card: a fresh deck leads with the account money can move in', () => {
    const view = render();
    const deposit = () => view.renderer.root.findAllByType(Button).find((b) => b.props.label === 'Deposit')!;
    // The Primary checking mirrors cash and is read-only, so the deck opens on
    // savings and Deposit is live at once, as the old savings card offered.
    expect(view.renderer.root.findByType(WalletDeck).props.frontKey).toBe('account:savings-default');
    expect(deposit().props.disabled).toBe(false);
    expect(deposit().props.accessibilityLabel).toBe('Deposit to Savings');
    const checking = view.renderer.root.findAll(
      (n) => n.props.testID === 'wallet-deck-card-account:checking-default' && n.props.accessibilityRole === 'button',
    )[0];
    act(() => checking.props.onPress());
    expect(deposit().props.disabled).toBe(true);
    view.unmount();
  });

  it('the sponsored bonus is a plain row, never a filled button, and calls the same handler', () => {
    const spy = jest.spyOn(BankingActions, 'claimAdCashBonus').mockImplementation(() => undefined as never);
    const view = render();
    const ad = view.renderer.root.findByType(WatchAdRewardButton);
    expect(ad.props.variant).toBe('row');
    // A rewarded ad says it is one (consent), even as a quiet row.
    expect(ad.props.label).toMatch(/^Watch ad/);
    expect(ad.props.sublabel).toMatch(/once a week/);
    expect(ad.props.placement).toBe('bank_bonus');
    // Not a Button, and nothing on the screen is the accent fill.
    expect(view.renderer.root.findAllByType(Button).some((b) => b.props.emphasis === 'primary')).toBe(false);
    expect(paints(ad)).not.toContain(accent.fill);
    act(() => {
      ad.props.onReward();
    });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    view.unmount();
  });

  it('net worth and credit score are rows; the floating credit chip is gone', () => {
    const view = render();
    const json = JSON.stringify(view.renderer.toJSON());
    expect(json).not.toContain('Credit 650');
    const rows = view.renderer.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.props.onPress === 'function');
    expect(rows.some((n) => /^Net worth .*View assets and debts$/.test(n.props.accessibilityLabel))).toBe(true);
    expect(rows.some((n) => /^Credit score 650, Fair\. View full credit report$/.test(n.props.accessibilityLabel))).toBe(true);
    expect(rows.some((n) => n.props.accessibilityLabel === 'View tax breakdown')).toBe(true);
    // The net-worth card went, its "Wealth history" fold did not.
    expect(view.renderer.root.findAllByType(WealthHistory)).toHaveLength(1);
    view.unmount();
  });

  it('the account page has no Recipe B wash: a number-only AppStage instead', () => {
    const view = render();
    const front = view.renderer.root.findAll(
      (n) => n.props.testID === 'wallet-deck-card-account:checking-default' && n.props.accessibilityRole === 'button',
    )[0];
    // The checking card peeks on a fresh deck: the first tap brings it to the
    // front, the second opens it.
    act(() => front.props.onPress());
    const again = view.renderer.root.findAll(
      (n) => n.props.testID === 'wallet-deck-card-account:checking-default' && n.props.accessibilityRole === 'button',
    )[0];
    act(() => again.props.onPress());
    const stage = view.renderer.root.findAll((n) => n.type === AppStage && n.props.testID === 'bank-account-stage')[0];
    expect(stage).toBeDefined();
    expect(stage.props.number.value).toBe(4820);
    expect(stage.props.source).toBeUndefined();
    const used = paints(view.renderer.root);
    for (const wash of RECIPE_B) expect(used).not.toContain(wash);
    view.unmount();
  });
});

describe('Bank Pro (S3 B1)', () => {
  const render = (extra: Partial<GameState['banking']> = {}) =>
    renderWithProviders(
      <Seed mutate={withBank(extra, [LOAN])}>
        <AdvancedBankApp onBack={() => {}} />
      </Seed>,
    );

  it('shows the same deck on the overview stage', () => {
    const view = render();
    const deck = view.renderer.root.findAll((n) => n.type === WalletDeck && n.props.testID === 'bank-pro-deck')[0];
    expect(deck.props.cards).toHaveLength(4);
    const stage = view.renderer.root.findAll((n) => n.type === AppStage && n.props.testID === 'bank-pro-stage')[0];
    expect(stage.props.hue).toBe(appStageHue('bank'));
    view.unmount();
  });

  it('statement numbers are white; a late fee above zero is the one red value', () => {
    const quiet = render();
    const valueOf = (v: ReturnType<typeof render>, label: string) => {
      const row = v.renderer.root.findAll((n) => (n.type as unknown) === 'Text' && textOf(n) === label)[0];
      const rowNode = row.parent!.parent!;
      return rowNode.findAll((n) => (n.type as unknown) === 'Text' && /\$/.test(textOf(n)))[0];
    };
    expect(flat(valueOf(quiet, 'Late fees paid').props.style).color).not.toBe(accent.dangerText);
    quiet.unmount();
    const late = render({ totalLateFeesPaid: 35 });
    expect(flat(valueOf(late, 'Late fees paid').props.style).color).toBe(accent.dangerText);
    expect(flat(valueOf(late, 'Interest paid').props.style).color).not.toBe(accent.dangerText);
    late.unmount();
  });

  it('the tax drill-down is a plain row and no amber or green identity is painted', () => {
    const view = render({ taxDueThisYear: 3164 });
    const tax = view.renderer.root.findAll((n) => n.props.accessibilityLabel === 'View tax breakdown' && typeof n.props.onPress === 'function')[0];
    expect(tax).toBeDefined();
    const used = paints(view.renderer.root);
    for (const wash of RECIPE_B) expect(used).not.toContain(wash);
    // Amber is left only where it means something: the credit band word on
    // the gauge ("Fair"). Outside the gauge, nothing is painted amber.
    const gauge = new Set(view.renderer.root.findByType(CreditScoreGauge).findAll(() => true));
    const outside = view.renderer.root.findAll((n) => !gauge.has(n)).flatMap((n) => {
      const st = flat(n.props.style);
      return [st.backgroundColor, st.borderColor, st.color];
    });
    expect(outside).not.toContain(accent.warning);
    view.unmount();
  });
});
