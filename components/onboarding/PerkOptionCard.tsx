/**
 * An EARNED perk on Choose Perks (S1 O6): its studio-night object, lit, beside
 * the words. "Lit when earned" is the rule: an earned perk's glow part is on,
 * a locked one is a silhouette (`LockedPerkGrid`). Selecting a perk lifts the
 * card (`DepthCard selected`); the object is lit either way, because the light
 * means earned, not picked.
 *
 * A permanent (bought) perk is always applied, so its card is not a toggle:
 * it says "Permanent" in words and has no press.
 *
 * Gone: the per-card BlurView, the full-bleed hero with its scrim, the check
 * and lock discs, the amber "Permanent" pill and the per-rarity colours.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import DepthCard from '@/components/ui/DepthCard';
import { colors } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier4 } from '@/lib/config/hierarchy';
import { getPerkBenefits, type PerkDefinition } from '@/src/features/onboarding/perksFlow';
import { formatMoney } from '@/utils/moneyFormatting';
import { scale } from '@/utils/scaling';
import EntryObject from './EntryObject';
import { perkArt } from './entryArt';

const THEME = colors.dark;

export const PERK_OBJECT_SIZE = scale(64);

/** "+$5,000 starting money · +10 health" - every benefit on one line, in words. */
export function perkBenefitLine(perk: PerkDefinition): string {
  return getPerkBenefits(perk)
    .map((b) => {
      if (b.type === 'start') return `+${formatMoney(b.value)} starting money`;
      if (b.type === 'income') return `+${b.value}% income`;
      return `+${b.value} ${b.stat.toLowerCase()}`;
    })
    .join(' · ');
}

export interface PerkOptionCardProps {
  perk: PerkDefinition;
  isSelected: boolean;
  isPermanent: boolean;
  onToggle: (id: string) => void;
}

function PerkOptionCard({ perk, isSelected, isPermanent, onToggle }: PerkOptionCardProps) {
  const benefits = perkBenefitLine(perk);
  const label = `${perk.title}, ${perk.rarity} perk${isPermanent ? ', permanently unlocked' : ''}`;
  const hint = benefits ? `${perk.description} ${benefits}` : perk.description;
  const content = (
    <View style={styles.row}>
      <EntryObject art={perkArt(perk.id)} size={PERK_OBJECT_SIZE} lit testID={`perk-object-${perk.id}`} />
      <View style={styles.text}>
        <Text style={styles.kicker}>{isPermanent ? `${perk.rarity} · Permanent` : perk.rarity}</Text>
        <Text style={styles.title} numberOfLines={1}>
          {perk.title}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {perk.description}
        </Text>
        {benefits ? (
          <Text style={styles.benefits} numberOfLines={2}>
            {benefits}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (isPermanent) {
    return (
      <DepthCard testID={`perk-card-${perk.id}`} padding="compact">
        <View accessible accessibilityLabel={label} accessibilityHint={hint}>
          {content}
        </View>
      </DepthCard>
    );
  }

  return (
    <DepthCard
      testID={`perk-card-${perk.id}`}
      selected={isSelected}
      padding="compact"
      onPress={() => onToggle(perk.id)}
      accessibilityLabel={label}
      accessibilityHint={hint}
    >
      {content}
    </DepthCard>
  );
}

export default React.memo(PerkOptionCard);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rhythm.tight,
  },
  text: {
    flex: 1,
    gap: rhythm.micro,
  },
  kicker: {
    ...kicker,
    color: THEME.textMuted,
  },
  title: {
    ...tier2,
    color: THEME.text,
  },
  description: {
    ...tier4,
    color: THEME.textSecondary,
  },
  benefits: {
    ...tier4,
    color: THEME.textMuted,
  },
});
