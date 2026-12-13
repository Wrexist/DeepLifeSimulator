/**
 * ClaimableBadge - a small static count badge for waiting rewards. Position it
 * inside a `position: relative` parent (default for RN View).
 *
 * It used to scale 1.0 -> 1.18 in a loop while rewards waited (launcher icons,
 * Profile, the prestige shop). The owner's design rules ban decorative pulse,
 * so the count alone carries the signal now (swarm 3 PERF-3).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { scale, fontScale } from '@/utils/scaling';
import { accent, colors, typography } from '@/lib/config/theme';
import { textCaps } from '@/lib/config/hierarchy';

export function ClaimableBadge({ count }: { count: number }): React.ReactElement | null {
  if (count <= 0) return null;

  return (
    <View style={styles.badge}>
      <Text style={styles.text} maxFontSizeMultiplier={textCaps.chrome}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: scale(6),
    right: scale(6),
    minWidth: scale(20),
    height: scale(20),
    paddingHorizontal: scale(5),
    borderRadius: scale(10),
    backgroundColor: accent.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: colors.palette.white, fontSize: fontScale(11), fontWeight: typography.weight.bold },
});
