/**
 * StoreNotice - the ONE inline "store unavailable" line at the top of the
 * store sheet (immersive Stage 9, S2 G1 / S1 U5).
 *
 * It replaces the amber banner that repeated on every tab. Neutral: an icon
 * and a sentence in `textSecondary` on the e1 fill, no warning colour, because
 * an offline store is a state to explain, not an alarm. Whether anything can
 * be bought is decided elsewhere and unchanged; this only says why not.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import { colors } from '@/lib/config/theme';
import { textCaps, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';

export const STORE_UNAVAILABLE_COPY = 'Store unavailable. Check your connection and try again in a moment.';

export default function StoreNotice({ testID = 'store-notice' }: { testID?: string }) {
  return (
    <DepthCard level="e1" padding="compact" style={styles.card} testID={testID}>
      <View style={styles.row} accessible accessibilityRole="alert" accessibilityLabel={STORE_UNAVAILABLE_COPY}>
        <AlertCircle size={scale(15)} color={colors.dark.textSecondary} />
        <Text style={styles.text} maxFontSizeMultiplier={textCaps.body}>
          {STORE_UNAVAILABLE_COPY}
        </Text>
      </View>
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: responsiveSpacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  text: { ...tier4, flex: 1, color: colors.dark.textSecondary },
});
