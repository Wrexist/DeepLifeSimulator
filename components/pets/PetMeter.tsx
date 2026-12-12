/**
 * PetMeter - one Tamagotchi meter (audit/S3.md §A9): the word, a short bar,
 * the value.
 *
 * NEUTRAL by default: the bar is the secondary text colour while the vital is
 * fair or good. It turns amber at Low and red at Critical, on the same ladder
 * the player's own vitals use (`vitalState`, lib/config/hierarchy), and the
 * band word is printed beside the name then, so the state never rests on
 * colour alone. The value stays white: it is a level, not a change.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { vitalState, type VitalState } from '@/lib/config/hierarchy';
import { useTheme } from '@/hooks/useTheme';
import { responsiveFontSize as fs, responsiveSpacing as sp, scale } from '@/utils/scaling';
import ProgressBar from '@/components/ui/ProgressBar';

const clamp = (n: number): number => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

/** The bar colour: `undefined` (neutral) unless the vital is Low or Critical. */
export function petMeterState(value: number): VitalState {
  return vitalState(clamp(value));
}

export interface PetMeterProps {
  /** The word ("Fullness", "Happiness", "Health"). */
  label: string;
  value: number;
  testID?: string;
}

export default function PetMeter({ label, value, testID }: PetMeterProps) {
  const { theme } = useTheme();
  const v = Math.round(clamp(value));
  const state = petMeterState(v);
  const low = state.level === 'low' || state.level === 'critical';
  const fill = state.color ?? theme.textSecondary;
  return (
    <View
      testID={testID}
      style={styles.root}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label} ${v} of 100${low ? `, ${state.word.toLowerCase()}` : ''}`}
      accessibilityValue={{ min: 0, max: 100, now: v }}
    >
      <View style={styles.head}>
        <Text style={[styles.label, { color: theme.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.value, { color: theme.text }]}>{v}</Text>
      </View>
      <View
        testID={testID ? `${testID}-bar` : undefined}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <ProgressBar value={v / 100} color={fill} height={scale(5)} />
      </View>
      {/* The band word gets its own line: beside the name, three meters to a
          row truncated it on a 375 pt phone, leaving colour alone to say it. */}
      {low ? (
        <Text style={[styles.word, { color: theme.textSecondary }]} numberOfLines={1} testID={testID ? `${testID}-word` : undefined}>
          {state.word}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: sp.xs },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: sp.xs },
  label: { flex: 1, fontSize: fs.xs, fontWeight: '600' },
  value: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  word: { fontSize: fs.xs, fontWeight: '600' },
});
