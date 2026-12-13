/**
 * CoinRow - one market row, Coinbase DNA (immersive Stage 7, S3 §B2).
 *
 *   [coin glyph]  Name            [sparkline]   $price
 *                 BTC · holdings                [+1.20%]
 *
 * The glyph is the one baked studio-night coin (`studioNightArt.coin`) at
 * 32 pt for every symbol: the ticker beside it is what tells BTC from ETH. It
 * replaced a blue letter disc that was identical on every row and borrowed
 * the regime's semantic colour (blue "stable") as decoration.
 *
 * The row draws no card of its own: it sits on the grouped list's normal card
 * surface (the caller's `DepthCard`), with a hairline divider between rows,
 * instead of the heavier `surfaceElevated` fill it used to carry.
 *
 * Colour means direction only: the sparkline and the signed pill are green
 * up, red down (`dangerText` for the text, never `accent.danger` on a card)
 * and muted when the price did not move.
 */
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent, Pressable } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { CoinMarket, Crypto } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { getThemeColors, accent, withAlpha } from '@/lib/config/theme';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';

interface Props {
  coin: Crypto;
  market?: CoinMarket;
  darkMode: boolean;
  onPress?: () => void;
  /** Show the held amount under the name. */
  showHoldings?: boolean;
  /**
   * `holding` (the Portfolio's Holdings list): the right column is what the
   * position is WORTH and the price moves into the meta line. The market row
   * kept the price on the right and pushed the value onto the end of a
   * one-line meta, where it truncated ("65.493 · $2,…", acceptance §4).
   */
  variant?: 'market' | 'holding';
  /** Hairline under the row (every row of a grouped list but the last). */
  divider?: boolean;
}

/** The regime word a row shows next to its ticker. */
const REGIME_WORD: Record<string, string> = { stable: 'stable', volatile: 'volatile', bull: 'bull run', bear: 'bear' };

/** The glyph is 32 pt (S3 §B2). */
export const COIN_GLYPH_SIZE = 32;

function formatPrice(n: number): string {
  if (!isFinite(n) || n <= 0) return '-';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function formatCoin(n: number): string {
  if (!isFinite(n)) return '0';
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(3);
  return n.toFixed(6);
}

/** Direction of a move: the one thing the row's colour says. */
export function moveDirection(change: number): 'up' | 'down' | 'flat' {
  if (!isFinite(change) || change === 0) return 'flat';
  return change > 0 ? 'up' : 'down';
}

/** Net direction of a price history (first vs last point). */
export function historyDirection(history: readonly { price: number }[]): 'up' | 'down' | 'flat' {
  const prices = history.map((p) => p.price).filter((n) => isFinite(n));
  if (prices.length < 2) return 'flat';
  return moveDirection(prices[prices.length - 1] - prices[0]);
}

/** A thin line sparkline over REAL history; a flat or short history draws a muted baseline. */
function RowSparkline({ history, color }: { history: readonly { price: number }[]; color: string }) {
  const [w, setW] = useState(0);
  const h = scale(28);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - w) > 1) setW(next);
  };
  const prices = history.map((p) => p.price).filter((n) => isFinite(n));
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const pad = 2;
  let points = '';
  if (w > 0) {
    if (prices.length < 2 || max === min) {
      const y = (h / 2).toFixed(1);
      points = `${pad},${y} ${(w - pad).toFixed(1)},${y}`;
    } else {
      const n = prices.length;
      points = prices
        .map((p, i) => {
          const x = pad + (i / (n - 1)) * (w - pad * 2);
          const y = pad + (1 - (p - min) / (max - min)) * (h - pad * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    }
  }
  return (
    <View onLayout={onLayout} style={[styles.spark, { height: h }]} testID="coin-row-sparkline" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {w > 0 ? (
        <Svg width={w} height={h}>
          <Polyline points={points} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
}

export default function CoinRow({ coin, market, darkMode, onPress, showHoldings, divider, variant = 'market' }: Props) {
  const theme = getThemeColors(darkMode);
  const change = coin.changePercent ?? 0;
  const dir = moveDirection(change);
  // Text colour for the signed pill (AA on a card) and the line colour for the
  // sparkline; both muted when nothing moved.
  const pillText = dir === 'up' ? accent.success : dir === 'down' ? accent.dangerText : theme.textMuted;
  const pillFill = dir === 'up' ? withAlpha(accent.success, 0.14) : dir === 'down' ? withAlpha(accent.danger, 0.14) : theme.surfaceElevated;
  const history = market?.priceHistory ?? [];
  const sparkDir = historyDirection(history);
  const sparkColor = sparkDir === 'up' ? accent.success : sparkDir === 'down' ? accent.danger : theme.textMuted;
  const held = showHoldings && coin.owned > 0;
  const signed = `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
  const asHolding = variant === 'holding' && coin.owned > 0;
  const heldValue = coin.owned * coin.price;
  const rightValue = asHolding ? formatMoney(heldValue) : formatPrice(coin.price);
  // The meta may take two lines: it is information, not decoration, and a
  // number cut to "$2,…" is worse than a second line.
  const meta = asHolding
    ? ` · ${formatCoin(coin.owned)} at ${formatPrice(coin.price)}`
    : held
      ? ` · ${formatCoin(coin.owned)} · ${formatPrice(heldValue)}`
      : '';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${coin.name}, ${coin.symbol}, ${formatPrice(coin.price)}, ${signed} this week${held ? `, holding ${formatCoin(coin.owned)}` : ''}${asHolding ? `, worth ${formatMoney(heldValue)}` : ''}`}
      testID={`coin-row-${coin.id}`}
      style={({ pressed }) => [styles.row, divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
    >
      <Image
        source={studioNightArt.coin.base}
        style={styles.glyph}
        resizeMode="contain"
        testID={`coin-row-${coin.id}-glyph`}
      />
      <View style={styles.nameCol}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {coin.name}
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2} testID={`coin-row-${coin.id}-meta`}>
          {coin.symbol}
          {/* Each coin has its own regime; the row names it, muted. */}
          {market?.regime ? ` · ${REGIME_WORD[market.regime] ?? market.regime}` : ''}
          {meta}
        </Text>
      </View>
      <RowSparkline history={history} color={sparkColor} />
      <View style={styles.priceCol}>
        <Text style={[styles.price, { color: theme.text }]} numberOfLines={1} testID={`coin-row-${coin.id}-right`}>
          {rightValue}
        </Text>
        <View style={[styles.pill, { backgroundColor: pillFill }]} testID={`coin-row-${coin.id}-pill`}>
          <Text style={[styles.pillText, { color: pillText }]}>{signed}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Divider: a structural row separator (Hard Rule #7 exception).
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    minHeight: scale(56),
  },
  glyph: {
    width: scale(COIN_GLYPH_SIZE),
    height: scale(COIN_GLYPH_SIZE),
  },
  nameCol: { flex: 1, minWidth: 0 },
  name: {
    fontSize: responsiveFontSize.md,
    fontWeight: '600',
  },
  sub: {
    fontSize: responsiveFontSize.xs,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  spark: { width: scale(56) },
  priceCol: { alignItems: 'flex-end', minWidth: scale(76) },
  price: {
    fontSize: responsiveFontSize.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pill: {
    marginTop: 4,
    paddingHorizontal: scale(6),
    paddingVertical: 2,
    borderRadius: responsiveBorderRadius.full,
  },
  pillText: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
