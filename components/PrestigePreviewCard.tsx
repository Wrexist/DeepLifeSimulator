/**
 * PrestigePreviewCard - Profile's tier-1 card while a prestige is available
 * (immersive Stage 6, S2 P1; it lived on Home until Stage 5 moved Home's lead
 * to HomeLeadCard).
 *
 *   DepthCard e2 with the gold `glow.active` ring: the lit gem object (its
 *   gem mask on, in gold), the prestige net worth as the card's NumberHero
 *   (the same `prestigeNetWorth` the prestige gate reads), and ONE primary
 *   Button, "Review prestige", which calls `onPress` - the caller opens what
 *   this card always opened (PrestigeModal).
 *
 * No badge, no gradient, no benefit bullets: the glow carries "ready" and the
 * button's accessibility label says it in words.
 */
import React from 'react';
import { StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { getPrestigeThreshold, isPrestigeAvailable } from '@/lib/prestige/prestigeTypes';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { formatMoney } from '@/utils/moneyFormatting';
import { accent, colors } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import Button from '@/components/ui/Button';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';

interface PrestigePreviewCardProps {
  onPress?: () => void;
}

const GEM_WIDTH = scale(72);

function PrestigePreviewCard({ onPress }: PrestigePreviewCardProps) {
  const currentNetWorth = useGameSelector((s) => prestigeNetWorth(s));
  const prestigeLevel = useGameSelector((s) => s?.prestige?.prestigeLevel ?? 0);
  const threshold = getPrestigeThreshold(prestigeLevel);
  // The prestige gate itself (net worth past the threshold, or the stored
  // flag): past it the card must not read as a goal not yet met.
  const unlocked = useGameSelector((s) => isPrestigeAvailable(s));
  const gem = studioNightArt.gem;
  const masks = Object.entries(gem.masks as Record<string, ImageSourcePropType>).map(([part, source]) => ({
    part,
    source,
    active: unlocked,
    // The stone lights in its own colour; the gold is the ring under it. A
    // gold-tinted mask over the whole stone read as a yellow pebble (Stage 5
    // and Stage 6 screenshots; the Home lead card does the same).
    hue: accent.brand,
  }));

  return (
    <DepthCard
      level="e2"
      // No card-wide gold wash: glow.active's tinted fill over the navy card
      // read as olive. The lit gem's gold ring carries "ready" (and the
      // button's a11y label says it).
      style={styles.card}
      testID="prestige-preview-card"
    >
      <View style={styles.head}>
        <View style={styles.gem} testID="prestige-preview-gem">
          <HeroStage
            source={gem.base}
            masks={masks}
            size="thumb"
            glow="none"
            scrimEdges={false}
            hue={accent.gold}
            active={unlocked}
          />
        </View>
        <View style={styles.text}>
          <Text style={styles.kicker}>{unlocked ? 'Prestige ready' : 'Prestige'}</Text>
          <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
            {unlocked ? 'Begin a new life with your legacy' : `Reach ${formatMoney(threshold)} net worth`}
          </Text>
        </View>
      </View>
      <NumberHero
        size="large"
        label="Prestige net worth"
        value={currentNetWorth}
        testID="prestige-preview-worth"
      />
      <Text style={styles.meta}>
        {unlocked
          ? `Past the ${formatMoney(threshold)} threshold. Your points buy your next life's head start.`
          : `${formatMoney(currentNetWorth)} of ${formatMoney(threshold)}`}
      </Text>
      {onPress ? (
        <Button
          label="Review prestige"
          emphasis="primary"
          onPress={onPress}
          fullWidth
          testID="prestige-preview-action"
          accessibilityLabel={unlocked ? 'Review prestige. Prestige is ready' : 'Review prestige'}
        />
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: rhythm.tight },
  head: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.compact },
  gem: { width: GEM_WIDTH },
  text: { flex: 1, gap: rhythm.micro },
  kicker: { ...kicker, color: colors.dark.textMuted },
  title: { ...tier2, color: colors.dark.text },
  meta: { ...tier4, color: colors.dark.textSecondary },
});

export default React.memo(PrestigePreviewCard);
