import { formatLifeWeek } from '@/utils/formatLifeWeek';
import FinanceOverview from '@/components/finance/FinanceOverview';
import { getThemeColors, accent, elevation, radius } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
/**
 * AdvancedBankApp - "Bank Pro" desktop banking screen.
 *
 * Uses the shared net-worth overview and canonical assets/debts breakdown.
 * Accounts lead the overview; income, credit and loan details follow.
 * Advanced transfers, budget, borrowing and tax keep their existing owners.
 *
 * State lives at `gameState.banking`; mutations go through BankingActions /
 * LoanActions. Weekly auto-pay, savings interest, and credit-score recompute
 * happen in lib/banking/weeklyTick.ts (called from GameActionsContext.nextWeek).
 */

import React, { useState, useMemo, useCallback } from 'react';
import { displayedDepositAPR, depositAPRNote } from '@/lib/banking/displayRates';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import {
  Wallet,
  PiggyBank,
  CreditCard as CardIcon,
  Receipt,
  BarChart3,
  TrendingUp,
  TrendingDown,
  ChevronRight,
  FileText,
  Coins,
  Percent,
  Lock,
  Landmark,
  ArrowLeftRight,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { BankAccount, BudgetCategory, CreditCardTier, Loan, SavingsGoalCategory } from '@/contexts/game/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, getAppScreenBottomPadding } from '@/utils/scaling';

import { getGlassCard } from '@/utils/glassmorphismStyles';
import { initialGameState } from '@/contexts/game/initialState';
import {
  MIRRORED_ACCOUNT_IDS,
  isReadOnlyMirror,
  canCloseAccount,
  withLiveMirrorBalances,
} from '@/lib/banking/operations';

import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import CreditScoreGauge from '@/components/banking/CreditScoreGauge';
import AccountRow, { accountTypeLabel, accountTypeShortLabel } from '@/components/banking/AccountRow';
import LoanRow from '@/components/banking/LoanRow';
import CreditCardRow from '@/components/banking/CreditCardRow';
import BillPayRow from '@/components/banking/BillPayRow';
import SavingsGoalCard from '@/components/banking/SavingsGoalCard';
import BudgetBreakdown from '@/components/banking/BudgetBreakdown';
import AmountInputModal from '@/components/banking/AmountInputModal';
import OpenAccountModal from '@/components/banking/OpenAccountModal';
import MailLedgerList from '@/components/banking/MailLedgerList';
import LoanQuoteModal from '@/components/banking/LoanQuoteModal';
import ApplyCardModal from '@/components/banking/ApplyCardModal';
import AddBillModal from '@/components/banking/AddBillModal';

import {
  depositCashToAccount,
  withdrawCashFromAccount,
  closeBankAccount,
  toggleBill,
  openNewAccount,
  applyForCard,
  payDownCard,
  redeemRewards,
  addBill,
  removeBill,
  createSavingsGoal,
  contributeToSavingsGoal,
  withdrawFromSavingsGoal,
  setBudgetTarget,
  transferBetweenOwnAccounts,
} from '@/contexts/game/actions/BankingActions';
import { acceptLoan, prepayLoan, refinanceLoan, refinanceTermOptions, loanAffordabilityIncome } from '@/contexts/game/actions/LoanActions';
import { clampTaxMult } from '@/lib/economy/taxLedger';
import { lifeTaxYear } from '@/lib/economy/lifeTaxYear';
import { useAppBack } from '@/hooks/useAppBack';
import { getLifeSkillModifiers } from '@/lib/skillTrees/lifeSkillEffects';
import TaxStatement from '@/components/banking/TaxStatement';
import AdCashBonusRow from '@/components/banking/AdCashBonusRow';

import { formatMoney } from '@/utils/moneyFormatting';
import { signedMoney } from '@/utils/signedAmount';
import { gameAlert } from '@/utils/gameAlert';
import AppHeader, { HeaderChip } from '@/components/ui/AppHeader';
import Button from '@/components/ui/Button';
import AppStage from '@/components/stage/AppStage';
import WalletDeck, { walletCardsFor, type WalletCardModel } from '@/components/bank/WalletDeck';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import { EmptyCard } from '@/components/ui/EmptyState';

type Tab = 'overview' | 'accounts' | 'borrow' | 'budget' | 'tax';

/** Local list→detail routing (presentational only - reads existing state). */
type SubView = { kind: 'account'; id: string } | { kind: 'credit' } | null;

interface AdvancedBankAppProps {
  onBack: () => void;
}

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'accounts', label: 'Accounts', icon: Wallet },
  { key: 'borrow', label: 'Borrow', icon: CardIcon },
  { key: 'budget', label: 'Budget', icon: Receipt },
  { key: 'tax', label: 'Tax', icon: Percent },
];

