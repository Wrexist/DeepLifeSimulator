import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Activity, TrendingUp, TrendingDown, Zap } from 'lucide-react-native';
import { CryptoRegime } from '@/contexts/game/types';
import { responsiveFontSize, scale } from '@/utils/scaling';
import { getThemeColors } from '@/lib/config/theme';

/**
 * One coin's CURRENT regime as a muted line on its detail page
 * ("BTC market: stable · Low volatility. ... Can turn any week."), with its
 * icon. Regimes are per coin, so the line names the coin; the Trade list shows
 * each coin's regime word in its own row instead of one line for all (immersive Stage 7,
 * S3 §B2). It used to be an elevated card with a coloured border, which read
 * as a selected control rather than a piece of information, and borrowed the
 * semantic colours (blue for stable) as decoration.
 *
 * It says nothing about how long the regime will last (ECO-1). The banner
 * used to print the regime's countdown, and since the tick only re-rolled a
 * regime when that countdown ran out, "Bull Run, 6 weeks left" was a
 * guaranteed bull draw next week. The countdown is gone and a regime can now
 * turn in any week (`REGIME_HAZARD_WEEKLY`), which the line still says.
 */
interface Props {
  regime: CryptoRegime;
  /** The coin this regime belongs to. Regimes are per coin, so the line names it. */
  symbol: string;
  darkMode: boolean;
}

const REGIME_META: Record<CryptoRegime, { label: string; icon: React.ComponentType<{ size: number; color: string }>; description: string }> = {
  stable:   { label: 'stable',   icon: Activity,     description: 'Low volatility. Steady price action.' },
  volatile: { label: 'volatile', icon: Zap,          description: 'Wide swings. Spreads widen.' },
  bull:     { label: 'bull run', icon: TrendingUp,   description: 'Positive drift. Up-trend dominant.' },
  bear:     { label: 'bear',     icon: TrendingDown, description: 'Negative drift. Down-trend dominant.' },
};

export default function RegimeBanner({ regime, symbol, darkMode }: Props) {
  const theme = getThemeColors(darkMode);
  const meta = REGIME_META[regime] ?? REGIME_META.stable;
  const Icon = meta.icon;
  return (
    <View
      style={styles.line}
      testID="crypto-regime-line"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${symbol} market: ${meta.label}. ${meta.description} Can turn any week.`}
    >
      <Icon size={scale(13)} color={theme.textMuted} />
      <Text style={[styles.text, { color: theme.textMuted }]} numberOfLines={2}>
        {symbol} market: {meta.label} · {meta.description} Can turn any week.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  text: {
    flexShrink: 1,
    fontSize: responsiveFontSize.xs,
  },
});
