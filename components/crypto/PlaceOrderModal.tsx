import AmountSlider from '@/components/ui/AmountSlider';
import { parseAmount } from '@/utils/parseAmount';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import React, { useState, useEffect, useMemo, useCallback, useContext, useSyncExternalStore } from 'react';
import { View, Text, Modal, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { formatMoney } from '@/utils/moneyFormatting';
import { CAPITAL_GAINS_TAX_RATE } from '@/lib/economy/taxLedger';
import { X } from 'lucide-react-native';
import { Crypto, CryptoOrderSide, CryptoOrderType, CryptoRegime } from '@/contexts/game/types';
import { marketFillPrice, askPrice, bidPrice } from '@/lib/crypto/orderBook';
import { priorWeekVolume } from '@/lib/markets/orderBook';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  coin: Crypto | null;
  /** Player's cash available for buys. */
  cash: number;
  /** Commitments already checked by the canonical pending-order action. */
  reservedCash?: number;
  reservedUnits?: number;
  darkMode: boolean;
  onClose: () => void;
  onSubmit: (input: {
    side: CryptoOrderSide;
    type: CryptoOrderType;
    amount: number;
    limitPrice?: number;
    stopPrice?: number;
  }) => void;
}

function formatPrice(n: number): string {
  if (!isFinite(n) || n <= 0) return '-';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

/**
 * This coin's regime (it sets the spread) and the notional already traded in it
 * this game week (ECO-2), read from the game store when there is one, so the
 * quote prices the order the way `executeMarketOrder` will. Outside a provider
 * (isolated render tests) it is the stable regime and no volume.
 */
function useStoreValue<T extends string | number>(read: (store: GameStore) => T, fallback: T): T {
  const store = useContext(GameStoreContext);
  const subscribe = useCallback((cb: () => void) => (store ? store.subscribe(cb) : () => {}), [store]);
  const get = useCallback((): T => (store ? read(store) : fallback), [store, read, fallback]);
  return useSyncExternalStore(subscribe, get, get);
}

function useCoinBook(coinId: string | null): { regime: CryptoRegime; weekVolume: number } {
  const readRegime = useCallback(
    (store: GameStore): CryptoRegime =>
      (coinId && store.getSnapshot().cryptoMarket?.coinMarkets?.[coinId]?.regime) || 'stable',
    [coinId],
  );
  const readVolume = useCallback((store: GameStore): number => {
    if (!coinId) return 0;
    const s = store.getSnapshot();
    return priorWeekVolume(s.cryptoMarket?.weekVolume, coinId, s.weeksLived);
  }, [coinId]);
  return { regime: useStoreValue<CryptoRegime>(readRegime, 'stable'), weekVolume: useStoreValue<number>(readVolume, 0) };
}

/**
 * LATE-3: what a MARKET order actually fills at, by the same `marketFillPrice`
 * the action uses (regime spread + slippage on the week's volume), and the
 * dollars lost to slippage beyond the spread. The confirm used to show
 * "at mid, excludes spread + slippage" while a large buy lost most of its value.
 */
export function quoteCryptoMarketOrder(
  side: CryptoOrderSide,
  amount: number,
  midPrice: number,
  regime: CryptoRegime,
  priorVolumeUSD: number,
): { fillPrice: number; coins: number; proceedsUSD: number; slippageUSD: number } | null {
  if (!(amount > 0) || !(midPrice > 0) || !isFinite(amount) || !isFinite(midPrice)) return null;
  const notional = side === 'buy' ? amount : amount * midPrice;
  const fillPrice = marketFillPrice(midPrice, side, notional, regime, priorVolumeUSD);
  if (!(fillPrice > 0) || !isFinite(fillPrice)) return null;
  if (side === 'buy') {
    const coins = amount / fillPrice;
    return { fillPrice, coins, proceedsUSD: 0, slippageUSD: Math.max(0, amount - coins * askPrice(midPrice, regime)) };
  }
  const proceedsUSD = amount * fillPrice;
  return { fillPrice, coins: amount, proceedsUSD, slippageUSD: Math.max(0, amount * bidPrice(midPrice, regime) - proceedsUSD) };
}

export default function PlaceOrderModal({ visible, coin, cash, reservedCash = 0, reservedUnits = 0, darkMode, onClose, onSubmit }: Props) {
  const theme = getThemeColors(darkMode);
  const reducedMotion = useReducedMotion();
  const [side, setSide] = useState<CryptoOrderSide>('buy');
  const [type, setType] = useState<CryptoOrderType>('market');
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
  const limitPrice = parseAmount(limitText) ?? 0;
  const stopPrice = parseAmount(stopText) ?? 0;
  const owned = coin?.owned ?? 0;
  const midPrice = coin?.price ?? 0;

  const availableCash = Math.max(0, cash - (type === 'market' ? 0 : reservedCash));
  const availableUnits = Math.max(0, owned - (type === 'market' ? 0 : reservedUnits));

  const valid = useMemo(() => {
    if (!coin || amount <= 0) return false;
    if (side === 'buy' && amount * (type === 'market' ? 1 : 1.01) > availableCash) return false;
    if (side === 'sell' && amount > availableUnits) return false;
    if (type === 'limit' && limitPrice <= 0) return false;
    if (type === 'stop' && stopPrice <= 0) return false;
    return true;
  }, [coin, amount, availableCash, availableUnits, side, type, limitPrice, stopPrice]);

  const amountUnit = side === 'buy' ? 'USD' : coin?.symbol ?? '';
  const book = useCoinBook(coin?.id ?? null);
  // Market orders fill now, at the real price. Limit/stop fill in a later
  // week at a price not known yet, so they keep the mid estimate.
  const quote = type === 'market' ? quoteCryptoMarketOrder(side, amount, midPrice, book.regime, book.weekVolume) : null;
  const estimatedCoins = side === 'buy' ? (quote ? quote.coins : midPrice > 0 ? amount / midPrice : 0) : 0;
  const estimatedUSD = side === 'sell' ? (quote ? quote.proceedsUSD : midPrice > 0 ? amount * midPrice : 0) : 0;
  const priceNote = quote ? `at about ${formatPrice(quote.fillPrice)} each, after spread and slippage` : 'at mid (excludes spread and slippage)';
  const orderUSD = side === 'buy' ? amount : amount * midPrice;
  const slippageNote = quote && quote.slippageUSD >= 1 && quote.slippageUSD >= orderUSD * 0.001
    ? `Large order: about ${formatMoney(quote.slippageUSD)} is lost to slippage. Smaller orders, other coins or next week cost less.`
    : null;

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable /* press-exempt: backdrop dismiss */
          style={styles.backdropTouch}
          onPress={onClose}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.text }]}>
              Trade {coin?.symbol ?? ''}
            </Text>
            <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: responsiveSpacing.md }}>
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              Mid {formatPrice(midPrice)} · You own {owned.toFixed(4)} {coin?.symbol} · Cash {formatMoney(cash)}
            </Text>

            <SegRow
              theme={theme}
              options={[
                { key: 'buy', label: 'Buy', color: accent.success },
                { key: 'sell', label: 'Sell', color: accent.danger },
              ]}
              value={side}
              onChange={(v) => setSide(v as CryptoOrderSide)}
            />

            <SegRow
              theme={theme}
              options={[
                { key: 'market', label: 'Market' },
                { key: 'limit', label: 'Limit' },
                { key: 'stop', label: 'Stop' },
              ]}
              value={type}
              onChange={(v) => setType(v as CryptoOrderType)}
            />

            <Field theme={theme} label={`Amount (${amountUnit})`}>
              <AmountSlider value={amountText} onChangeText={setAmountText} accessibilityLabel={side === 'buy' ? 'Trade amount in dollars' : 'Units to sell'} maxAmount={side === 'buy' ? Math.floor(availableCash / (type === 'market' ? 1 : 1.01) * 100) / 100 : availableUnits} unit={side === 'buy' ? '$' : ''} precision={side === 'buy' ? 2 : 8} darkMode={darkMode} />
            </Field>

            {type === 'limit' && (
              <Field theme={theme} label="Limit price (USD)">
                <AmountSlider value={limitText} onChangeText={setLimitText} accessibilityLabel="Limit price in dollars" initialRange={Math.max(midPrice * 2, 1)} precision={8} darkMode={darkMode} />
              </Field>
            )}

            {type === 'stop' && (
              <Field theme={theme} label="Stop price (USD)">
                <AmountSlider value={stopText} onChangeText={setStopText} accessibilityLabel="Stop price in dollars" initialRange={Math.max(midPrice * 2, 1)} precision={8} darkMode={darkMode} />
              </Field>
            )}

            {side === 'buy' && estimatedCoins > 0 && (
              <Text style={[styles.estimate, { color: theme.textMuted }]}>
                ≈ {estimatedCoins.toFixed(6)} {coin?.symbol} {priceNote}
              </Text>
            )}
            {side === 'sell' && estimatedUSD > 0 && (
              <Text style={[styles.estimate, { color: theme.textMuted }]}>
                ≈ {formatPrice(estimatedUSD)} {priceNote}. Less up to {Math.round(CAPITAL_GAINS_TAX_RATE * 100)}% tax on any gain.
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
                Check the amount, available funds or units, and a valid trigger price. Pending buys require a 1% cash buffer.
              </Text>
            )}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${type === 'market' ? 'Execute' : 'Place'} ${side === 'buy' ? 'Buy' : 'Sell'}`}
            accessibilityState={{ disabled: !valid }}
            disabled={!valid}
            onPress={() => {
              if (!valid || !coin) return;
              onSubmit({
                side,
                type,
                amount,
                limitPrice: type === 'limit' ? limitPrice : undefined,
                stopPrice: type === 'stop' ? stopPrice : undefined,
              });
            }}
            style={({ pressed }) => [
              styles.confirm,
              {
                backgroundColor: valid ? (side === 'buy' ? accent.success : accent.danger) : theme.border,
              },
              pressed && { opacity: PRESSED_OPACITY },
            ]}
          >
            <Text style={styles.confirmText}>
              {type === 'market' ? 'Execute' : 'Place'} {side === 'buy' ? 'Buy' : 'Sell'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SegRow({
  theme,
  options,
  value,
  onChange,
}: {
  theme: ReturnType<typeof getThemeColors>;
  options: { key: string; label: string; color?: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.segRow}>
      {options.map((o) => {
        const active = o.key === value;
        const activeColor = o.color ?? accent.info;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [
              styles.seg,
              {
                borderColor: active ? activeColor : theme.border,
                backgroundColor: active ? activeColor : theme.surfaceElevated,
              },
              pressed && { opacity: PRESSED_OPACITY },
            ]}
          >
            <Text style={[styles.segText, { color: active ? 'white' : theme.text }]}>
              {o.label}
            </Text>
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
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    padding: responsiveSpacing.lg,
  },
  backdropTouch: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.md,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
  },
  subtitle: {
    fontSize: responsiveFontSize.sm,
  },
  segRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.xs,
  },
  seg: {
    minHeight: scale(44),
    justifyContent: 'center',
    flex: 1,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  segText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: typography.weight.bold,
  },
  fieldLabel: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    marginBottom: responsiveSpacing.xs,
  },
  fieldRow: {
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    paddingHorizontal: responsiveSpacing.md,
  },
  input: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
    paddingVertical: responsiveSpacing.md,
  },
  estimate: {
    fontSize: responsiveFontSize.xs,
    fontStyle: 'italic',
  },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  confirmText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
});
