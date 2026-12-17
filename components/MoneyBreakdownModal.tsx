import { accent } from '@/lib/config/theme';
import React, { useMemo } from 'react';
import { PiggyBank, TrendingUp } from 'lucide-react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { formatMoney } from '@/utils/moneyFormatting';
import StatBreakdownModal from '@/components/ui/StatBreakdownModal';
import { useHistorySeries } from '@/hooks/useHistorySeries';
import type { StatBreakdownSection } from '@/components/ui/StatBreakdownModal';
import { cashFlowWaterfall } from '@/lib/economy/vitalWaterfall';
import { nonMirrorDeposits, MIRRORED_ACCOUNT_IDS } from '@/lib/banking/operations';
import { accountTypeLabel } from '@/components/banking/AccountRow';

interface MoneyBreakdownModalProps {
  visible: boolean;
  onClose: () => void;
}

const exactUSD = (value: number) =>
  value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * VIS2-22: the exact-cents line under a figure, ONLY when the headline was
 * abbreviated ("$1.23M" -> "$1,234,567.00"). Below the abbreviation threshold
 * it just repeated the number ("$1,500" then "$1,500.00", "$0" then "$0.00").
 */
export function exactMoneyLine(value: number): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return /[KMBTQ]$/.test(formatMoney(value)) ? exactUSD(value) : undefined;
}

/**
 * The ONE money modal. It used to be two - a cash-only card behind the green
 * chip and a "Bank & Investments" modal behind a separate amber savings chip.
 * The phase-2 HUD de-clutter removed the savings chip, so everything the
 * player owns in dollars now lives one tap behind the money chip: cash on
 * hand, then bank savings, self-opened accounts and stock holdings (the
 * absorbed BankBreakdownModal content, derivation unchanged).
 */
