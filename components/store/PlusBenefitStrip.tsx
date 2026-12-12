/**
 * PlusBenefitStrip - the paywall's three benefit numbers in a row, divided by
 * hairlines (StatStrip's layout), each a number in UI number type with the
 * benefit's title under it (immersive Stage 9, S2 G2).
 *
 * Not `StatStrip` itself: its label colour follows the app theme, and the
 * paywall is a fixed dark surface, so in light mode its labels would be dark
 * on dark. Same shape, dark tokens.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/lib/config/theme';
import { numberStyles, textCaps, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing } from '@/utils/scaling';
import { plusBenefitNumbers } from './plusBenefits';

export default function PlusBenefitStrip({ testID = 'plus-benefit-strip' }: { testID?: string }) {
  const items = plusBenefitNumbers();
  return (
    <View style={styles.strip} testID={testID}>
      {items.map((item, i) => (
        <React.Fragment key={item.id}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <View
            style={styles.tile}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${item.label}: ${item.value}`}
            testID={`${testID}-${item.id}`}
          >
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={textCaps.number}>
              {item.value}
            </Text>
            <Text style={styles.label} maxFontSizeMultiplier={textCaps.body}>
              {item.label}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: responsiveSpacing.xs },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.dark.border, marginVertical: responsiveSpacing.xs },
  tile: { flex: 1, gap: responsiveSpacing.xs, paddingHorizontal: responsiveSpacing.sm },
  value: { ...numberStyles.large, color: colors.dark.text },
  label: { ...tier4, color: colors.dark.textSecondary },
});
