import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import { getThemeColors, accent, withAlpha, colors } from '@/lib/config/theme';

interface Props {
  /** Oldest-first list of price points. */
  history: { weeksLived: number; price: number }[];
  darkMode: boolean;
  height?: number;
  /** Strokes the line in this color; defaults to up/down green/red based on net move. */
  color?: string;
}

/**
 * VIS2-15: below this many points the min/max-normalised bars are just one
 * full-height block next to a 2px sliver (two points) or a few slabs, which
 * read as a broken chart for the first weeks of a life. Show the empty state
 * until there is a shape worth drawing.
 */
export const MIN_SPARKLINE_POINTS = 6;

/**
 * Bar heights as fractions of the drawable height, in history order.
 *
 * The floor sits 10% of the range BELOW the lowest price, so the lowest bar
 * is a visible stub rather than a 2px sliver, and a flat series draws as a
 * half-height band instead of all-max bars. Pure so it can be tested.
 */
export function sparklineHeights(prices: readonly number[]): number[] {
  if (prices.length === 0) return [];
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min;
  if (!isFinite(range) || range <= 0) return prices.map(() => 0.5);
  const floor = min - range * 0.1;
  return prices.map((p) => (p - floor) / (max - floor));
}

/**
 * Minimal sparkline. Lays out points as a sequence of <View> bars on a baseline,
 * preserving aspect across light/dark themes without pulling in a chart library.
 */
export default function PriceChart({ history, darkMode, height = 64, color }: Props) {
  const theme = getThemeColors(darkMode);

  if (history.length < MIN_SPARKLINE_POINTS) {
    return (
      <View style={[styles.empty, { height, backgroundColor: theme.surfaceElevated }]}>
        <Text style={[styles.emptyText, { color: theme.textMuted }]}>Not enough history yet</Text>
      </View>
    );
  }

  const prices = history.map((h) => h.price);
  const heights = sparklineHeights(prices);
  const first = prices[0];
  const last = prices[prices.length - 1];
  const up = last >= first;
  const strokeColor = color ?? (up ? accent.success : accent.danger);
  const trackColor = up ? withAlpha(colors.palette.success, 0.08) : withAlpha(colors.palette.danger, 0.08);

  return (
    <View style={[styles.wrap, { height, backgroundColor: trackColor }]}>
      {history.map((h, i) => {
        const colHeight = Math.max(2, (heights[i] ?? 0) * (height - 4));
        return (
          <View
            key={i}
            style={[
              styles.col,
              {
                height: colHeight,
                backgroundColor: strokeColor,
                opacity: 0.5 + 0.5 * (i / history.length),
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 2,
    paddingVertical: 2,
    borderRadius: responsiveBorderRadius.md,
    gap: 1,
    overflow: 'hidden',
  },
  col: {
    flex: 1,
    minWidth: 1,
    borderRadius: responsiveBorderRadius.xs,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: responsiveBorderRadius.md,
    padding: responsiveSpacing.sm,
  },
  emptyText: {
    fontSize: responsiveFontSize.xs,
  },
});