export default function MoneyBreakdownModal({ visible, onClose }: MoneyBreakdownModalProps) {
  // Juror P2-8: the recorded weekly cash balance, under the waterfall.
  const cashHistory = useHistorySeries('cash');
  const stats = useGameSelector((s) => s.stats, shallowEqual);
  const bankSavings = useGameSelector((s) => s.bankSavings);
  // The accounts the player opened themselves. `nonMirrorDeposits` drops
  // checking-default / savings-default, which mirror `stats.money` /
  // `bankSavings` - the legacy pool is already counted as `savings` below.
  const accounts = useGameSelector((s) => s.banking?.accounts);
  const stocks = useGameSelector((s) => s.stocks);
  const weeksLived = useGameSelector((s) => s.weeksLived);
  // IM4-01: last week's cash flow, read from the recap the tick wrote
  // (`weekResult`, the numbers Home's "Last week" card shows). Flattened to
  // primitives so the sheet re-renders only when the answer changes.
  const weekCash = useGameSelector(
    (s) => ({
      incomeEarned: s.weekResult?.incomeEarned,
      expensesPaid: s.weekResult?.expensesPaid,
      netChange: s.weekResult?.netChange,
      luckyBonus: s.weekResult?.luckyBonus,
      streakBonus: s.weekResult?.streakBonus,
    }),
    shallowEqual,
  );
  const money = stats?.money ?? 0;

  const breakdown = useMemo(() => {
    const savings = bankSavings ?? 0;
    const selfOpened = (accounts ?? []).filter(
      (a) => a && !MIRRORED_ACCOUNT_IDS.has(a.id) && (a.balance ?? 0) > 0
    );
    const selfOpenedTotal = nonMirrorDeposits(accounts ?? []);

    // Calculate stock investments
    // CRITICAL: Get the latest stock prices to ensure sync with StocksApp
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getStockInfo } = require('@/lib/economy/stockMarket');

    const stockHoldings = stocks?.holdings || [];
    const stockItems = stockHoldings.map(holding => {
      // Always use the latest stock price from stockMarket (source of truth)
      const stockInfo = getStockInfo(holding.symbol);
      const currentPrice = stockInfo.price || holding.currentPrice || 0;

      return {
        symbol: holding.symbol,
        shares: holding.shares,
        averagePrice: holding.averagePrice,
        currentPrice: currentPrice,
        totalValue: holding.shares * currentPrice,
        gainLoss: (currentPrice - holding.averagePrice) * holding.shares,
        gainLossPercent: holding.averagePrice > 0
          ? ((currentPrice - holding.averagePrice) / holding.averagePrice) * 100
          : 0,
      };
    });

    const totalStockValue = stockItems.reduce((sum, item) => sum + item.totalValue, 0);
    const totalSavings = savings + selfOpenedTotal + totalStockValue;

    return {
      savings,
      selfOpened,
      selfOpenedTotal,
      stockItems,
      totalStockValue,
      totalSavings,
    };
  }, [bankSavings, accounts, stocks, weeksLived]); // Recalculate when week changes

  const sections: StatBreakdownSection[] = [
    {
      title: 'Savings',
      kind: 'neutral',
      icon: PiggyBank,
      iconColor: accent.warning,
      entries: [
        {
          label: 'Savings Account',
          valueText: formatMoney(breakdown.savings),
          icon: PiggyBank,
          color: accent.warning,
          description: 'Money deposited in your bank account',
          monoFootnote: exactMoneyLine(breakdown.savings),
        },
        // Accounts the player opened themselves. These carry a real balance and
        // a real APR, and were previously absent from both this list and the
        // total it rolls up to - so a funded high-yield account looked like it
        // had swallowed the money.
        ...breakdown.selfOpened.map((account) => ({
          label: account.name,
          valueText: formatMoney(account.balance),
          icon: PiggyBank,
          color: accent.warning,
          description:
            accountTypeLabel(account.type) +
            (account.baseAPR > 0 ? ` · ${(account.baseAPR * 100).toFixed(2)}% APR` : ''),
          monoFootnote: exactMoneyLine(account.balance ?? 0),
        })),
      ],
    },
  ];

  if (breakdown.stockItems.length > 0) {
    sections.push({
      title: 'Stock Investments',
      kind: 'income',
      entries: breakdown.stockItems.map((item) => {
        const isPositive = item.gainLoss >= 0;
        return {
          label: item.symbol,
          valueText: formatMoney(item.totalValue),
          icon: TrendingUp,
          color: accent.success,
          iconColor: isPositive ? accent.success : accent.danger,
          description: [
            `${item.shares.toLocaleString('en-US')} shares @ ${formatMoney(item.currentPrice)} each`,
            `Avg: ${formatMoney(item.averagePrice)} | Current: ${formatMoney(item.currentPrice)}`,
          ],
          subValue: {
            text: `${isPositive ? '+' : ''}${formatMoney(item.gainLoss)} (${isPositive ? '+' : ''}${item.gainLossPercent.toFixed(2)}%)`,
            positive: isPositive,
          },
          monoFootnote: exactMoneyLine(item.totalValue),
        };
      }),
    });
  }

  const exactCash = exactMoneyLine(money);
  const cashFlow = useMemo(() => cashFlowWaterfall(weekCash), [weekCash]);

  return (
    <StatBreakdownModal
      visible={visible}
      onClose={onClose}
      title="Your Money"
      hero={{
        label: 'Cash on hand',
        valueText: formatMoney(money),
        // Owner rule (one accent): the cash hero is a neutral NumberHero, not
        // a green headline. Green is for a signed gain, and this is a level.
        number: { value: money, format: formatMoney },
        subLines: [
          ...(exactCash ? [{ text: exactCash, emphasis: true }] : []),
          { text: `Savings & investments: ${formatMoney(breakdown.totalSavings)}` },
        ],
      }}
      waterfall={
        cashFlow
          ? { title: "Last week's cash flow", model: cashFlow, format: (n: number) => formatMoney(n) }
          : undefined
      }
      history={{
        title: 'Cash, past weeks',
        points: cashHistory.points,
        label: 'Cash',
        lifeStartWeek: cashHistory.lifeStartWeek,
      }}
      sections={sections}
      summaryId="breakdown-about-money"
      summary={{
        title: 'About your money',
        text: (
          <>
            {'•'} Cash is what you spend on items, food and activities{'\n'}
            {'•'} Bank savings are safe; stock investments can gain or lose value{'\n'}
            {'•'} Savings & investments = Bank savings + Your accounts + Stocks{'\n'}
            {'•'} Cash earns no interest - consider saving excess funds
          </>
        ),
      }}
    />
  );
}
