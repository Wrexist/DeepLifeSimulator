/**
 * CareerLadderStrip - the ladder the player is climbing (Immersive 2 IM4-06).
 *
 * A horizontal step chart of the held career's rungs: bar height is the
 * rung's weekly pay (as payroll pays it), the held rung is lit with the
 * accent, rungs already climbed are solid neutral, rungs ahead are outlines.
 * Under it: the held rung in words, then one muted line with the next rung's
 * pay and what it takes (or "Top of the ladder"). Read-only; the promotion
 * itself stays on the lead card's button.
 *
 * No motion: the strip is a level, not a change. Numbers are in the text
 * lines, which wrap and never truncate.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { accent, withAlpha } from '@/lib/config/theme';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/utils/moneyFormatting';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import type { CareerLadderView } from '@/lib/work/careerLadder';

export interface CareerLadderStripProps {
  ladder: CareerLadderView;
  testID?: string;
}

const STRIP_HEIGHT = 56;
const MIN_BAR_SHARE = 0.12;

/** Bar height share for a rung, 0.12-1 of the strip. Pure. */
export function rungHeightShare(pay: number, maxPay: number): number {
  if (!(maxPay > 0) || !(pay > 0)) return MIN_BAR_SHARE;
  return Math.max(MIN_BAR_SHARE, Math.min(1, pay / maxPay));
}

export default function CareerLadderStrip({ ladder, testID }: CareerLadderStripProps) {
  const { theme } = useTheme();
  const maxPay = ladder.rungs.reduce((m, r) => Math.max(m, r.weeklyPay), 0);
  const held = ladder.rungs[ladder.heldIndex];
  const total = ladder.rungs.length;
  const summary = ladder.rungs
    .map((r) => `${r.name} ${formatMoney(r.weeklyPay)} a week${r.held ? ', you are here' : ''}`)
    .join('. ');

  return (
    <View style={styles.root} testID={testID}>
      <Text style={[styles.title, { color: theme.text }]}>Your ladder</Text>
      <View
        style={[styles.strip, { height: scale(STRIP_HEIGHT) }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Career ladder, ${total} levels. ${summary}.`}
      >
        {ladder.rungs.map((r) => {
          const h = scale(STRIP_HEIGHT) * rungHeightShare(r.weeklyPay, maxPay);
          const fill = r.held ? accent.brand : r.reached ? withAlpha(theme.textMuted, 0.55) : 'transparent';
          const border = r.held ? accent.brand : withAlpha(theme.textMuted, 0.55);
          return (
            <View
              key={r.index}
              testID={testID ? `${testID}-rung-${r.index}` : undefined}
              style={[styles.bar, { height: h, backgroundColor: fill, borderColor: border }]}
            />
          );
        })}
      </View>
      <Text style={[styles.held, { color: theme.text }]} testID={testID ? `${testID}-held` : undefined}>
        {`Level ${ladder.heldIndex + 1} of ${total}: ${held.name}, ${formatMoney(held.weeklyPay)}/wk`}
      </Text>
      <Text style={[styles.next, { color: theme.textSecondary }]} testID={testID ? `${testID}-next` : undefined}>
        {ladder.nextLine}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: responsiveSpacing.xs,
  },
  title: {
    fontSize: fontScale(15),
    fontWeight: '600',
    marginBottom: responsiveSpacing.xs,
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: scale(4),
  },
  bar: {
    flex: 1,
    borderWidth: 1,
    borderRadius: scale(3),
  },
  held: {
    fontSize: fontScale(14),
    fontWeight: '600',
    marginTop: responsiveSpacing.xs,
  },
  next: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
  },
});
