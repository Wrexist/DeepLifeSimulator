/**
 * FeaturedOfferCard - the tier-1 card of a store tab (immersive Stage 9, S2 G1).
 *
 *   ┌──────────────────────────────┐
 *   │        [the object]          │   HeroStage size="card", no pool, still
 *   │ Best value                   │   kicker, sentence case, textSecondary
 *   │ 50,000 Gems                  │
 *   │ one line, what it grants     │
 *   │ $99.99               [Buy]   │   price in number type, ONE button
 *   └──────────────────────────────┘
 *
 * DepthCard e2: the one lifted card on the tab. The button is `primary` only
 * where the caller says so (the Featured tab's offer, the only primary on the
 * sheet); elsewhere it is `secondary`. An owned offer shows its status word.
 * Static: no glow, no drift.
 *
 * Presentation only: label, handler and inert state come from the caller.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import Button, { type ButtonEmphasis } from '@/components/ui/Button';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { colors } from '@/lib/config/theme';
import { kicker as kickerStyle, numberStyles, textCaps, tier1Title, tier3, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import StoreObjectThumb from './StoreObjectThumb';
import type { StoreArt } from './storeArt';
import type { StoreRowAction } from './StoreRow';

interface Props {
  art: StoreArt;
  kicker?: string;
  title: string;
  description?: string;
  features?: string[];
  valueLine?: string;
  priceLabel?: string;
  status?: string;
  action?: StoreRowAction;
  /** `primary` only for the one featured offer on the sheet. Default `secondary`. */
  emphasis?: Extract<ButtonEmphasis, 'primary' | 'secondary'>;
  testID?: string;
}

export default function FeaturedOfferCard({
  art,
  kicker,
  title,
  description,
  features,
  valueLine,
  priceLabel,
  status,
  action,
  emphasis = 'secondary',
  testID,
}: Props) {
  return (
    <DepthCard level="e2" padding="md" style={styles.card} testID={testID}>
      {art.count === 1 ? (
        <HeroStage
          source={studioNightArt[art.key].base}
          size="card"
          glow="none"
          idle="none"
          scrimEdges={false}
          testID={testID ? `${testID}-stage` : undefined}
        />
      ) : (
        <View style={styles.pileStage} testID={testID ? `${testID}-stage` : undefined}>
          <StoreObjectThumb art={art} size={STAGE_HEIGHT.card} />
        </View>
      )}
      <View style={styles.copy}>
        {kicker ? (
          <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>
            {kicker}
          </Text>
        ) : null}
        <Text style={styles.title} maxFontSizeMultiplier={textCaps.body} accessibilityRole="header">
          {title}
        </Text>
        {description ? (
          <Text style={styles.description} maxFontSizeMultiplier={textCaps.body}>
            {description}
          </Text>
        ) : null}
        {features && features.length > 0
          ? features.map((f) => (
              <Text key={f} style={styles.feature} maxFontSizeMultiplier={textCaps.body}>
                {f}
              </Text>
            ))
          : null}
        {valueLine ? (
          <Text style={styles.valueLine} maxFontSizeMultiplier={textCaps.body}>
            {valueLine}
          </Text>
        ) : null}
      </View>
      <View style={styles.footer}>
        {priceLabel ? (
          <Text style={[styles.price, status ? styles.priceOwned : null]} numberOfLines={1} maxFontSizeMultiplier={textCaps.number}>
            {priceLabel}
          </Text>
        ) : (
          <View />
        )}
        {status ? (
          <View style={styles.statusRow}>
            <Check size={scale(14)} color={colors.dark.textSecondary} />
            <Text style={styles.status}>{status}</Text>
          </View>
        ) : action ? (
          <Button
            label={action.label}
            onPress={action.onPress}
            emphasis={emphasis}
            disabled={action.disabled}
            accessibilityLabel={action.accessibilityLabel}
            testID={testID ? `${testID}-action` : undefined}
          />
        ) : null}
      </View>
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: responsiveSpacing.md, gap: responsiveSpacing.compact },
  pileStage: { height: STAGE_HEIGHT.card, alignItems: 'center', justifyContent: 'center' },
  copy: { gap: responsiveSpacing.xs },
  kicker: { ...kickerStyle, color: colors.dark.textSecondary },
  title: { ...tier1Title, color: colors.dark.text },
  description: { ...tier3, color: colors.dark.textSecondary },
  feature: { ...tier4, color: colors.dark.textSecondary },
  valueLine: { ...tier4, color: colors.dark.textMuted, fontVariant: ['tabular-nums'] },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.compact,
  },
  price: { ...numberStyles.medium, color: colors.dark.text, flexShrink: 1 },
  priceOwned: { color: colors.dark.textMuted },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  status: { ...tier4, color: colors.dark.textSecondary },
});
