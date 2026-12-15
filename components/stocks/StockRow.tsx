import { uiPalette , getThemeColors, accent, colors } from '@/lib/config/theme';
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import TrendChart, { type TrendPoint } from '@/components/ui/TrendChart';
import { ChevronRight, Star } from 'lucide-react-native';
import { Sector, sectorForSymbol } from '@/lib/stocks/sectors';
import { fontScale, responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';

import { getGlassCard } from '@/utils/glassmorphismStyles';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';

interface Props {
  symbol: string;
  price: number;
  /** Optional change for the week (decimal, e.g. 0.025 = +2.5%). */
  changePct?: number;
  /** Optional player holding details. */
  shares?: number;
  averagePrice?: number;
  dividendYield?: number;
  sectorState?: 'strong' | 'neutral' | 'weak';
  darkMode: boolean;
  onPress?: () => void;
  /** Render as a hairline-separated row inside a grouped list card (no own card/shadow). */
  grouped?: boolean;
  /** Suppress the bottom hairline when this is the last row of a group. */
  isLast?: boolean;
  /** Whether this symbol is on the player's watchlist (drives the star fill). */
  watched?: boolean;
  /** When provided, renders a tappable star toggle (add/remove from watchlist). */
  onToggleWatch?: () => void;
  /** Recorded weekly prices (v61 history); the trend draws only with 2+. */
  history?: readonly TrendPoint[];
}

/** Sector identity colors - reused by the app's sector board + allocation bar. */
export const SECTOR_COLOR: Record<Sector, string> = {
  tech: accent.info,
  finance: accent.success,
  healthcare: accent.purple,
  consumer: accent.warning,
  industrial: uiPalette.muted,
  energy: colors.palette.warningLight,
};

export const SECTOR_LABEL: Record<Sector, string> = {
  tech: 'Tech',
  finance: 'Finance',
  healthcare: 'Health',
  consumer: 'Consumer',
  industrial: 'Industrial',
  energy: 'Energy',
};

const STATE_SUFFIX: Record<string, string> = {
  strong: '↑ Strong',
  weak: '↓ Weak',
  neutral: '',
};

/**
 * Per-share PRICE, not a money amount: cents matter below $1k, so this is
 * deliberately not `formatMoney` (which floors and abbreviates). Same shape as
 * `formatPrice` in components/mobile/StocksApp.tsx.
 */
function formatPrice(n: number): string {
  if (!isFinite(n)) return '$0';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `$${n.toFixed(2)}`;
}

/**
 * The row's trend: the shared `TrendChart` over the symbol's RECORDED weekly
 * prices (save v61 `history.stocks`). There used to be a seeded "illustrative"
 * curve here, a picture of prices that never happened; a symbol with fewer
 * than two recorded weeks now draws nothing, and the slot keeps its width so
 * the columns stay aligned.
 */
export function RowTrend({ history, color, darkMode }: { history?: readonly TrendPoint[]; color: string; darkMode: boolean }) {
  return (
    <View style={{ width: scale(44), height: scale(26) }} testID="stock-row-trend" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TrendChart
        points={history ?? []}
        label="Price"
        width={scale(44)}
        height={scale(26)}
        color={color}
        darkMode={darkMode}
        showReadout={false}
        emptyText={null}
      />
    </View>
  );
}

/** Signed per-share price change: "+$1.23" / "-$0.50" / "$0.00" (cents matter). */
export function formatPriceChange(n: number): string {
  if (!isFinite(n) || Math.abs(n) < 0.005) return '$0.00';
  return `${n > 0 ? '+' : '-'}${formatPrice(Math.abs(n))}`;
}

/**
 * Apple-style signed change pill: filled green/red with white text, neutral
 * grey at exactly 0. Renders nothing when there is no change to show (no
 * prior price yet): a bare "-" pill is noise (VIS2-25), and every caller wants
 * that rule. `label` overrides the percent text (the row's price-change mode);
 * the colour always follows the sign of `changePct`.
 */
export function ChangeChip({
  changePct,
  darkMode,
  size = 'sm',
  label: labelOverride,
}: {
  changePct?: number;
  darkMode: boolean;
  size?: 'sm' | 'md';
  label?: string;
}) {
  const theme = getThemeColors(darkMode);
  const has = changePct != null && isFinite(changePct);
  if (!has) return null;
  const up = (changePct ?? 0) > 0;
  const down = (changePct ?? 0) < 0;
  const bg = up ? accent.success : down ? accent.danger : theme.surfaceElevated;
  const fg = up || down ? uiPalette.white : theme.textMuted;
  const label = labelOverride ?? `${up ? '+' : ''}${((changePct as number) * 100).toFixed(2)}%`;
  return (
    <View style={[size === 'md' ? styles.changeChipMd : styles.changeChipSm, { backgroundColor: bg }]}>
      <Text style={[size === 'md' ? styles.changeTextMd : styles.changeTextSm, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/**
 * What the row's pill shows. Apple Stocks cycles percent / price change /
 * market cap on tap; this game has no market cap, so the cycle is the two
 * values the row actually has. Local UI state only.
 */
export type PillMode = 'pct' | 'price';

export default function StockRow({
  symbol,
  price,
  changePct,
  shares,
  averagePrice,
  dividendYield,
  sectorState,
  darkMode,
  onPress,
  grouped,
  isLast,
  watched,
  onToggleWatch,
  history,
}: Props) {
  const theme = getThemeColors(darkMode);
  const [pillMode, setPillMode] = useState<PillMode>('pct');
  const sector = sectorForSymbol(symbol);
  const owned = (shares ?? 0) > 0;
  const up = (changePct ?? 0) > 0;
  const down = (changePct ?? 0) < 0;
  // Apple Stocks: a line that did not move is grey, never the brand blue (a
  // fresh market used to be a wall of blue lines, and blue reads as "up").
  const sparkColor = up ? accent.success : down ? accent.danger : theme.textMuted;
  const pnlPct = owned && (averagePrice ?? 0) > 0 ? (price - (averagePrice as number)) / (averagePrice as number) : null;
  const hasChange = changePct != null && isFinite(changePct);
  const prevClose = hasChange && (changePct as number) > -1 ? price / (1 + (changePct as number)) : null;
  const stateSuffix = sectorState && sectorState !== 'neutral' ? ` · ${STATE_SUFFIX[sectorState]}` : '';
  // The pill cycles only when there is a second value to show.
  const canCycle = prevClose != null;
  const pillLabel = pillMode === 'price' && prevClose != null ? formatPriceChange(price - prevClose) : undefined;

  // APP-5: an owned row used to carry sector, shares, avg AND P/L on one
  // clipped line, with the share PRICE on the right and the position's value
  // nowhere. The value is the number a holder wants, so it takes the right
  // column; the price moves into the meta ("9,108.87 sh at $130.27"), and avg
  // cost and P/L get their own line that wraps rather than clips.
  const positionValue = owned ? (shares as number) * price : 0;
  const sharesLabel = (shares ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const a11yLabel =
    `${symbol}, ${formatPrice(price)}` +
    (changePct != null && isFinite(changePct)
      ? `, ${up ? 'up' : down ? 'down' : 'flat'} ${(Math.abs(changePct) * 100).toFixed(2)} percent this week`
      : '') +
    (owned
      ? `, you own ${sharesLabel} shares worth ${formatMoney(positionValue)}` +
        ((averagePrice ?? 0) > 0 ? `, average cost ${formatPrice(averagePrice as number)}` : '') +
        (pnlPct != null ? `, ${pnlPct >= 0 ? 'up' : 'down'} ${Math.abs(pnlPct * 100).toFixed(1)} percent overall` : '')
      : '') + ', illustrative trend chart';

  // Second line, Apple Stocks style: one muted line, the sector first
  // ("Tech · 0.60% yield"). VIS2-33: the fallback is never the sector again.
  const detail = owned
    ? ` · ${sharesLabel} sh at ${formatPrice(price)}`
    : ` · ${
        dividendYield
          ? `${(dividendYield * 100).toFixed(2)}% yield`
          : prevClose != null
            ? `Prev ${formatPrice(prevClose)}`
            : 'No dividend'
      }`;

  const content = (
    <View style={styles.rowContent}>
      <View style={styles.leftCol}>
        <View style={styles.symbolRow}>
          {owned && <View style={styles.ownedDot} />}
          <Text style={[styles.symbol, { color: theme.text }]} numberOfLines={1}>
            {symbol}
          </Text>
        </View>
        <Text style={[styles.meta, { color: theme.textMuted }]} numberOfLines={owned ? 2 : 1}>
          {/* Apple Stocks rows are neutral: the sector is muted text, not a
              coloured chip. Only the signed change pill carries colour. */}
          <Text style={[styles.sectorText, { color: theme.textMuted }]}>
            {SECTOR_LABEL[sector]}
            {stateSuffix}
          </Text>
          {detail}
        </Text>
        {owned && ((averagePrice ?? 0) > 0 || pnlPct != null) && (
          <Text style={[styles.meta, { color: theme.textMuted }]} testID={`stock-pnl-${symbol}`}>
            {(averagePrice ?? 0) > 0 ? `avg ${formatPrice(averagePrice as number)}` : ''}
            {pnlPct != null && (
              <Text style={[styles.metaPnl, { color: theme.textMuted }]}>
                {(averagePrice ?? 0) > 0 ? ' · ' : ''}P/L {pnlPct >= 0 ? '+' : ''}
                {(pnlPct * 100).toFixed(1)}%
              </Text>
            )}
          </Text>
        )}
      </View>

      <RowTrend history={history} color={sparkColor} darkMode={darkMode} />

      <View style={styles.rightCol}>
        <Text style={[styles.price, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {owned ? formatMoney(positionValue) : formatPrice(price)}
        </Text>
        {/* VIS2-25: no prior price yet means no change to show. A bare "-"
            pill on every row of a fresh market was noise. */}
        {hasChange ? (
          canCycle ? (
            <Pressable style={({ pressed }) => [pressed && { opacity: PRESSED_OPACITY }]}
              testID={`stock-pill-${symbol}`}
              onPress={() => setPillMode((m) => (m === 'pct' ? 'price' : 'pct'))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={pillMode === 'pct' ? 'Show price change' : 'Show percent change'}
            >
              <ChangeChip changePct={changePct} darkMode={darkMode} label={pillLabel} />
            </Pressable>
          ) : (
            <ChangeChip changePct={changePct} darkMode={darkMode} />
          )
        ) : null}
      </View>

      {onToggleWatch && (
        <Pressable
          onPress={onToggleWatch}
          hitSlop={8}
          style={({ pressed }) => [styles.starBtn, pressed && { opacity: PRESSED_OPACITY }]}
          accessibilityRole="button"
          accessibilityState={{ selected: !!watched }}
          accessibilityLabel={watched ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
        >
          <Star size={scale(16)} color={watched ? accent.warning : theme.textMuted} fill={watched ? accent.warning : 'transparent'} />
        </Pressable>
      )}

      {onPress && <ChevronRight size={scale(15)} color={theme.textMuted} />}
    </View>
  );

  if (grouped) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={a11yLabel}
        // Hard Rule #7 removed the sector's side bar; the faint sector tint that
        // replaced it is gone too (immersive Stage 0, S3 A5): Apple Stocks rows
        // are neutral, and the sector is named in muted text beside the ticker.
        //
        // The borderBottom below stays - a neutral `theme.border` hairline row
        // divider is one of the rule's explicit structural exceptions.
        style={({ pressed }) => [
          styles.groupRow,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
          pressed && { opacity: onPress ? 0.7 : 1 },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11yLabel}
      // Hard Rule #7: no side bar. The border is the neutral hairline (S3 A5:
      // rows are neutral; the sector is the muted label beside the ticker).
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.cardOuter, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: onPress ? 0.85 : 1 }]}
    >
      <View style={styles.cardInner}>
        {content}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Grouped list-group row: no card, hairline separators handled by the caller/isLast.
  groupRow: { flexDirection: 'row', alignItems: 'stretch' },
  // Standalone card anatomy: outer carries shadow + radius + neutral border; inner clips.
  cardOuter: { borderRadius: responsiveBorderRadius.xl, borderWidth: 1 },
  cardInner: { flexDirection: 'row', alignItems: 'stretch', borderRadius: responsiveBorderRadius.xl, overflow: 'hidden' },
  // (The scale(3) side bar that lived here is gone - Hard Rule #7, and so are
  // the sector border and row tint that replaced it: both variants are neutral,
  // the sector is the muted label on the second line.)
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  leftCol: { flex: 1, gap: scale(2) },
  symbolRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  ownedDot: { width: scale(6), height: scale(6), borderRadius: scale(3), backgroundColor: colors.palette.primary },
  // Apple Stocks ticker: 17 pt, semibold.
  symbol: { fontSize: fontScale(17), fontWeight: '600', flexShrink: 0 },
  sectorText: { fontSize: responsiveFontSize.xs, fontWeight: '500' },
  meta: { fontSize: responsiveFontSize.xs },
  metaPnl: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  rightCol: { alignItems: 'flex-end', gap: scale(3), minWidth: scale(56) },
  starBtn: { width: scale(32), height: scale(32), alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: fontScale(17), fontWeight: '600', fontVariant: ['tabular-nums'] },
  changeChipSm: {
    paddingHorizontal: responsiveSpacing.xs,
    paddingVertical: 2,
    borderRadius: responsiveBorderRadius.sm,
    minWidth: scale(52),
    alignItems: 'center',
  },
  changeTextSm: { fontSize: responsiveFontSize.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  changeChipMd: {
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(4),
    borderRadius: responsiveBorderRadius.md,
    alignItems: 'center',
  },
  changeTextMd: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
