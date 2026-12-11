/**
 * PossessionSheet - an item's own page (immersive Stage 6, S2 L2: "Sell lives
 * in the tile's sheet, not on the face"). A bottom `Sheet` with the object as
 * its hero, lit when owned, what it does, and ONE action: Buy or Sell.
 *
 * Presentation only. The action buttons call the screen's `onBuy` / `onSell`,
 * which are the Market's existing tap handlers, affordability gate and
 * confirmations included. The sheet stays open after a buy or a sale, so the
 * player watches the object light up (or go dark) in place; it never closes
 * itself under a confirmation, which is why the screen nests its
 * `ConfirmDialog`s in `children` (one Modal presenting from another, the
 * nested-AlertHost rule, instead of two sibling Modals racing on iOS).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { colors } from '@/lib/config/theme';
import { kicker, numberStyles, tier3, tier4, textCaps } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import PossessionArt from './PossessionArt';

export interface PossessionSheetItem {
  id: string;
  name: string;
  owned: boolean;
  /** Unlock line for feature items, else the catalogue description. */
  description?: string | null;
  priceLabel: string;
  sellLabel: string;
  shortfallLabel?: string | null;
  canAfford: boolean;
}

export interface PossessionSheetProps {
  visible: boolean;
  /** The item to show. The screen keeps the last one after closing, so the
   *  sheet keeps painting it through its exit instead of emptying. */
  item: PossessionSheetItem | null;
  onClose: () => void;
  onBuy: () => void;
  onSell: () => void;
  loading?: boolean;
  /** The screen's confirm dialogs, nested so they present from this Modal. */
  children?: React.ReactNode;
}

export default function PossessionSheet({ visible, item, onClose, onBuy, onSell, loading = false, children }: PossessionSheetProps) {
  if (!item) return null;
  const shown = item;

  const footer = shown.owned ? (
    <Button
      label={`Sell for ${shown.sellLabel}`}
      emphasis="secondary"
      onPress={onSell}
      loading={loading}
      fullWidth
      accessibilityLabel={`Sell ${shown.name}`}
      testID="possession-sheet-sell"
    />
  ) : (
    <Button
      label={`Buy for ${shown.priceLabel}`}
      onPress={onBuy}
      loading={loading}
      disabled={!shown.canAfford}
      fullWidth
      accessibilityLabel={`Buy ${shown.name} for ${shown.priceLabel}`}
      testID="possession-sheet-buy"
    />
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="bottom"
      title={shown.name}
      surface="dark"
      hero={<PossessionArt itemId={shown.id} owned={shown.owned} size="hero" testID="possession-sheet-art" />}
      footer={footer}
      testID="possession-sheet"
    >
      <View style={styles.body}>
        {shown.owned ? (
          <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>Owned</Text>
        ) : (
          <Text style={styles.price} maxFontSizeMultiplier={textCaps.number}>{shown.priceLabel}</Text>
        )}
        {shown.description ? (
          <Text style={styles.description} maxFontSizeMultiplier={textCaps.body}>{shown.description}</Text>
        ) : null}
        {!shown.owned && shown.shortfallLabel ? (
          <View style={styles.gate}>
            <Lock size={scale(12)} color={colors.dark.textSecondary} />
            <Text style={styles.gateText} maxFontSizeMultiplier={textCaps.body}>{shown.shortfallLabel}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: responsiveSpacing.sm },
  kicker: { ...kicker, color: colors.dark.textSecondary },
  price: { ...numberStyles.medium, color: colors.dark.text },
  description: { ...tier3, color: colors.dark.textSecondary },
  gate: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  gateText: { ...tier4, color: colors.dark.textSecondary },
});
