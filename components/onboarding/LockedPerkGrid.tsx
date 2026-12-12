/**
 * The locked perks, opened (S1 O6): a 4-column grid of 64 pt silhouettes in
 * place of twenty full cards. Each silhouette is the perk's own object, unlit
 * (`EntryObject silhouette`), with no lock disc. Tapping one shows its name and
 * its requirement as one muted line under the grid; a screen reader hears both
 * on the cell itself.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/lib/config/theme';
import { rhythm, tier3, tier4 } from '@/lib/config/hierarchy';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import type { PerkDefinition } from '@/src/features/onboarding/perksFlow';
import { scale } from '@/utils/scaling';
import EntryObject from './EntryObject';
import { perkArt } from './entryArt';

const THEME = colors.dark;

export const LOCKED_PERK_SIZE = scale(64);
export const LOCKED_PERK_COLUMNS = 4;

export interface LockedPerkGridProps {
  perks: PerkDefinition[];
  /** The one muted line that says how a perk unlocks. */
  requirementFor: (perk: PerkDefinition) => string;
}

export default function LockedPerkGrid({ perks, requirementFor }: LockedPerkGridProps) {
  const [focusedId, setFocusedId] = useState<string | null>(perks[0]?.id ?? null);
  const focused = perks.find((p) => p.id === focusedId) ?? perks[0];

  return (
    <View testID="locked-perk-grid" style={styles.wrap}>
      <View style={styles.grid}>
        {perks.map((perk) => {
          const requirement = requirementFor(perk);
          const isFocused = focused?.id === perk.id;
          return (
            <View key={perk.id} style={styles.cell}>
              <Pressable
                testID={`locked-perk-${perk.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${perk.title}, locked.${requirement ? ` ${requirement}` : ''}`}
                accessibilityState={{ selected: isFocused }}
                onPress={() => setFocusedId(perk.id)}
                style={[styles.target, isFocused && styles.targetFocused]}
              >
                <EntryObject art={perkArt(perk.id)} size={LOCKED_PERK_SIZE} silhouette testID={`locked-perk-object-${perk.id}`} />
              </Pressable>
            </View>
          );
        })}
      </View>
      {focused ? (
        <View style={styles.detail} testID="locked-perk-detail">
          <Text style={styles.detailTitle} numberOfLines={1}>
            {focused.title}
          </Text>
          <Text style={styles.detailLine}>{requirementFor(focused) || focused.requirement}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: rhythm.tight,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: rhythm.tight,
  },
  cell: {
    width: `${100 / LOCKED_PERK_COLUMNS}%`,
    alignItems: 'center',
  },
  target: {
    minWidth: MIN_TARGET,
    minHeight: MIN_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: rhythm.micro,
  },
  targetFocused: {
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceInset,
  },
  detail: {
    gap: rhythm.micro,
  },
  detailTitle: {
    ...tier3,
    color: THEME.textSecondary,
  },
  detailLine: {
    ...tier4,
    color: THEME.textMuted,
  },
});
