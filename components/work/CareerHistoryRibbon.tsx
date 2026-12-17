/**
 * CareerHistoryRibbon - "Career so far" (Immersive 2 IM4-06).
 *
 * One segment per `careerHistory` entry, oldest first, width proportional to
 * the weeks worked. The job still open is lit with the accent; past jobs are
 * neutral. Tap a segment (or use its accessibility label) for that job's
 * title, weeks and earnings in the line under the ribbon; the latest job is
 * shown until then. Read-only, no motion.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { accent, withAlpha } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/utils/moneyFormatting';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import type { CareerRibbonSegment } from '@/lib/work/careerLadder';

export interface CareerHistoryRibbonProps {
  segments: CareerRibbonSegment[];
  testID?: string;
}

/** The detail line for one job. Pure. */
export function ribbonDetail(seg: CareerRibbonSegment): string {
  const weeks = `${seg.weeks} ${seg.weeks === 1 ? 'week' : 'weeks'}`;
  return `${seg.title}: ${weeks}, earned ${formatMoney(seg.earnings)}${seg.current ? ' so far' : ''}`;
}

/** Smallest share a segment is drawn at, so a short job stays tappable. */
const MIN_SHARE = 0.08;

export default function CareerHistoryRibbon({ segments, testID }: CareerHistoryRibbonProps) {
  const { theme } = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  if (segments.length === 0) return null;
  const shown = segments.find((s) => s.key === selected) ?? segments[segments.length - 1];

  return (
    <View style={styles.root} testID={testID}>
      <Text style={[styles.title, { color: theme.text }]}>Career so far</Text>
      <View style={styles.ribbon}>
        {segments.map((seg) => {
          const isShown = seg.key === shown.key;
          const fill = seg.current ? accent.brand : withAlpha(theme.textMuted, isShown ? 0.7 : 0.4);
          return (
            <Pressable
              key={seg.key}
              testID={testID ? `${testID}-segment-${seg.key}` : undefined}
              onPress={() => setSelected(seg.key)}
              accessibilityRole="button"
              accessibilityLabel={ribbonDetail(seg)}
              accessibilityState={{ selected: isShown }}
              style={({ pressed }) => [styles.hit, { flexGrow: Math.max(MIN_SHARE, seg.share), flexBasis: 0 }, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <View
                style={[
                  styles.segment,
                  { backgroundColor: fill, borderColor: isShown ? theme.text : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.detail, { color: theme.textSecondary }]} testID={testID ? `${testID}-detail` : undefined}>
        {ribbonDetail(shown)}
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
  },
  ribbon: {
    flexDirection: 'row',
    gap: scale(3),
  },
  hit: {
    minHeight: MIN_TARGET,
    justifyContent: 'center',
  },
  segment: {
    height: scale(14),
    borderRadius: scale(3),
    borderWidth: 1,
  },
  detail: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
  },
});
