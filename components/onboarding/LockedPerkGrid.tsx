/**
 * The locked perks, opened (S1 O6): a 4-column grid of 64 pt silhouettes in
 * place of twenty full cards. Each silhouette is the perk's own object, unlit
 * (`EntryObject silhouette`), with no lock disc. Tapping one shows its name and
 * its requirement as one muted line directly under the tapped row (OSM-7: it
 * used to sit under all twenty tiles, behind the footer and off screen, so a
 * tap on row 1 only moved a faint frame). A screen reader hears both on the
 * cell itself.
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
import { PRESSED_OPACITY } from '@/lib/config/motion';

const THEME = colors.dark;

export const LOCKED_PERK_SIZE = scale(64);
export const LOCKED_PERK_COLUMNS = 4;

export interface LockedPerkGridProps {
  perks: PerkDefinition[];
  /** The one muted line that says how a perk unlocks. */
  requirementFor: (perk: PerkDefinition) => string;
}

/** The perks split into grid rows of {@link LOCKED_PERK_COLUMNS}. */
export function lockedPerkRows<T>(perks: readonly T[], columns: number = LOCKED_PERK_COLUMNS): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < perks.length; i += columns) rows.push(perks.slice(i, i + columns));
  return rows;
}

export default function LockedPerkGrid({ perks, requirementFor }: LockedPerkGridProps) {
  const [focusedId, setFocusedId] = useState<string | null>(perks[0]?.id ?? null);
  const focused = perks.find((p) => p.id === focusedId) ?? perks[0];

  return (
    <View testID="locked-perk-grid" style={styles.wrap}>
      {lockedPerkRows(perks).map((row, rowIndex) => {
        const holdsFocus = !!focused && row.some((p) => p.id === focused.id);
        return (
          <View key={row[0]?.id ?? rowIndex} style={styles.rowWrap}>
            <View style={styles.grid}>
              {row.map((perk) => {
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
                      style={({ pressed }) => [styles.target, isFocused && styles.targetFocused, pressed && { opacity: PRESSED_OPACITY }]}
                    >
                      <EntryObject art={perkArt(perk.id)} size={LOCKED_PERK_SIZE} silhouette testID={`locked-perk-object-${perk.id}`} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
            {holdsFocus && focused ? (
              <View style={styles.detail} testID="locked-perk-detail">
                <Text style={styles.detailTitle}>{focused.title}</Text>
                <Text style={styles.detailLine}>{requirementFor(focused) || focused.requirement}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: rhythm.tight,
  },
  rowWrap: {
    gap: rhythm.tight,
  },
  grid: {
    flexDirection: 'row',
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
