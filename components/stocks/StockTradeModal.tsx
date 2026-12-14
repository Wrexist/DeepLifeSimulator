import AmountSlider from '@/components/ui/AmountSlider';
import { parseAmount } from '@/utils/parseAmount';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import React, { useState, useEffect, useMemo, useCallback, useContext, useSyncExternalStore } from 'react';
import { View, Text, Modal, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { X } from 'lucide-react-native';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, typography } from '@/lib/config/theme';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import Button from '@/components/ui/Button';
import { StockOrderSide, StockOrderType, marketFillPrice, askPrice, bidPrice } from '@/lib/stocks/orderBook';
import { priorWeekVolume } from '@/lib/markets/orderBook';
import { GameStoreContext } from '@/contexts/game/useGameSelector';

import { formatMoney } from '@/utils/moneyFormatting';
import { STOCK_CAPITAL_GAINS_TAX_RATE } from '@/lib/stocks/weeklyTick';
import { PRESSED_OPACITY } from '@/lib/config/motion';

// 2% commission - MUST match STOCK_FEE in contexts/game/actions/StockActions.ts
// (buy validation here mirrors buyStockMarket's gross-cost check).
const STOCK_FEE = 0.02;

interface Props {
  visible: boolean;
  symbol: string | null;
  midPrice: number;
  /** Player cash on hand. */
  cash: number;
  /** Commitments already checked by the canonical pending-order action. */
  reservedCash?: number;
  reservedUnits?: number;
  /** Shares currently owned of this symbol. */
  ownedShares: number;
  darkMode: boolean;
  onClose: () => void;
  onSubmit: (input: {
    side: StockOrderSide;
    type: StockOrderType;
    amount: number;
    limitPrice?: number;
    stopPrice?: number;
  }) => void;
}

/**
 * Per-share PRICE - cents matter below $1k, so this stays separate from the
 * canonical `formatMoney` used for the cash/order-value figures below.
 */
function formatPrice(n: number): string {
  if (!isFinite(n)) return '$0';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `$${n.toFixed(2)}`;
}

/**
 * Notional already traded in `symbol` this game week (ECO-2), read from the
 * game store when there is one. The action charges slippage on it, so the
 * quote has to as well. Outside a provider (isolated render tests) it is 0.
 */