function formatMoneyExact(n: number): string {
  if (!isFinite(n)) return '$0';
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function accountGlyph(type: BankAccount['type']) {
  if (type === 'checking') return Wallet;
  if (type === 'cd' || type === 'moneyMarket') return Landmark;
  return PiggyBank;
}

function inquiryLabel(type: 'loan' | 'card' | 'mortgage'): string {
  if (type === 'loan') return 'Loan application';
  if (type === 'mortgage') return 'Mortgage application';
  return 'Credit card application';
}

function loanTypeLabel(type: string): string {
  switch (type) {
    case 'personal': return 'Personal';
    case 'auto': return 'Auto';
    case 'business': return 'Business';
    case 'mortgage': return 'Mortgage';
    default: return 'Loan';
  }
}

function AdvancedBankAppInner({ onBack }: AdvancedBankAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);
  // VIS-3: the mirror accounts show live cash / savings, not last tick's copy.
  const storedBanking = gameState.banking ?? initialGameState.banking!;
  const liveMoney = gameState.stats?.money ?? 0;
  const liveSavings = gameState.bankSavings ?? 0;
  const banking = useMemo(
    () => withLiveMirrorBalances(storedBanking, liveMoney, liveSavings),
    [storedBanking, liveMoney, liveSavings],
  );

  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [subView, setSubView] = useState<SubView>(null);
  // APP-2: Android back closes the account / tax / credit page, not the app.
  useAppBack(subView != null, () => setSubView(null));
  // Owner decision (swarm 3): back from a non-overview tab returns to the
  // overview before it closes the app. Registered only while no page is open,
  // so the page handler above always answers first (sub-view, then tab, then
  // the launcher closes the app).
  useAppBack(subView == null && activeTab !== 'overview', () => setActiveTab('overview'));
  const [sparkWidth, setSparkWidth] = useState(0);

  // --- Modals ---------------------------------------------------------------
  const [depositTarget, setDepositTarget] = useState<BankAccount | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<BankAccount | null>(null);
  const [showOpenAccount, setShowOpenAccount] = useState(false);
  const [showLoanQuote, setShowLoanQuote] = useState(false);
  const [showApplyCard, setShowApplyCard] = useState(false);
  const [showAddBill, setShowAddBill] = useState(false);
  const [addGoalPick, setAddGoalPick] = useState<{ name: string; category: SavingsGoalCategory } | null>(null);
  // Second step of goal creation: the weekly auto-contribution.
  //
  // `applySavingsGoals` has swept `goal.autoContribute` every week since it
  // shipped - with a test suite proving asset conservation and idempotent
  // completion - but nothing could ever SET the field, so the sweep ran over
  // `undefined` forever. Collecting it is the whole fix; the machinery behind
  // it already works.
  const [autoGoalPick, setAutoGoalPick] = useState<
    { name: string; category: SavingsGoalCategory; targetAmount: number } | null
  >(null);
  const [contributeGoalId, setContributeGoalId] = useState<string | null>(null);
  // R3-M5: goal money used to be unrecoverable - contributing was a one-way door.
  const [withdrawGoalId, setWithdrawGoalId] = useState<string | null>(null);
  const [prepayLoanId, setPrepayLoanId] = useState<string | null>(null);
  const [payCardId, setPayCardId] = useState<string | null>(null);
  // v22 Wave A: computer-only budget cap picker + account transfer.
  const [budgetTargetCategory, setBudgetTargetCategory] = useState<BudgetCategory | null>(null);
  const [transferFromId, setTransferFromId] = useState<string | null>(null);
  const [transferToId, setTransferToId] = useState<string | null>(null);
  // The Wallet deck's front card (presentation state only).
  const [frontKey, setFrontKey] = useState<string | null>(null);

  // --- Derived values -------------------------------------------------------
  const cash = gameState.stats?.money ?? 0;
  const totalBank = banking.accounts.reduce((s, a) => s + a.balance, 0);
  const totalCardDebt = banking.creditCards.reduce((s, c) => s + c.balance, 0);
  const loans = gameState.loans ?? [];
  const totalLoanDebt = loans.reduce((s, l) => s + l.remaining, 0);
  /** The deck: every account, card and owing loan the save holds (S3 B1, shared with the phone Bank). */
  const deckCards = useMemo(
    () => walletCardsFor(banking.accounts, banking.creditCards, gameState.loans ?? []),
    [banking.accounts, banking.creditCards, gameState.loans],
  );

  // Weekly income approximation for the loan quote DTI gate + statement activity.
  // The DTI gate's income and the "Income" figure: one shared function, so the
  // phone Bank and Bank Pro judge the same loan the same way (ECO-2). It reads
  // Hustle overlays, prestige and net worth too, so it depends on the whole state.
  const weeklyIncome = useMemo(() => loanAffordabilityIncome(gameState), [gameState]);

  // Tax Strategy discount. Same source the week loop reads, so the Tax tab
  // cannot claim a rate the tick does not charge.
  const taxMult = useMemo(
    () => clampTaxMult(getLifeSkillModifiers(gameState).taxMult),
    [gameState]
  );

  // Blended deposit APY (weighted by balance) - a fact the flat account list hid.
  const blendedAPY = totalBank > 0
    ? banking.accounts.reduce((s, a) => s + displayedDepositAPR(a.baseAPR, banking.rateEnvironment) * a.balance, 0) / totalBank
    : 0;

  const queueSave = useCallback(() => {
    saveGame().catch(() => {
      // Errors are surfaced via the existing logger; non-fatal in the UI.
    });
  }, [saveGame]);

  // Refinance reports its outcome either way: a refusal (DTI, credit score)
  // used to vanish into the log and look like a button that did nothing.
  const refinance = useCallback((loanId: string, termWeeks: number) => {
    const result = refinanceLoan(setGameState, gameState, loanId, termWeeks, weeklyIncome);
    gameAlert(result.success ? 'Refinanced' : 'Refinance declined', result.message);
    if (result.success) queueSave();
  }, [setGameState, gameState, weeklyIncome, queueSave]);

  // Loan tap → choose Prepay or Refinance. Refinance re-prices the APR from the
  // CURRENT credit score (and adds a hard inquiry), so a player who has built
  // credit since taking the loan can cut their rate.
  const openLoanActions = useCallback((loan: { id: string; name?: string; type: Loan['type']; rateAPR: number }) => {
    gameAlert(
      loan.name || 'Loan',
      `Current rate: ${(loan.rateAPR * 100).toFixed(2)}% APR`,
      [
        { text: 'Prepay…', onPress: () => setPrepayLoanId(loan.id) },
        {
          text: 'Refinance',
          onPress: () => {
            gameAlert(
              'Refinance term',
              'Re-price this loan at your current credit score. Adds a hard inquiry.',
              [
                // ECON-5: per-type terms (a mortgage gets 15y / 30y).
                ...refinanceTermOptions(loan.type).map((t) => ({ text: t.label, onPress: () => refinance(loan.id, t.weeks) })),
                { text: 'Cancel', style: 'cancel' as const },
              ]
            );
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }, [refinance]);

  /** The front card was tapped: an account opens its statement; a card its payment sheet; a loan its actions. */
  const openDeckCard = useCallback((card: WalletCardModel) => {
    if (card.source === 'account') setSubView({ kind: 'account', id: card.id });
    else if (card.source === 'card') { if (card.amount > 0) setPayCardId(card.id); }
    else {
      const loan = (gameState.loans ?? []).find((l) => l.id === card.id);
      if (loan) openLoanActions(loan);
    }
  }, [gameState.loans, openLoanActions]);

  const confirmCloseAccount = useCallback(
    (acct: BankAccount) => {
      if (acct.balance < 0) {
        gameAlert('Repay overdraft first', `Deposit ${formatMoneyExact(-acct.balance)} to clear this account before closing it.`);
        return;
      }
      gameAlert(
        'Close account?',
        `Close "${acct.name}"? Its balance of ${formatMoney(acct.balance)} will be returned to your cash.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Close Account',
            style: 'destructive',
            onPress: () => {
              closeBankAccount(setGameState, acct.id);
              queueSave();
              setSubView(null);
            },
          },
        ]
      );
    },
    [setGameState, queueSave]
  );

  // v22 Wave A: self-opened accounts eligible for transfers (mirrored cash
  // accounts are read-only and rejected by the action).
  const transferableAccounts = useMemo(
    () => banking.accounts.filter((a) => !MIRRORED_ACCOUNT_IDS.has(a.id)),
    [banking.accounts]
  );

  // Transfer flow: pick a source, then a destination, then an amount (modal).
  // Uses Alert menus like the savings-goal picker to stay dependency-free.
  const startTransfer = useCallback(() => {
    const sources = transferableAccounts.filter((a) => a.balance > 0);
    if (sources.length === 0) {
      gameAlert('Nothing to transfer', 'None of your accounts have a balance to move.');
      return;
    }
    gameAlert('Transfer from…', undefined, [
      ...sources.map((a) => ({
        text: `${a.name} · ${formatMoney(a.balance)}`,
        onPress: () => {
          const dests = transferableAccounts.filter((d) => d.id !== a.id);
          if (dests.length === 0) {
            gameAlert('No destination', 'Open a second account to transfer into.');
            return;
          }
          gameAlert('Transfer to…', undefined, [
            ...dests.map((d) => ({
              text: `${d.name} · ${formatMoney(d.balance)}`,
              onPress: () => {
                setTransferFromId(a.id);
                setTransferToId(d.id);
              },
            })),
            { text: 'Cancel', style: 'cancel' as const },
          ]);
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }, [transferableAccounts]);

  const scoreChip = (
    <HeaderChip
      label="Credit score"
      value={String(banking.creditScore?.score ?? 0)}
      onPress={() => setSubView({ kind: 'credit' })}
    />
  );

  /**
   * The savings-goal category picker - the same three-way `gameAlert` chain it
   * always was, lifted out of the section header so the header can be a Chip.
   */
  const pickSavingsGoal = useCallback(() => {
    gameAlert('What are you saving for?', undefined, [
      { text: 'Emergency Fund', onPress: () => setAddGoalPick({ name: 'Emergency Fund', category: 'emergency' }) },
      { text: 'House', onPress: () => setAddGoalPick({ name: 'House Fund', category: 'house' }) },
      {
        text: 'More…',
        onPress: () =>
          gameAlert('What are you saving for?', undefined, [
            { text: 'Vacation', onPress: () => setAddGoalPick({ name: 'Vacation', category: 'vacation' }) },
            { text: 'Retirement', onPress: () => setAddGoalPick({ name: 'Retirement', category: 'retirement' }) },
            { text: 'Custom Goal', onPress: () => setAddGoalPick({ name: 'Custom Goal', category: 'other' }) },
          ]),
      },
    ]);
  }, []);

  // ─────────────────────────── Statement (overview) ──────────────────────────
  const renderStatement = () => {
    // VIS2-26: zero has no direction, so it prints "$0" with no sign.
    // S3 B1: the statement is white; the SIGN is the signal. Glyphs are one
    // muted tone (no green / amber identity). The one exception is a late fee
    // above zero, which is a problem the player should see, so it reads in
    // the AA-safe red.
    const signedActivityRow = (
      icon: React.ComponentType<{ size: number; color: string }>,
      label: string,
      amount: number,
      direction: 'in' | 'out',
      problemColor?: string,
    ) => {
      const v = signedMoney(amount, direction);
      return { icon, label, value: v.text, valueColor: !v.isZero && problemColor ? problemColor : theme.text };
    };
    const activityRows: { icon: React.ComponentType<{ size: number; color: string }>; label: string; value: string; valueColor: string }[] = [
      { icon: Coins, label: 'Weekly income', value: `${formatMoney(weeklyIncome)}/wk`, valueColor: theme.text },
      signedActivityRow(TrendingUp, 'Interest earned', banking.totalInterestEarned, 'in'),
      signedActivityRow(TrendingDown, 'Interest paid', banking.totalInterestPaid, 'out'),
      signedActivityRow(Receipt, 'Late fees paid', banking.totalLateFeesPaid, 'out', accent.dangerText),
    ];
    // Live at last: `taxDueThisYear` now has a writer (the week loop's tax
    // ledger), so this row is no longer permanently hidden behind its `> 0`
    // gate. Relabelled to what the number actually is - tax already PAID, not
    // a bill waiting to be settled.
    if (banking.taxDueThisYear > 0) {
      activityRows.push({ icon: Percent, label: 'Tax paid this year', value: `-${formatMoney(banking.taxDueThisYear)}`, valueColor: theme.text });
    }
    // The Tax tab is the fifth of five - the one furthest from the thumb and
    // the easiest to never notice. The statement row that summarises it links
    // straight there, the same way the credit gauge links to the full report.
    const hasTaxToShow = banking.taxDueThisYear > 0;

    return (
      <View style={{ gap: responsiveSpacing.md }}>
        <EconomyEventBanner context="banking" />

        {/* Accounts ledger - slim statement rows, each taps through to a full
            account statement page. The deck above is the same accounts as
            objects; this is the statement. */}
        <SectionTitle
          title="Accounts"
          subtitle={`${banking.accounts.length} open · ${formatMoney(totalBank)} on deposit`}
          right={<Chip label="Open" onPress={() => setShowOpenAccount(true)} accessibilityLabel="Open an account" />}
        />
        <StatementSection theme={theme} darkMode={darkMode} columns={['Account', 'Balance']}>
          {banking.accounts.map((acct, i) => {
            const locked = acct.lockUntilWeek != null && gameState.weeksLived < acct.lockUntilWeek;
            const acctAPR = displayedDepositAPR(acct.baseAPR, banking.rateEnvironment);
            const sub = `${accountTypeLabel(acct.type)}${acct.baseAPR > 0 ? ` · ${(acctAPR * 100).toFixed(2)}% APR` : ''}${locked ? ' · Locked' : ''}`;
            return (
              <LedgerRow
                key={acct.id}
                theme={theme}
                divider={i > 0}
                icon={accountGlyph(acct.type)}
                label={acct.name}
                sub={sub}
                value={formatMoney(acct.balance)}
                chevron
                onPress={() => setSubView({ kind: 'account', id: acct.id })}
                accessibilityLabel={`${acct.name}, ${accountTypeLabel(acct.type)}, balance ${formatMoney(acct.balance)}. View statement`}
              />
            );
          })}
          <LedgerRow
            theme={theme}
            divider
            icon={Wallet}
            label="Manage accounts & goals"
            chevron
            onPress={() => setActiveTab('accounts')}
            accessibilityLabel="Manage accounts"
          />
        </StatementSection>

        {/* Activity summary - lifetime interest / fees / income the app never surfaced. */}
        <SectionTitle title="Income & activity" />
        <StatementSection theme={theme} darkMode={darkMode}>
          {activityRows.map((r, i) => (
            <LedgerRow
              key={r.label}
              theme={theme}
              divider={i > 0}
              icon={r.icon}
              label={r.label}
              value={r.value}
              valueColor={r.valueColor}
            />
          ))}
          {/* S3 B1: the tax drill-down is a plain row in the statement, not
              an amber tonal button. */}
          {hasTaxToShow && (
            <LedgerRow
              theme={theme}
              divider
              icon={Percent}
              label="See where your tax goes"
              chevron
              onPress={() => setActiveTab('tax')}
              accessibilityLabel="View tax breakdown"
            />
          )}
        </StatementSection>

        {/* Credit standing - gauge stays (its band word is the one coloured
            word); the full report is a plain row under it. */}
        <SectionTitle title="Credit standing" />
        <CreditScoreGauge score={banking.creditScore.score} band={banking.creditScore.band} darkMode={darkMode} compact />
        <StatementSection theme={theme} darkMode={darkMode}>
          <LedgerRow
            theme={theme}
            icon={FileText}
            label="View full credit report"
            chevron
            onPress={() => setSubView({ kind: 'credit' })}
            accessibilityLabel="View full credit report"
          />
        </StatementSection>

        {/* Active loans as slim statement rows (tap → prepay / refinance). */}
        {loans.length > 0 && (
          <>
            <SectionTitle
              title="Active loans"
              subtitle={`${loans.length} · ${formatMoney(totalLoanDebt)} owed`}
              right={<Chip label="Apply" onPress={() => setShowLoanQuote(true)} accessibilityLabel="Apply for a loan" />}
            />
            <StatementSection theme={theme} darkMode={darkMode} columns={['Loan', 'Remaining']}>
              {loans.map((loan, i) => (
                <LedgerRow
                  key={loan.id}
                  theme={theme}
                  divider={i > 0}
                  icon={Landmark}
                  label={loan.name || `${loanTypeLabel(loan.type)} loan`}
                  sub={`${loanTypeLabel(loan.type)} · ${(loan.rateAPR * 100).toFixed(2)}% APR · ${formatMoney(loan.weeklyPayment)}/wk · ${loan.weeksRemaining}w left`}
                  value={formatMoney(loan.remaining)}
                  chevron
                  onPress={() => openLoanActions(loan)}
                  accessibilityLabel={`${loan.name || loanTypeLabel(loan.type)}, ${formatMoney(loan.remaining)} remaining. Prepay or refinance`}
                />
              ))}
            </StatementSection>
          </>
        )}
      </View>
    );
  };

  // ─────────────────────────── Accounts tab ──────────────────────────────────
  const renderAccounts = () => {
    const goalsSaved = banking.savingsGoals.reduce((s, g) => s + g.currentAmount, 0);
    const goalsTarget = banking.savingsGoals.reduce((s, g) => s + g.targetAmount, 0);
    return (
      <View style={{ gap: responsiveSpacing.md }}>
        {/* Deposit summary strip - totals + blended APY the flat list hid. */}
        <StatStrip
          items={[
            { label: 'On deposit', value: formatMoney(totalBank) },
            { label: 'Accounts', value: banking.accounts.length },
            { label: 'Blended APY', value: `${(blendedAPY * 100).toFixed(2)}%` },
          ]}
        />

        <SectionTitle
          title="Your Accounts"
          right={<Chip label="Open" onPress={() => setShowOpenAccount(true)} accessibilityLabel="Open an account" />}
        />
        {banking.accounts.map((acct) => (
          <AccountRow
            key={acct.id}
            account={acct}
            currentWeek={gameState.weeksLived}
            lifeStartWeek={gameState.lifeStartWeek}
            darkMode={darkMode}
            onPress={() => setDepositTarget(acct)}
            onWithdraw={() => setWithdrawTarget(acct)}
            onClose={() => confirmCloseAccount(acct)}
          />
        ))}
        {/* Account transfer - exposes the built-and-tested transferBetweenOwnAccounts.
            Only self-opened (non-mirrored) accounts can move money; ≥2 required. */}
        {transferableAccounts.length >= 2 && (
          <Button
            label="Transfer between accounts"
            emphasis="secondary"
            icon={<ArrowLeftRight size={scale(16)} color={accent.brandText} />}
            onPress={startTransfer}
            accessibilityLabel="Transfer money between your accounts"
            fullWidth
          />
        )}

        <SectionTitle
          title="Savings Goals"
          subtitle={banking.savingsGoals.length > 0 ? `${formatMoney(goalsSaved)} of ${formatMoney(goalsTarget)} saved` : undefined}
          right={<Chip label="New" onPress={pickSavingsGoal} accessibilityLabel="Create a savings goal" />}
        />
        {banking.savingsGoals.length === 0 ? (
          <EmptyCard theme={theme} darkMode={darkMode}>
            No savings goals yet. Set one to track progress toward an emergency fund, a down payment, or retirement.
          </EmptyCard>
        ) : (
          banking.savingsGoals.map((g) => (
            <SavingsGoalCard
              key={g.id}
              goal={g}
              darkMode={darkMode}
              onContribute={() => setContributeGoalId(g.id)}
              onWithdraw={() => setWithdrawGoalId(g.id)}
            />
          ))
        )}
      </View>
    );
  };

  // ─────────────────────────── Borrow tab ────────────────────────────────────
  const renderBorrow = () => {
    const totalLimit = banking.creditCards.reduce((s, c) => s + c.creditLimit, 0);
    const cardUtil = totalLimit > 0 ? totalCardDebt / totalLimit : 0;
    const weeklyLoanPmt = loans.reduce((s, l) => s + l.weeklyPayment, 0);
    const totalPendingRewards = banking.creditCards.reduce((s, c) => s + Math.max(0, c.pendingRewards ?? 0), 0);
    return (
      <View style={{ gap: responsiveSpacing.md }}>
        {/* Debt summary strip. */}
        <StatStrip
          items={[
            {
              label: 'Total debt',
              value: formatMoney(totalCardDebt + totalLoanDebt),
              tint: totalCardDebt + totalLoanDebt > 0 ? accent.dangerText : undefined,
            },
            { label: 'Loan pmts', value: `${formatMoney(weeklyLoanPmt)}/wk` },
            {
              label: 'Card usage',
              value: `${Math.round(cardUtil * 100)}%`,
              tint: cardUtil > 0.7 ? accent.dangerText : undefined,
            },
          ]}
        />

        <SectionTitle
          title="Loans"
          subtitle={loans.length > 0 ? `${loans.length} active` : undefined}
          right={<Chip label="Apply" onPress={() => setShowLoanQuote(true)} accessibilityLabel="Apply for a loan" />}
        />
        {loans.length === 0 ? (
          <EmptyCard theme={theme} darkMode={darkMode}>No active loans.</EmptyCard>
        ) : (
          loans.map((loan) => (
            <LoanRow key={loan.id} loan={loan} darkMode={darkMode} onPress={() => openLoanActions(loan)} />
          ))
        )}

        {/* Pay and Redeem settle a balance and bank any accrued cashback. The
            free-standing Charge button was removed (ECO-5), so a card is a
            credit-history tool until purchases can be paid by card. */}
        <SectionTitle
          title="Credit Cards"
          subtitle={
            banking.creditCards.length > 0
              ? `${banking.creditCards.length} active${totalPendingRewards > 0 ? ` · ${formatMoney(totalPendingRewards)} rewards` : ''}`
              : undefined
          }
          right={<Chip label="Apply" onPress={() => setShowApplyCard(true)} accessibilityLabel="Apply for a credit card" />}
        />
        {banking.creditCards.length === 0 ? (
          <EmptyCard theme={theme} darkMode={darkMode}>
            No cards yet. Apply for one to build credit history (eligibility depends on your score).
          </EmptyCard>
        ) : (
          banking.creditCards.map((c) => {
            const pending = Math.max(0, c.pendingRewards ?? 0);
            const hasBalance = (c.balance ?? 0) > 0;
            return (
              <View key={c.id} style={{ gap: responsiveSpacing.xs }}>
                <CreditCardRow card={c} darkMode={darkMode} onPress={() => setPayCardId(c.id)} />
                {/* ECO-5 (owner decision 2026-10-22): no free-standing
                    "Charge" button. Charging bought nothing - it only grew the
                    interest-bearing balance - so the cashback it advertised was
                    always a net loss. It returns when purchases can be paid by
                    card (a card payment rail). */}
                <View style={styles.detailSecondaryRow}>
                  <Button
                    label="Pay"
                    emphasis="secondary"
                    onPress={() => setPayCardId(c.id)}
                    disabled={!hasBalance}
                    accessibilityLabel={`Pay down ${c.name}`}
                    style={styles.flex1}
                  />
                  <Button
                    label="Redeem"
                    emphasis="secondary"
                    onPress={() => {
                      if (pending <= 0) return;
                      // redeemCardRewards caps a single redemption at $10,000.
                      const redeemed = Math.min(pending, 10_000);
                      redeemRewards(setGameState, c.id);
                      queueSave();
                      gameAlert('Rewards redeemed', `${formatMoney(redeemed)} in cashback added to your cash.`);
                    }}
                    disabled={pending <= 0}
                    accessibilityLabel={pending > 0 ? `Redeem ${formatMoney(pending)} in rewards from ${c.name}` : 'No rewards to redeem'}
                    style={styles.flex1}
                  />
                </View>
              </View>
            );
          })
        )}
      </View>
    );
  };

  // ─────────────────────────── Budget tab ────────────────────────────────────
  const renderBudget = () => {
    const sortedBuckets = [...banking.budgetSpend].sort((a, b) => a.weeksLived - b.weeksLived);
    const weekTotals = sortedBuckets.slice(-8).map((b) => ({
      week: b.weeksLived,
      total: Object.values(b.byCategory).reduce((s, v) => s + (v ?? 0), 0),
    }));
    const barMax = weekTotals.reduce((m, w) => Math.max(m, w.total), 0);
    const last4Total = sortedBuckets.slice(-4).reduce((s, b) => s + Object.values(b.byCategory).reduce((t, v) => t + (v ?? 0), 0), 0);
    const weeksTracked = banking.budgetSpend.length;
    const weeklyAvg = weeksTracked > 0 ? last4Total / Math.min(4, weeksTracked) : 0;

    const enabledBills = banking.billPayRules.filter((r) => r.enabled);
    const weeklyBills = enabledBills.filter((r) => r.cadence === 'weekly').reduce((s, r) => s + r.amount, 0);
    const nextDue = enabledBills.length > 0 ? Math.min(...enabledBills.map((r) => r.nextDueWeek)) : null;
    const nextDueText = nextDue == null ? '-' : nextDue - gameState.weeksLived <= 0 ? 'Now' : formatLifeWeek(nextDue, gameState.lifeStartWeek);

    return (
      <View style={{ gap: responsiveSpacing.md }}>
        <SectionTitle title="Spending overview" />
        <StatStrip
          items={[
            { label: 'Last 4 wks', value: formatMoney(last4Total) },
            { label: 'Weeks logged', value: weeksTracked },
            { label: 'Weekly avg', value: formatMoney(weeklyAvg) },
          ]}
        />

        {/* Weekly spend trend - real per-week totals from the budget ring buffer. */}
        {weekTotals.length >= 2 && (
          <View style={[getGlassCard(darkMode, 6), styles.trendCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.trendHead}>
              <Text style={[styles.trendTitle, { color: theme.text }]}>Weekly spend</Text>
              <Text style={[styles.trendMeta, { color: theme.textMuted }]}>last {weekTotals.length} wks</Text>
            </View>
            <View style={styles.barChart}>
              {weekTotals.map((w, i) => (
                <View key={`${w.week}-${i}`} style={styles.barSlot}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: `${barMax > 0 ? Math.max(4, (w.total / barMax) * 100) : 4}%`,
                        backgroundColor: i === weekTotals.length - 1 ? accent.brand : theme.surfaceElevated,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Per-category allocation table (budget state → allocation bars).
            Weekly caps (computer-only): tap a row to set/clear a budget target;
            an over-cap category is flagged here and by a weekly overspend alert. */}
        <SectionTitle title="By category" />
        <BudgetBreakdown
          buckets={banking.budgetSpend}
          darkMode={darkMode}
          targets={banking.budgetTargets}
          onSetTarget={(cat) => setBudgetTargetCategory(cat)}
        />

        <SectionTitle
          title="Auto-Pay Rules"
          subtitle={enabledBills.length > 0 ? `${enabledBills.length} on · ${formatMoney(weeklyBills)}/wk · next ${nextDueText}` : undefined}
          right={<Chip label="Add" onPress={() => setShowAddBill(true)} accessibilityLabel="Add an auto-pay rule" />}
        />
        {banking.billPayRules.length === 0 ? (
          <EmptyCard theme={theme} darkMode={darkMode}>
            No bills set up. Add a recurring rule and we&apos;ll auto-debit it when due from your chosen account.
          </EmptyCard>
        ) : (
          banking.billPayRules.map((rule) => (
            <BillPayRow
              key={rule.id}
              rule={rule}
              currentWeek={gameState.weeksLived}
              darkMode={darkMode}
              onToggle={() => {
                toggleBill(setGameState, rule.id);
                queueSave();
              }}
              onDelete={() => {
                removeBill(setGameState, rule.id);
                queueSave();
              }}
            />
          ))
        )}
      </View>
    );
  };

  // ────────────────────────────────── Tax ────────────────────────────────────
  //
  // There was no tax surface at all. Income tax is withheld weekly inside the
  // week loop and shown as one `Tax -$N` line in the weekly summary; the
  // brackets, the year-to-date total, the four OTHER taxes and the Tax Strategy
  // skill were entirely invisible. Players reasonably asked where to file - the
  // answer is "you never do", and nothing in the app said so.
  //
  // Read-only by design: this is a statement, not a mechanic. Everything here
  // comes from state the tick already writes.
  const renderTax = () => (
    <View style={{ gap: responsiveSpacing.md }}>
      <SectionTitle title={`Tax year ${lifeTaxYear(gameState.weeksLived, gameState.lifeStartWeek)}`} />
      <TaxStatement
        banking={banking}
        weeksLived={gameState.weeksLived}
        lifeStartWeek={gameState.lifeStartWeek}
        weeklyIncome={weeklyIncome}
        taxMult={taxMult}
        darkMode={darkMode}
      />
    </View>
  );

  // ─────────────────────────── Account statement page ────────────────────────
  const renderAccountDetail = (account: BankAccount) => {
    // Only `checking-default` is read-only now. `savings-default` deposits and
    // withdraws through `bankSavings` - see LEGACY_SAVINGS_ACCOUNT_ID.
    const isMirrored =
      isReadOnlyMirror(account.id);
    const isLocked = account.lockUntilWeek != null && gameState.weeksLived < account.lockUntilWeek;
    // Primary accounts are stamped week 0; count from when this life began.
    const openedAt = Math.max(account.openedWeek, gameState.lifeStartWeek ?? 0);
    const ageWeeks = Math.max(0, gameState.weeksLived - openedAt);
    // The tile shows one token; the exact week count rides in the sub-line.
    const ageLabel = ageWeeks >= 52 ? `${(ageWeeks / 52).toFixed(1)}y` : `${ageWeeks}w`;
    const relatedBills = banking.billPayRules.filter((b) => b.fromAccountId === account.id);

    return (
      <>
        <AppHeader title={account.name} onBack={() => setSubView(null)} backLabel="Back to Bank Pro" />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom), gap: responsiveSpacing.md }}
        >
          {/* The account's number on the Bank's stage (S3 B1): a number-only
              AppStage replaces the per-type identity wash ("Recipe B"). */}
          <AppStage
            hue={appStageHue('bank')}
            number={{ value: account.balance, label: accountTypeLabel(account.type), format: formatMoneyExact, countUp: true }}
            testID="bank-pro-account-stage"
          >
            <View style={styles.detailChipRow}>
              {account.baseAPR > 0 && (
                <Chip
                  label={`${(displayedDepositAPR(account.baseAPR, banking.rateEnvironment) * 100).toFixed(2)}% APR`}
                  icon={<TrendingUp size={scale(11)} color={theme.textMuted} />}
                />
              )}
              <Chip
                label={isLocked ? `Locked · ${formatLifeWeek(account.lockUntilWeek, gameState.lifeStartWeek)}` : 'Active'}
                tone={isLocked ? 'warning' : undefined}
                icon={<Lock size={scale(10)} color={isLocked ? accent.warning : theme.textMuted} />}
              />
            </View>
          </AppStage>

          {/* Actions - the one primary (Deposit, the global accent fill, not
              the account type's colour); Withdraw / Close are quiet. */}
          {isMirrored ? (
            <View style={[getGlassCard(darkMode, 6), styles.roCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Lock size={scale(14)} color={theme.textMuted} />
              <Text style={[styles.roCardText, { color: theme.textMuted }]}>
                This is a primary account that mirrors your cash - deposits, withdrawals and closing are handled automatically.
              </Text>
            </View>
          ) : (
            <View style={{ gap: responsiveSpacing.sm }}>
              <Button
                label="Deposit"
                emphasis="primary"
                onPress={() => setDepositTarget(account)}
                accessibilityLabel={`Deposit to ${account.name}`}
                fullWidth
              />
              <View style={styles.detailSecondaryRow}>
                <Button
                  label="Withdraw"
                  emphasis="secondary"
                  onPress={() => setWithdrawTarget(account)}
                  disabled={isLocked}
                  accessibilityLabel={`Withdraw from ${account.name}`}
                  style={styles.flex1}
                />
                {/* Same guard as the phone BankApp: `closeAccount` refuses the
                    mirrored ids, so Close on the legacy savings account is a
                    button that can only fail. */}
                {canCloseAccount(account.id) && (
                  <Button
                    label="Close account"
                    emphasis="destructive"
                    onPress={() => confirmCloseAccount(account)}
                    disabled={isLocked}
                    accessibilityLabel={`Close ${account.name}`}
                    style={styles.flex1}
                  />
                )}
              </View>
            </View>
          )}

          {/* Facts grid - opened week / age / min balance the flat list hid. */}
          <SectionTitle title="Account details" />
          <View style={[getGlassCard(darkMode, 6), styles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <StatStrip
              items={[
                { label: 'Type', value: accountTypeShortLabel(account.type) },
                {
                  label: 'Interest APR',
                  value: `${(displayedDepositAPR(account.baseAPR, banking.rateEnvironment) * 100).toFixed(2)}%`,
                  // The sub-line carries the attribution: a rate moved by the
                  // economy must say so, or a reduced number reads as the bank
                  // re-pricing and the "yields drift down" banner looks cosmetic.
                  sub: depositAPRNote(banking.rateEnvironment) || undefined,
                },
                { label: 'Min balance', value: account.minBalance ? formatMoneyExact(account.minBalance) : 'None' },
              ]}
            />
            {/* IM4-07: no Balance tile. The balance is the stage number above
                at full width; a money value in a third-width tile shrank and
                then cut off ("$9,282,..."). */}
            <StatStrip
              items={[
                { label: 'Opened', value: formatLifeWeek(openedAt, gameState.lifeStartWeek) },
                { label: 'Age', value: ageLabel, sub: ageWeeks >= 52 ? `${ageWeeks} weeks` : undefined },
              ]}
            />
          </View>

          {/* IM4-07: the primary account's transactions, from the payslips,
              bills and statements in mail. Only the cash account: every
              document in mail moves cash, so on any other account the rows
              would not be its own. */}
          {isMirrored ? <MailLedgerList state={gameState} darkMode={darkMode} /> : null}

          {/* Auto-pay drawing from this account - statement activity rows. */}
          <SectionTitle title="Auto-pay from this account" />
          {relatedBills.length === 0 ? (
            <EmptyCard theme={theme} darkMode={darkMode}>No auto-pay rules draw from this account.</EmptyCard>
          ) : (
            <StatementSection theme={theme} darkMode={darkMode}>
              {relatedBills.map((bill, i) => {
                const due = bill.nextDueWeek - gameState.weeksLived;
                const dueText = due <= 0 ? 'Due now' : due === 1 ? 'Due next week' : `Due in ${due} weeks`;
                return (
                  <LedgerRow
                    key={bill.id}
                    theme={theme}
                    divider={i > 0}
                    icon={Receipt}
                    label={bill.label}
                    sub={`${bill.cadence === 'weekly' ? 'Weekly' : 'Monthly'} · ${bill.enabled ? dueText : 'Paused'}${bill.missedCount > 0 ? ` · ${bill.missedCount} missed` : ''}`}
                    value={formatMoneyExact(bill.amount)}
                  />
                );
              })}
            </StatementSection>
          )}
        </ScrollView>
      </>
    );
  };

  // ─────────────────────────── Credit report page ────────────────────────────
  const renderCreditDetail = () => {
    const cs = banking.creditScore;
    const history = cs.history ?? [];
    const points = history.slice(-24).map((h) => h.score);
    const hasTrend = points.length >= 2;
    const delta = hasTrend ? points[points.length - 1] - points[0] : 0;
    const lo = hasTrend ? Math.min(...points) : cs.score;
    const hi = hasTrend ? Math.max(...points) : cs.score;
    const inquiries = (cs.inquiries ?? []).slice().reverse().slice(0, 8);

    return (
      <>
        <AppHeader title="Credit Report" onBack={() => setSubView(null)} backLabel="Back to Bank Pro" />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom), gap: responsiveSpacing.md }}
        >
          <CreditScoreGauge score={cs.score} band={cs.band} darkMode={darkMode} />

          {/* Score trend - real history only, no fabricated arrays. */}
          <SectionTitle
            title="Score trend"
            right={
              hasTrend ? (
                <Chip
                  label={`${delta >= 0 ? '+' : ''}${delta} pts`}
                  tone={delta >= 0 ? 'success' : 'danger'}
                  icon={
                    delta >= 0 ? (
                      <TrendingUp size={scale(11)} color={accent.success} />
                    ) : (
                      <TrendingDown size={scale(11)} color={accent.danger} />
                    )
                  }
                />
              ) : undefined
            }
          />
          <View style={[getGlassCard(darkMode, 6), styles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {hasTrend ? (
              <>
                <View style={styles.sparkWrap} onLayout={(e) => setSparkWidth(e.nativeEvent.layout.width)}>
                  {sparkWidth > 0 && (
                    <Svg width={sparkWidth} height={scale(56)}>
                      <Polyline
                        points={points
                          .map((v, i) => {
                            const x = (i / (points.length - 1)) * sparkWidth;
                            const range = hi - lo || 1;
                            const y = scale(3) + (1 - (v - lo) / range) * (scale(56) - scale(6));
                            return `${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ')}
                        fill="none"
                        stroke={accent.brand}
                        strokeWidth={scale(2)}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </Svg>
                  )}
                </View>
                <View style={styles.sparkScale}>
                  <Text style={[styles.sparkScaleText, { color: theme.textMuted }]}>{lo}</Text>
                  <Text style={[styles.sparkScaleText, { color: theme.textMuted }]}>last {points.length} wks</Text>
                  <Text style={[styles.sparkScaleText, { color: theme.textMuted }]}>{hi}</Text>
                </View>
              </>
            ) : (
              <Text style={[styles.trendEmpty, { color: theme.textMuted }]}>
                Your score is {cs.score}. A trend line appears here as the score updates over the coming weeks.
              </Text>
            )}
          </View>

          {/* Weighted component breakdown (re-homed here from the overview). */}
          <SectionTitle title="What's driving your score" />
          <CreditScoreBreakdown theme={theme} darkMode={darkMode} breakdown={cs.componentBreakdown} />

          {/* Recent inquiries - surfaced from state for the first time. */}
          <SectionTitle title="Recent inquiries" right={<Chip label={`Updated ${formatLifeWeek(cs.lastUpdatedWeek, gameState.lifeStartWeek)}`} />} />
          {inquiries.length === 0 ? (
            <EmptyCard theme={theme} darkMode={darkMode}>No recent credit inquiries. A clean file keeps this factor high.</EmptyCard>
          ) : (
            <StatementSection theme={theme} darkMode={darkMode}>
              {inquiries.map((inq, i) => {
                const ago = gameState.weeksLived - inq.weeksLived;
                const agoText = ago <= 0 ? 'this week' : ago === 1 ? '1 week ago' : `${ago} weeks ago`;
                return (
                  <LedgerRow
                    key={`${inq.weeksLived}-${i}`}
                    theme={theme}
                    divider={i > 0}
                    icon={FileText}
                    label={inquiryLabel(inq.type)}
                    sub={`${formatLifeWeek(inq.weeksLived, gameState.lifeStartWeek)} · ${agoText}`}
                  />
                );
              })}
            </StatementSection>
          )}
        </ScrollView>
      </>
    );
  };

  // ─────────────────────────── Main (tabs) ───────────────────────────────────
  const renderMain = () => (
    <>
      <AppHeader title="Bank Pro" onBack={onBack} right={scoreChip} />

      {/* Five segments is more than fits a 375pt row, so the shared control
          scrolls rather than truncating "Statement" - the tab set itself is
          fixed by the domain. */}
      <SegmentedControl
        segments={TABS}
        value={activeTab}
        onChange={setActiveTab}
        // The identity hue's one place in a system app's controls: the
        // active segment icon (S3 §1.1).
        activeColor={appStageHue('bank')}
        scrollable
        style={styles.tabBar}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
      >
        {activeTab === 'overview' && (
          <>
            {/* S3 B1: the same Wallet deck as the phone Bank, on the Bank's
                number-only stage (hue in the pool only). The old Recipe B
                statement masthead is gone. */}
            <AppStage hue={appStageHue('bank')} style={styles.stage} testID="bank-pro-stage">
              <WalletDeck
                cards={deckCards}
                frontKey={frontKey}
                onSelect={setFrontKey}
                onOpen={openDeckCard}
                testID="bank-pro-deck"
              />
            </AppStage>
            <FinanceOverview />
            <View style={styles.overviewGap} />
            {/* APP-3: the phone Bank's weekly sponsored bonus, the same row with
                the same gate, so buying a computer no longer removes it. */}
            <AdCashBonusRow gameState={gameState} setGameState={setGameState} onGranted={queueSave} />
            <View style={styles.overviewGap} />
            {renderStatement()}
          </>
        )}
        {activeTab === 'accounts' && renderAccounts()}
        {activeTab === 'borrow' && renderBorrow()}
        {activeTab === 'budget' && renderBudget()}
        {activeTab === 'tax' && renderTax()}
      </ScrollView>
    </>
  );

  const detailAccount =
    subView?.kind === 'account' ? banking.accounts.find((a) => a.id === subView.id) ?? null : null;

  // --- Frame ---------------------------------------------------------------
  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      {subView?.kind === 'credit'
        ? renderCreditDetail()
        : detailAccount
          ? renderAccountDetail(detailAccount)
          : renderMain()}

      {/* Modals -------------------------------------------------------------- */}
      <AmountInputModal
        visible={!!depositTarget}
        title={`Deposit to ${depositTarget?.name ?? ''}`}
        subtitle={`Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Deposit"
        maxAmount={cash}
        presets={[100, 500, 1000]}
        darkMode={darkMode}
        onClose={() => setDepositTarget(null)}
        onConfirm={(amt) => {
          if (depositTarget) {
            depositCashToAccount(setGameState, depositTarget.id, amt);
            queueSave();
          }
          setDepositTarget(null);
        }}
      />

      <AmountInputModal
        visible={!!withdrawTarget}
        title={`Withdraw from ${withdrawTarget?.name ?? ''}`}
        subtitle={`Available: ${formatMoneyExact(Math.max(0, (withdrawTarget?.balance ?? 0) - (withdrawTarget?.minBalance ?? 0)))}${withdrawTarget?.minBalance ? ` (keep ${formatMoneyExact(withdrawTarget.minBalance)} minimum)` : ''}`}
        confirmLabel="Withdraw"
        maxAmount={Math.max(0, (withdrawTarget?.balance ?? 0) - (withdrawTarget?.minBalance ?? 0))}
        presets={[100, 500, 1000]}
        darkMode={darkMode}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={(amt) => {
          if (withdrawTarget) {
            withdrawCashFromAccount(setGameState, withdrawTarget.id, amt);
            queueSave();
          }
          setWithdrawTarget(null);
        }}
      />

      <OpenAccountModal
        visible={showOpenAccount}
        availableCash={cash}
        darkMode={darkMode}
        currentWeek={gameState.weeksLived}
        onClose={() => setShowOpenAccount(false)}
        onOpen={(spec) => {
          // Player report (1.4 bug-reports): "Can't create a new savings."
          // `openNewAccount` used to return void and this closed the sheet
          // regardless, so a rejection was indistinguishable from success -
          // the player tapped Open, the sheet closed, and no account appeared.
          const result = openNewAccount(gameState, setGameState, spec);
          if (!result.success) {
            gameAlert('Could not open account', result.message);
            return;
          }
          queueSave();
          setShowOpenAccount(false);
        }}
      />

      <LoanQuoteModal
        visible={showLoanQuote}
        gameState={gameState}
        weeklyIncome={weeklyIncome}
        darkMode={darkMode}
        onClose={() => setShowLoanQuote(false)}
        onAccept={(spec) => {
          acceptLoan(setGameState, { ...spec, weeklyIncome });
          queueSave();
          setShowLoanQuote(false);
        }}
      />

      <ApplyCardModal
        visible={showApplyCard}
        creditScore={banking.creditScore.score}
        darkMode={darkMode}
        onClose={() => setShowApplyCard(false)}
        onApply={(tier: CreditCardTier, baseAPR: number) => {
          applyForCard(setGameState, tier, baseAPR);
          queueSave();
          setShowApplyCard(false);
        }}
      />

      <AddBillModal
        visible={showAddBill}
        cashAvailable={cash}
        accounts={banking.accounts}
        currentWeek={gameState.weeksLived}
        darkMode={darkMode}
        onClose={() => setShowAddBill(false)}
        onAdd={(rule: {
          label: string;
          category: BudgetCategory;
          amount: number;
          fromAccountId: string;
          cadence: 'weekly' | 'monthly';
          nextDueWeek: number;
          source: 'subscription' | 'utility' | 'manual';
        }) => {
          addBill(setGameState, rule);
          queueSave();
          setShowAddBill(false);
        }}
      />

      {/* Goal creator: pick what you're saving for (named + categorized so the
          goals list is readable), then the target amount. */}
      <AmountInputModal
        visible={!!addGoalPick}
        title={addGoalPick ? `Goal: ${addGoalPick.name}` : 'Set a savings goal'}
        subtitle="How much do you want to save?"
        confirmLabel="Create Goal"
        presets={[1000, 5000, 25000]}
        darkMode={darkMode}
        onClose={() => setAddGoalPick(null)}
        onConfirm={(amt) => {
          // Hand off to the auto-contribute step rather than creating here, so
          // the goal is written once with its final shape.
          if (addGoalPick) {
            setAutoGoalPick({ ...addGoalPick, targetAmount: amt });
          }
          setAddGoalPick(null);
        }}
      />

      {/* Auto-contribute step. Closing without confirming creates the goal with
          no sweep - manual-only is a legitimate choice, so it must not require
          entering 0. */}
      <AmountInputModal
        visible={!!autoGoalPick}
        title="Save automatically?"
        subtitle={
          autoGoalPick
            ? `Move money toward "${autoGoalPick.name}" every week. Close to skip.`
            : ''
        }
        confirmLabel="Set weekly amount"
        presets={
          autoGoalPick
            ? [
                Math.max(10, Math.round(autoGoalPick.targetAmount / 52)),
                Math.max(25, Math.round(autoGoalPick.targetAmount / 26)),
                Math.max(50, Math.round(autoGoalPick.targetAmount / 12)),
              ]
            : [50, 100, 250]
        }
        darkMode={darkMode}
        onClose={() => {
          if (autoGoalPick) {
            createSavingsGoal(setGameState, {
              name: autoGoalPick.name,
              targetAmount: autoGoalPick.targetAmount,
              category: autoGoalPick.category,
            });
            queueSave();
          }
          setAutoGoalPick(null);
        }}
        onConfirm={(weekly) => {
          if (autoGoalPick) {
            createSavingsGoal(setGameState, {
              name: autoGoalPick.name,
              targetAmount: autoGoalPick.targetAmount,
              category: autoGoalPick.category,
              autoContribute: weekly,
            });
            queueSave();
          }
          setAutoGoalPick(null);
        }}
      />

      <AmountInputModal
        visible={!!contributeGoalId}
        title="Contribute to goal"
        subtitle={`Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Contribute"
        maxAmount={cash}
        presets={[50, 200, 500]}
        darkMode={darkMode}
        onClose={() => setContributeGoalId(null)}
        onConfirm={(amt) => {
          if (contributeGoalId) {
            contributeToSavingsGoal(setGameState, contributeGoalId, amt);
            queueSave();
          }
          setContributeGoalId(null);
        }}
      />

      <AmountInputModal
        visible={!!withdrawGoalId}
        title="Withdraw from goal"
        subtitle={`Saved: ${formatMoney(banking.savingsGoals.find((g) => g.id === withdrawGoalId)?.currentAmount ?? 0)}`}
        confirmLabel="Withdraw"
        maxAmount={banking.savingsGoals.find((g) => g.id === withdrawGoalId)?.currentAmount ?? 0}
        presets={[50, 200, 500]}
        darkMode={darkMode}
        onClose={() => setWithdrawGoalId(null)}
        onConfirm={(amt) => {
          if (withdrawGoalId) {
            withdrawFromSavingsGoal(setGameState, withdrawGoalId, amt);
            queueSave();
          }
          setWithdrawGoalId(null);
        }}
      />

      {/* v22 Wave A: set/clear a weekly budget cap for a category (computer-only,
          informational - the weekly tick raises an overspend alert). */}
      <AmountInputModal
        visible={!!budgetTargetCategory}
        title="Set weekly budget"
        subtitle={budgetTargetCategory ? `Weekly cap for ${budgetTargetCategory}. Enter 0 to clear.` : undefined}
        confirmLabel="Set cap"
        // "Enter 0 to clear" needs 0 to be confirmable (setBudgetTarget deletes
        // the cap when amount <= 0) - without this the promise was impossible.
        allowZero
        presets={[100, 250, 500, 1000]}
        darkMode={darkMode}
        onClose={() => setBudgetTargetCategory(null)}
        onConfirm={(amt) => {
          if (budgetTargetCategory) {
            setBudgetTarget(setGameState, budgetTargetCategory, amt);
            queueSave();
          }
          setBudgetTargetCategory(null);
        }}
      />

      {/* v22 Wave A: account-to-account transfer (exposes transferBetweenOwnAccounts). */}
      <AmountInputModal
        visible={!!(transferFromId && transferToId)}
        title="Transfer amount"
        subtitle={(() => {
          const from = banking.accounts.find((a) => a.id === transferFromId);
          const to = banking.accounts.find((a) => a.id === transferToId);
          return from && to ? `${from.name} → ${to.name} · Available ${formatMoneyExact(Math.max(0, from.balance - (from.minBalance ?? 0)))}` : undefined;
        })()}
        confirmLabel="Transfer"
        maxAmount={(() => {
          const from = banking.accounts.find((a) => a.id === transferFromId);
          return Math.max(0, (from?.balance ?? 0) - (from?.minBalance ?? 0));
        })()}
        presets={[100, 500, 1000]}
        darkMode={darkMode}
        onClose={() => { setTransferFromId(null); setTransferToId(null); }}
        onConfirm={(amt) => {
          if (transferFromId && transferToId) {
            transferBetweenOwnAccounts(setGameState, transferFromId, transferToId, amt);
            queueSave();
          }
          setTransferFromId(null);
          setTransferToId(null);
        }}
      />

      <AmountInputModal
        visible={!!prepayLoanId}
        title="Prepay loan"
        subtitle="Pays down principal directly. No prepayment penalty."
        confirmLabel="Prepay"
        maxAmount={Math.max(0, Math.min(cash, loans.find(loan => loan.id === prepayLoanId)?.remaining ?? 0))}
        presets={[100, 500, 1000]}
        darkMode={darkMode}
        onClose={() => setPrepayLoanId(null)}
        onConfirm={(amt) => {
          const checking = banking.accounts.find((a) => a.type === 'checking');
          if (prepayLoanId && checking) {
            prepayLoan(setGameState, prepayLoanId, checking.id, amt);
            queueSave();
          } else if (prepayLoanId && !checking) {
            gameAlert('No checking account', 'Open a checking account first - loan payments are drawn from checking.');
          }
          setPrepayLoanId(null);
        }}
      />

      <AmountInputModal
        visible={!!payCardId}
        title="Pay credit card"
        subtitle={`Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Pay"
        maxAmount={Math.max(0, Math.min(cash, banking.creditCards.find(card => card.id === payCardId)?.balance ?? 0))}
        presets={[100, 500, 1000]}
        darkMode={darkMode}
        onClose={() => setPayCardId(null)}
        onConfirm={(amt) => {
          const checking = banking.accounts.find((a) => a.type === 'checking');
          if (payCardId && checking) {
            payDownCard(setGameState, payCardId, checking.id, amt);
            queueSave();
          } else if (payCardId && !checking) {
            gameAlert('No checking account', 'Open a checking account first - card payments are drawn from checking.');
          }
          setPayCardId(null);
        }}
      />
    </View>
  );
}

// ─────────────────────────── Presentational helpers ──────────────────────────

function StatementSection({
  theme,
  darkMode,
  columns,
  children,
}: {
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  columns?: [string, string];
  children: React.ReactNode;
}) {
  return (
    <View style={[getGlassCard(darkMode, 6), styles.ledgerCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {columns && (
        <View style={[styles.ledgerHeader, { borderBottomColor: theme.border }]}>
          <Text style={[styles.colHeadText, { color: theme.textMuted }]}>{columns[0]}</Text>
          <Text style={[styles.colHeadText, { color: theme.textMuted }]}>{columns[1]}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

function LedgerRow({
  theme,
  divider,
  icon: Icon,
  label,
  sub,
  value,
  valueColor,
  chevron,
  onPress,
  accessibilityLabel,
}: {
  theme: ReturnType<typeof getThemeColors>;
  divider?: boolean;
  icon?: React.ComponentType<{ size: number; color: string }>;
  label: string;
  sub?: string;
  value?: string;
  valueColor?: string;
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  // S3 B1: one muted glyph in an inset well for every row. The glyph used to
  // carry a category tint (green income, amber fees, blue loans), which made
  // colour mean "which row" instead of good or bad.
  const content = (
    <>
      {Icon && (
        <View style={[styles.iconWell, { backgroundColor: elevation.inset.fill }]}>
          <Icon size={scale(16)} color={theme.textMuted} />
        </View>
      )}
      <View style={styles.ledgerBody}>
        <Text style={[styles.ledgerLabel, { color: theme.text }]} numberOfLines={1}>{label}</Text>
        {sub && <Text style={[styles.ledgerSub, { color: theme.textMuted }]} numberOfLines={1}>{sub}</Text>}
      </View>
      {value != null && (
        <Text style={[styles.ledgerValue, { color: valueColor ?? theme.text }]} numberOfLines={1}>{value}</Text>
      )}
      {chevron && <ChevronRight size={scale(16)} color={theme.textMuted} />}
    </>
  );

  const rowStyle = [
    styles.ledgerRow,
    divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        style={({ pressed }) => [rowStyle, pressed && styles.rowPressed]}
      >
        {content}
      </Pressable>
    );
  }
  return <View style={rowStyle}>{content}</View>;
}

function CreditScoreBreakdown({
  theme,
  darkMode,
  breakdown,
}: {
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  breakdown: { paymentHistory: number; utilization: number; accountAge: number; creditMix: number; inquiries: number };
}) {
  const rows: { label: string; value: number; weight: string }[] = [
    { label: 'Payment history', value: breakdown.paymentHistory, weight: '35%' },
    { label: 'Credit utilization', value: breakdown.utilization, weight: '30%' },
    { label: 'Account age', value: breakdown.accountAge, weight: '15%' },
    { label: 'Credit mix', value: breakdown.creditMix, weight: '10%' },
    { label: 'Recent inquiries', value: breakdown.inquiries, weight: '10%' },
  ];
  return (
    <View style={[getGlassCard(darkMode, 6), styles.breakdownCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {rows.map((r) => (
        <View key={r.label} style={styles.breakdownRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.breakdownLabel, { color: theme.text }]}>
              {r.label} <Text style={{ color: theme.textMuted }}>· {r.weight}</Text>
            </Text>
            <View style={[styles.miniTrack, { backgroundColor: theme.surfaceElevated }]}>
              <View
                style={[
                  styles.miniFill,
                  {
                    width: `${Math.max(0, Math.min(100, r.value))}%`,
                    backgroundColor: r.value >= 70 ? accent.success : r.value >= 40 ? accent.warning : accent.danger,
                  },
                ]}
              />
            </View>
          </View>
          <Text style={[styles.breakdownValue, { color: theme.text }]}>{Math.round(r.value)}</Text>
        </View>
      ))}
    </View>
  );
}

export default function AdvancedBankApp(props: AdvancedBankAppProps) {
  return (
    <ErrorBoundary>
      <AdvancedBankAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { marginBottom: responsiveSpacing.md },
  overviewGap: { height: responsiveSpacing.md },
  flex1: { flex: 1 },
  // Five segments do not share a 375pt row without truncating "Statement",
  // which is why the shared control is given `scrollable` here: each segment
  // keeps its natural width and the row pans.
  tabBar: {
    marginHorizontal: responsiveSpacing.md,
    marginBottom: responsiveSpacing.sm,
  },


  // ── Section titles / headers ──────────────────────────────────────────────

  // ── Statement ledger cards + slim rows ────────────────────────────────────
  ledgerCard: {
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },
  ledgerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  colHeadText: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
  },
  ledgerBody: { flex: 1 },
  rowPressed: { opacity: 0.86 },
  iconWell: {
    width: scale(32),
    height: scale(32),
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledgerLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  ledgerSub: { fontSize: responsiveFontSize.xs, marginTop: 1, fontVariant: ['tabular-nums'] },
  ledgerValue: { fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // ── Summary strips (accounts / borrow / budget) ───────────────────────────


  // ── Weekly spend trend (Views, not SVG - crash-safe) ──────────────────────
  trendCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  trendHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trendTitle: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  trendMeta: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'] },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: scale(4),
    height: scale(48),
  },
  barSlot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: responsiveBorderRadius.sm,
    minHeight: scale(3),
  },

  // ── Report CTA + manage link ──────────────────────────────────────────────

  // ── Empty state ───────────────────────────────────────────────────────────

  // ── Credit breakdown card ─────────────────────────────────────────────────
  breakdownCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  breakdownLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  breakdownValue: { fontSize: responsiveFontSize.md, fontWeight: '600', minWidth: scale(28), textAlign: 'right', fontVariant: ['tabular-nums'] },
  miniTrack: {
    height: scale(4),
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
    marginTop: 4,
  },
  miniFill: {
    height: '100%',
    borderRadius: responsiveBorderRadius.full,
  },

  // ── Account detail: hero balance ──────────────────────────────────────────
  detailChipRow: {
    paddingHorizontal: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },

  // ── Account detail: primary CTA + secondary actions ───────────────────────
  detailSecondaryRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
  },
  roCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },
  roCardText: { flex: 1, fontSize: responsiveFontSize.sm, lineHeight: responsiveFontSize.md * 1.35 },

  // ── Detail: grouped cards (facts) ─────────────────────────────────────────
  groupCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },

  // ── Credit detail: sparkline + trend ──────────────────────────────────────
  sparkWrap: { width: '100%', height: scale(56) },
  sparkScale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: responsiveSpacing.xs,
  },
  sparkScaleText: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'] },
  trendEmpty: { fontSize: responsiveFontSize.sm, lineHeight: responsiveFontSize.md * 1.4 },
});
