/**
 * EffectLine - what a meal or a home does to your vitals, as one line of
 * icon + number pairs (`♥ +8  ⚡ +4  ☺ +2`). Immersive Stage 6, S2 L2.
 *
 * Replaces the bordered pills (`StatEffectChips`) on the Market: no kicker, no
 * tinted chip, no border. The icon carries the stat's HUD identity
 * (`lib/config/statIdentity.ts`); the number is white, or `dangerText` when it
 * takes something away. Zero entries are dropped ("+0" is noise). The words
 * are in the accessibility label, so the colour is never the only signal.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { accent, colors } from '@/lib/config/theme';
import { tier4 } from '@/lib/config/hierarchy';
import { statIdentity } from '@/lib/config/statIdentity';
import { responsiveSpacing, scale } from '@/utils/scaling';

export type EffectKey = 'health' | 'energy' | 'happiness' | 'fitness';

export interface Effect {
  key: EffectKey;
  /** Signed delta. */
  value: number;
}

export interface EffectLineProps {
  effects: readonly Effect[];
  /** Appended to the spoken label ("per week"). */
  spokenSuffix?: string;
  testID?: string;
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** "+8 Health, +4 Energy" - the words for the line. */
export function describeEffects(effects: readonly Effect[]): string {
  return effects
    .filter((e) => Number.isFinite(e.value) && e.value !== 0)
    .map((e) => `${signed(e.value)} ${statIdentity(e.key).label}`)
    .join(', ');
}

export default function EffectLine({ effects, spokenSuffix, testID }: EffectLineProps) {
  const shown = effects.filter((e) => Number.isFinite(e.value) && e.value !== 0);
  if (shown.length === 0) return null;
  const words = describeEffects(shown);
  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={spokenSuffix ? `${words} ${spokenSuffix}` : words}
    >
      {shown.map((effect) => {
        const { Icon, color } = statIdentity(effect.key);
        return (
          <View key={effect.key} style={styles.pair}>
            <Icon size={scale(12)} color={color} />
            <Text
              style={[styles.value, effect.value < 0 && styles.loss]}
              testID={testID ? `${testID}-${effect.key}` : undefined}
            >
              {signed(effect.value)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: responsiveSpacing.md, rowGap: responsiveSpacing.xs },
  pair: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  value: { ...tier4, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  loss: { color: accent.dangerText },
});