function useWeekVolume(symbol: string | null): number {
  const store = useContext(GameStoreContext);
  const subscribe = useCallback((cb: () => void) => (store ? store.subscribe(cb) : () => {}), [store]);
  const read = useCallback((): number => {
    if (!store || !symbol) return 0;
    const s = store.getSnapshot();
    return priorWeekVolume(s.stocks?.weekVolume, symbol.toUpperCase(), s.weeksLived);
  }, [store, symbol]);
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * LATE-3: what a MARKET order actually fills at, by the same `marketFillPrice`
 * `executeMarket` uses (spread + slippage on the week's volume), and the
 * dollars lost to slippage beyond the spread. The confirm used to show
 * "shares at mid, excludes slippage" while a large buy lost most of its value.
 */
export function quoteStockMarketOrder(
  side: StockOrderSide,
  amount: number,
  midPrice: number,
  priorVolumeUSD: number,
): { fillPrice: number; shares: number; proceedsUSD: number; slippageUSD: number } | null {
  if (!(amount > 0) || !(midPrice > 0) || !isFinite(amount) || !isFinite(midPrice)) return null;
  const notional = side === 'buy' ? amount : amount * midPrice;
  const fillPrice = marketFillPrice(midPrice, side, notional, priorVolumeUSD);
  if (!(fillPrice > 0) || !isFinite(fillPrice)) return null;
  if (side === 'buy') {
    const shares = amount / fillPrice;
    return { fillPrice, shares, proceedsUSD: 0, slippageUSD: Math.max(0, amount - shares * askPrice(midPrice)) };
  }
  const proceedsUSD = amount * fillPrice;
  return { fillPrice, shares: amount, proceedsUSD, slippageUSD: Math.max(0, amount * bidPrice(midPrice) - proceedsUSD) };
}

function amountUSDOf(side: StockOrderSide, amount: number, midPrice: number): number {
  return side === 'buy' ? amount : amount * midPrice;
}

export default function StockTradeModal({ visible, symbol, midPrice, cash, reservedCash = 0, reservedUnits = 0, ownedShares, darkMode, onClose, onSubmit }: Props) {
  const theme = getThemeColors(darkMode);
  const reducedMotion = useReducedMotion();
  const [side, setSide] = useState<StockOrderSide>('buy');
  const [type, setType] = useState<StockOrderType>('market');
  const [amountText, setAmountText] = useState('');
  const [limitText, setLimitText] = useState('');
  const [stopText, setStopText] = useState('');

  useEffect(() => {
    if (visible) {
      setSide('buy');
      setType('market');
      setAmountText('');
      setLimitText('');
      setStopText('');
    }
  }, [visible]);

  const amount = parseAmount(amountText) ?? 0;
  const limit = parseAmount(limitText) ?? 0;
  const stop = parseAmount(stopText) ?? 0;

  const availableCash = Math.max(0, cash - (type === 'market' ? 0 : reservedCash));
  const availableUnits = Math.max(0, ownedShares - (type === 'market' ? 0 : reservedUnits));

  const valid = useMemo(() => {
    if (!symbol || amount <= 0) return false;
    // Buys settle at amount × (1 + fee) in buyStockMarket - validate against
    // the same gross cost, or amounts in (cash/1.02, cash] enable Confirm but
    // get silently rejected by the action.
    if (side === 'buy' && amount * (1 + STOCK_FEE) > availableCash) return false;
    if (side === 'sell' && amount > availableUnits) return false;
    if (type === 'limit' && limit <= 0) return false;
    if (type === 'stop' && stop <= 0) return false;
    return true;
  }, [symbol, amount, availableCash, availableUnits, side, type, limit, stop]);

  const weekVolume = useWeekVolume(symbol);
  // Market orders fill now, at the real price. Limit/stop fill in a later
  // week at a price not known yet, so they keep the mid estimate.
  const quote = type === 'market' ? quoteStockMarketOrder(side, amount, midPrice, weekVolume) : null;
  const estimatedShares = side === 'buy' ? (quote ? quote.shares : midPrice > 0 ? amount / midPrice : 0) : 0;
  const estimatedUSD = side === 'sell' ? (quote ? quote.proceedsUSD : midPrice > 0 ? amount * midPrice : 0) : 0;
  const priceNote = quote ? `at about ${formatPrice(quote.fillPrice)} each, after spread and slippage` : 'at mid (excludes spread and slippage)';
  const slippageNote = quote && quote.slippageUSD >= 1 && quote.slippageUSD >= amountUSDOf(side, amount, midPrice) * 0.001
    ? `Large order: about ${formatMoney(quote.slippageUSD)} is lost to slippage. Smaller orders, other stocks or next week cost less.`
    : null;

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <Pressable /* press-exempt: backdrop dismiss */
          style={styles.backdropTouch}
          onPress={onClose}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <View style={[getGlassCard(darkMode, 12), styles.sheet, { backgroundColor: theme.surface, borderColor: darkMode ? theme.glassBorder : theme.border }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.text }]}>Trade {symbol}</Text>
            <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: responsiveSpacing.md }}>
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              Mid {formatPrice(midPrice)} · You own {ownedShares.toFixed(2)} sh · Cash {formatMoney(cash)}
            </Text>

            <SegRow
              theme={theme}
              options={[
                { key: 'buy', label: 'Buy' },
                { key: 'sell', label: 'Sell' },
              ]}
              value={side}
              onChange={(v) => setSide(v as StockOrderSide)}
            />

            <SegRow
              theme={theme}
              options={[
                { key: 'market', label: 'Market' },
                { key: 'limit', label: 'Limit' },
                { key: 'stop', label: 'Stop' },
              ]}
              value={type}
              onChange={(v) => setType(v as StockOrderType)}
            />

            <Field theme={theme} label={side === 'buy' ? 'Amount (USD)' : 'Shares'}>
              <AmountSlider value={amountText} onChangeText={setAmountText} accessibilityLabel={side === 'buy' ? 'Trade amount in dollars' : 'Units to sell'} maxAmount={side === 'buy' ? Math.floor(availableCash / 1.02 * 100) / 100 : availableUnits} unit={side === 'buy' ? '$' : ''} precision={side === 'buy' ? 2 : 8} darkMode={darkMode} />
            </Field>

            {type === 'limit' && (
              <Field theme={theme} label="Limit price (USD)">
                <AmountSlider value={limitText} onChangeText={setLimitText} accessibilityLabel="Limit price in dollars" initialRange={Math.max(midPrice * 2, 1)} darkMode={darkMode} />
              </Field>
            )}

            {type === 'stop' && (
              <Field theme={theme} label="Stop price (USD)">
                <AmountSlider value={stopText} onChangeText={setStopText} accessibilityLabel="Stop price in dollars" initialRange={Math.max(midPrice * 2, 1)} darkMode={darkMode} />
              </Field>
            )}

            {side === 'buy' && estimatedShares > 0 && (
              <Text style={[styles.estimate, { color: theme.textMuted }]}>
                ≈ {estimatedShares.toFixed(2)} shares {priceNote}. Plus 2% commission.
              </Text>
            )}
            {side === 'sell' && estimatedUSD > 0 && (
              <Text style={[styles.estimate, { color: theme.textMuted }]}>
                ≈ {formatMoney(estimatedUSD)} {priceNote}. Less 2% commission and {Math.round(STOCK_CAPITAL_GAINS_TAX_RATE * 100)}% tax on any gain.
              </Text>
            )}
            {slippageNote && (
              <Text accessibilityRole="alert" style={[styles.estimate, { color: accent.warning }]}>
                {slippageNote}
              </Text>
            )}
            {amountText.trim() !== '' && parseAmount(amountText) === null && (
              <Text accessibilityRole="alert" style={[styles.estimate, { color: accent.dangerText }]}>Enter a complete amount, such as 1,000.50.</Text>
            )}
            {type !== 'market' && (
              <Text style={[styles.estimate, { color: theme.textSecondary }]}>
                Checked each week. {side === 'buy' ? `$${availableCash.toLocaleString('en-US', { maximumFractionDigits: 2 })} cash available after existing orders.` : `${availableUnits.toLocaleString('en-US', { maximumFractionDigits: 8 })} units available after existing orders.`}
              </Text>
            )}
            {amount > 0 && !valid && (
              <Text accessibilityRole="alert" style={[styles.estimate, { color: accent.dangerText }]}>
                Check the amount, available funds or units, and a valid trigger price. Buys require 2% commission.
              </Text>
            )}
          </ScrollView>

          {/* The ONE primary of the sheet (S3 A5): the global accent fill.
              Buy/Sell and the order type above are neutral segments. */}
          <Button
            testID="stock-trade-execute"
            label={`${type === 'market' ? 'Execute' : 'Place'} ${side === 'buy' ? 'Buy' : 'Sell'}`}
            emphasis="primary"
            size="lg"
            fullWidth
            disabled={!valid}
            onPress={() => {
              if (!valid || !symbol) return;
              onSubmit({
                side,
                type,
                amount,
                limitPrice: type === 'limit' ? limit : undefined,
                stopPrice: type === 'stop' ? stop : undefined,
              });
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Neutral segmented row (the `SegmentedControl` look: inset track, raised
 * neutral active pill, white active label). No colour per option: Buy is not
 * green and Sell is not red - the Execute label says which side is armed.
 * Kept local rather than `SegmentedControl` because the sheet also renders
 * outside a game provider (isolated tests), and that control reads the theme
 * from the store.
 */
function SegRow({
  theme,
  options,
  value,
  onChange,
}: {
  theme: ReturnType<typeof getThemeColors>;
  options: { key: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={[styles.segRow, { backgroundColor: theme.surfaceInset, borderColor: theme.border }]}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [styles.seg, active && { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Text style={[styles.segText, { color: active ? theme.text : theme.textSecondary }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Field({ theme, label, children }: { theme: ReturnType<typeof getThemeColors>; label: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{label}</Text>
      <View style={[styles.fieldRow, { borderColor: theme.border }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: responsiveSpacing.lg },
  backdropTouch: { ...StyleSheet.absoluteFillObject },
  sheet: { borderRadius: responsiveBorderRadius['2xl'], borderWidth: 1, padding: responsiveSpacing.lg, gap: responsiveSpacing.md, maxHeight: '90%' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  subtitle: { fontSize: responsiveFontSize.sm },
  segRow: { flexDirection: 'row', gap: scale(2), padding: scale(2), borderRadius: responsiveBorderRadius.lg, borderWidth: 1 },
  seg: { minHeight: scale(44), justifyContent: 'center', flex: 1, paddingVertical: responsiveSpacing.sm, borderRadius: responsiveBorderRadius.md, borderWidth: 1, borderColor: 'transparent', alignItems: 'center' },
  segText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  fieldLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600', marginBottom: responsiveSpacing.xs },
  fieldRow: { borderWidth: 1, borderRadius: responsiveBorderRadius.lg, paddingHorizontal: responsiveSpacing.md },
  estimate: { fontSize: responsiveFontSize.xs, fontStyle: 'italic' },
});
