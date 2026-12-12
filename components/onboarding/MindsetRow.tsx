/**
 * One Mindset as a compact row (S1 O6): name, the upside line, the downside
 * line. No art (the light on `MindsetStage` is the Mindset's picture) and no
 * "Personality" pill (every Mindset is personality).
 *
 * The lines are generated from the Mindset table (`mindsetEffectLines`), so a
 * row can never promise a number the game does not apply. Colour and the
 * leading sign carry upside / downside together, never colour alone.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import DepthCard from '@/components/ui/DepthCard';
import { accent, colors } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier4 } from '@/lib/config/hierarchy';
import { mindsetEffectLines } from '@/lib/mindset/effects';
import type { MindsetId, MindsetTrait } from '@/lib/mindset/config';

const THEME = colors.dark;

/** The upside and downside lines for a Mindset, each effect joined into one line. */
export function mindsetTradeOff(id: MindsetId): { upside: string; downside: string } {
  const lines = mindsetEffectLines(id);
  return {
    upside: lines.filter((l) => l.upside).map((l) => l.text).join(' · '),
    downside: lines.filter((l) => !l.upside).map((l) => l.text).join(' · '),
  };
}

export interface MindsetRowProps {
  trait: MindsetTrait;
  isSelected: boolean;
  isRecommended?: boolean;
  onSelect: (id: MindsetId) => void;
}

function MindsetRow({ trait, isSelected, isRecommended = false, onSelect }: MindsetRowProps) {
  const { upside, downside } = mindsetTradeOff(trait.id);
  return (
    <DepthCard
      testID={`mindset-row-${trait.id}`}
      selected={isSelected}
      inList
      padding="compact"
      onPress={() => onSelect(trait.id)}
      accessibilityLabel={`${trait.name} mindset`}
      accessibilityHint={[upside && `Upside: ${upside}.`, downside && `Downside: ${downside}.`].filter(Boolean).join(' ')}
    >
      <View style={styles.body}>
        {isRecommended ? <Text style={styles.kicker}>Good first pick</Text> : null}
        <Text style={styles.name} numberOfLines={1}>
          {trait.name}
        </Text>
        {upside ? (
          <Text style={[styles.line, styles.upside]} numberOfLines={2}>
            + {upside}
          </Text>
        ) : null}
        {downside ? (
          <Text style={[styles.line, styles.downside]} numberOfLines={2}>
            − {downside}
          </Text>
        ) : null}
      </View>
    </DepthCard>
  );
}

export default React.memo(MindsetRow);

const styles = StyleSheet.create({
  body: {
    gap: rhythm.micro,
  },
  kicker: {
    ...kicker,
    color: THEME.textMuted,
  },
  name: {
    ...tier2,
    color: THEME.text,
  },
  line: {
    ...tier4,
  },
  upside: {
    color: accent.success,
  },
  downside: {
    color: accent.warning,
  },
});
