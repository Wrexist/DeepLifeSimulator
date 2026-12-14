/**
 * HealthActivityRow - one 64 pt activity row on the Health segment (S2 L1).
 *
 *   name                                        price
 *   ♥ +8  ☺ +3  ⚡ -4                            [Do]
 *
 * The effect line is icon + number pairs: the icon in the vital's identity hue
 * (STAT_IDENTITY, the HUD's colours), the number white for a gain and
 * `dangerText` for a cost. No pills. The price is white (money is white
 * everywhere). A locked row shows its reason as the effect line ("Needs
 * $12,000") in textSecondary with a lock icon, never red.
 *
 * Tap the row = the activity's handler. A confirm-worthy paid row (above 5%
 * of cash) keeps a secondary "Do" button instead: its row tap opens the info
 * sheet, so an expensive activity always takes a deliberate second tap. The
 * description lives in that info sheet (long-press, or the info icon).
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Info, Lock } from 'lucide-react-native';
import { accent, colors } from '@/lib/config/theme';
import { textCaps, tier2, tier4 } from '@/lib/config/hierarchy';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { signedEffect } from '@/lib/health/healthPresentation';
import { responsiveSpacing, scale } from '@/utils/scaling';
import Button from '@/components/ui/Button';
import type { HealthDelta } from './HealthCard';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/** The row's height (S2 L1: 64 pt rows). */
export const ACTIVITY_ROW_HEIGHT = scale(64);

export interface HealthActivityRowProps {
  name: string;
  deltas: HealthDelta[];
  /** "$100" / "Free". White. */
  priceLabel: string;
  locked?: boolean;
  /** Shown as the effect line when locked. */
  lockReason?: string;
  /** The activity's handler (the same one the old "Do it" button ran). */
  onDo: () => void;
  /** Opens the description sheet. */
  onInfo: () => void;
  /** Paid above 5% of cash: keep a secondary "Do" button and make the row tap open the info sheet. */
  confirm?: boolean;
  /** Transient outcome line from the handler. */
  feedback?: string;
  testID?: string;
}

export function EffectLine({ deltas, testID }: { deltas: HealthDelta[]; testID?: string }) {
  return (
    <View style={styles.effects} testID={testID}>
      {deltas.map((d) => {
        const id = STAT_IDENTITY[d.stat];
        const Icon = id.Icon;
        return (
          <View key={d.stat} style={styles.effect}>
            <Icon size={scale(13)} color={id.color} accessible={false} />
            <Text
              testID={testID ? `${testID}-${d.stat}` : undefined}
              style={[styles.effectValue, { color: d.delta < 0 ? accent.dangerText : colors.dark.text }]}
              maxFontSizeMultiplier={textCaps.body}
            >
              {signedEffect(d.delta)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function effectWords(deltas: HealthDelta[]): string {
  return deltas.map((d) => `${STAT_IDENTITY[d.stat].label} ${signedEffect(d.delta)}`).join(', ');
}

export default function HealthActivityRow({
  name,
  deltas,
  priceLabel,
  locked = false,
  lockReason,
  onDo,
  onInfo,
  confirm = false,
  feedback,
  testID,
}: HealthActivityRowProps) {
  // A locked row explains itself (the sheet); a confirm-worthy row asks for
  // the button; every other row does the activity.
  const rowAction = locked || confirm ? onInfo : onDo;
  const label = `${name}, ${priceLabel}. ${locked ? lockReason ?? 'Locked' : effectWords(deltas)}`;
  const hint = locked
    ? 'Opens the details'
    : confirm
      ? 'Opens the details. Use the Do button to start it'
      : 'Does this activity. Long-press for details';

  return (
    <View style={styles.wrap}>
      <Pressable
        testID={testID}
        onPress={rowAction}
        onLongPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: locked }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>
            {name}
          </Text>
          {locked ? (
            <View style={styles.effects} testID={testID ? `${testID}-lock` : undefined}>
              <Lock size={scale(12)} color={colors.dark.textSecondary} accessible={false} />
              <Text style={styles.lockText} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>
                {lockReason ?? 'Locked'}
              </Text>
            </View>
          ) : (
            <EffectLine deltas={deltas} testID={testID ? `${testID}-effects` : undefined} />
          )}
          {feedback ? (
            <Text style={styles.feedback} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
              {feedback}
            </Text>
          ) : null}
        </View>
        <Text
          testID={testID ? `${testID}-price` : undefined}
          style={styles.price}
          maxFontSizeMultiplier={textCaps.body}
        >
          {priceLabel}
        </Text>
      </Pressable>
      {confirm && !locked ? (
        <Button
          testID={testID ? `${testID}-do` : undefined}
          label="Do"
          emphasis="secondary"
          onPress={onDo}
          accessibilityLabel={`Do ${name}`}
          style={styles.doButton}
        />
      ) : null}
      <Pressable
        testID={testID ? `${testID}-info` : undefined}
        onPress={onInfo}
        hitSlop={responsiveSpacing.sm}
        accessibilityRole="button"
        accessibilityLabel={`About ${name}`}
        style={({ pressed }) => [styles.info, pressed && { opacity: PRESSED_OPACITY }]}
      >
        <Info size={scale(16)} color={colors.dark.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ACTIVITY_ROW_HEIGHT,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ACTIVITY_ROW_HEIGHT,
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.xs,
  },
  pressed: { opacity: 0.72 },
  text: { flex: 1, gap: responsiveSpacing.xs },
  name: { ...tier2, color: colors.dark.text },
  effects: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  effect: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  effectValue: { ...tier4, fontVariant: ['tabular-nums'] },
  lockText: { ...tier4, color: colors.dark.textSecondary },
  feedback: { ...tier4, color: colors.dark.textSecondary },
  price: { ...tier2, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  doButton: { marginLeft: responsiveSpacing.sm },
  info: {
    minWidth: scale(32),
    minHeight: ACTIVITY_ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
