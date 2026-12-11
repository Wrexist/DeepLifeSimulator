/**
 * SatietyPips - the food list's header line (immersive Stage 6, S2 L2): the
 * week's full-strength meals as three pips and one sentence, "Full strength:
 * 2 of 3 meals left this week". Read from the existing `weeklyFoodPurchases`
 * through `satietyView` (lib/market/possessions.ts), which takes its numbers
 * and its spent-state wording from lib/economy/foodSatiety.ts, so the header
 * cannot disagree with what a meal pays.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, elevation } from '@/lib/config/theme';
import { tier4, textCaps } from '@/lib/config/hierarchy';
import { satietyView } from '@/lib/market/possessions';
import { responsiveSpacing, scale } from '@/utils/scaling';

const PIP = scale(8);

export default function SatietyPips({ eaten }: { eaten: number | undefined }) {
  const view = satietyView(eaten);
  return (
    <View style={styles.row} testID="market-satiety" accessible accessibilityRole="text" accessibilityLabel={view.line}>
      <View style={styles.pips}>
        {Array.from({ length: view.total }, (_, i) => (
          <View
            key={i}
            testID={i < view.left ? 'market-satiety-pip-full' : 'market-satiety-pip-spent'}
            style={[styles.pip, i < view.left ? styles.full : styles.spent]}
          />
        ))}
      </View>
      <Text style={styles.line} maxFontSizeMultiplier={textCaps.body}>{view.line}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm, marginBottom: responsiveSpacing.sm },
  pips: { flexDirection: 'row', gap: responsiveSpacing.xs },
  pip: { width: PIP, height: PIP, borderRadius: PIP / 2, borderWidth: 1 },
  full: { backgroundColor: colors.dark.text, borderColor: colors.dark.text },
  spent: { backgroundColor: elevation.inset.fill, borderColor: colors.dark.border },
  line: { ...tier4, color: colors.dark.textSecondary, flexShrink: 1 },
});
