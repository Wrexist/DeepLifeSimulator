/**
 * PossessionTile - one object on the Market's possessions shelf (immersive
 * Stage 6, S2 L2). A `DepthCard e1` holding the object (`PossessionArt`, lit
 * when owned), then one kicker and one line:
 *
 *   owned       "OWNED" kicker, the name
 *   for sale    the name, the price as `number.medium` in white (money is
 *               white everywhere), and, when the cash is short, the gap in
 *               `textSecondary` beside a lock (a gate, never red)
 *
 * No buttons on the face: tapping the tile opens the item's sheet, where Buy
 * and Sell live with the screen's own handlers and confirmations.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { colors } from '@/lib/config/theme';
import { kicker, numberStyles, tier2, tier4, textCaps } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import PossessionArt from './PossessionArt';

export interface PossessionTileProps {
  itemId: string;
  name: string;
  owned: boolean;
  /** The formatted purchase price (already through the item-pricing helper). */
  priceLabel: string;
  /** "$150 more needed", or null when affordable / owned. */
  shortfallLabel?: string | null;
  /** "Recommended" (the one `getItemBadges` badge), shown on unowned tiles only. */
  badge?: string | null;
  onPress: () => void;
  style?: React.ComponentProps<typeof DepthCard>['style'];
}

export default function PossessionTile({
  itemId,
  name,
  owned,
  priceLabel,
  shortfallLabel,
  badge,
  onPress,
  style,
}: PossessionTileProps) {
  const testID = `market-item-${itemId}`;
  const spoken = owned
    ? `${name}, owned`
    : `${name}, ${priceLabel}${shortfallLabel ? `, ${shortfallLabel}` : ''}`;
  return (
    <DepthCard
      testID={testID}
      level="e1"
      padding="compact"
      onPress={onPress}
      accessibilityLabel={spoken}
      accessibilityHint={owned ? 'Opens the item to sell it' : 'Opens the item to buy it'}
      style={style}
    >
      <PossessionArt itemId={itemId} owned={owned} testID={`${testID}-art`} />
      {owned ? (
        <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>Owned</Text>
      ) : badge ? (
        <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>{badge}</Text>
      ) : null}
      <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>{name}</Text>
      {!owned ? (
        <Text style={styles.price} testID={`${testID}-price`} maxFontSizeMultiplier={textCaps.number}>{priceLabel}</Text>
      ) : null}
      {!owned && shortfallLabel ? (
        <View style={styles.gate}>
          <Lock size={scale(11)} color={colors.dark.textSecondary} />
          <Text style={styles.gateText} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>{shortfallLabel}</Text>
        </View>
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  kicker: { ...kicker, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
  name: { ...tier2, color: colors.dark.text, marginTop: responsiveSpacing.xs },
  price: { ...numberStyles.medium, color: colors.dark.text },
  gate: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  gateText: { ...tier4, color: colors.dark.textSecondary, flexShrink: 1 },
});
