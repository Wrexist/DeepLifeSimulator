/**
 * Button - THE button (SYSTEM §4.2).
 *
 *   primary      `accent.fill` with a white 600 label. ONE per viewport.
 *   secondary    `accent.tint` fill + `accent.tintBorder` on all four sides,
 *                `accent.brandText` label (the tonal button).
 *   plain        `accent.brandText` label only, no fill, no border (the
 *                "ghost" button).
 *   destructive  `accent.dangerText` label on a danger tint. Never a red fill.
 *
 * Sizes: `md` 44 pt tall, `lg` 52 pt; min width 44 pt from the button's own
 * box. Press = the `press` cue (scale 0.97 over `duration.press`); the haptic
 * comes from the cue map (`cue`, default `confirm` for primary, none
 * otherwise). Reduce Motion: no scale. `loading` keeps the label's width
 * (the label is hidden, not removed) so the button does not jump, and blocks
 * presses like `disabled`.
 *
 * Built on the Stage 1 tokens only: `accentSplit` via `accent`, `radius`,
 * `textCaps`, the type ladder (`tier2`), `PRESS_SCALE` / `duration.press`.
 */
import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent, colors, radius, withAlpha } from '@/lib/config/theme';
import type { CueEvent } from '@/lib/config/motion';
import { textCaps, tier2 } from '@/lib/config/hierarchy';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { MIN_TARGET, fireCueHaptic, usePressMotion } from '@/components/ui/primitiveFeedback';

export type ButtonEmphasis = 'primary' | 'secondary' | 'plain' | 'destructive';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** Default `primary`. */
  emphasis?: ButtonEmphasis;
  /** `md` = 44 pt (default), `lg` = 52 pt. */
  size?: ButtonSize;
  /** Leading icon (pass the icon element sized ~16-18, coloured by the caller or left default). */
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the parent's width. */
  fullWidth?: boolean;
  /** Feedback cue on press. Default `confirm` for primary, none otherwise. Pass `null` to silence. */
  cue?: CueEvent | null;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Layout only (margins, alignSelf, flex). Not colours: emphasis owns those. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const HEIGHT: Record<ButtonSize, number> = {
  md: MIN_TARGET,
  lg: Math.max(52, scale(52)),
};

const DANGER_TINT = withAlpha(accent.danger, 0.14);
const DANGER_TINT_BORDER = withAlpha(accent.danger, 0.35);

interface EmphasisSkin {
  fill: string;
  border: string;
  label: string;
}

/** The skin per emphasis, exported so tests (and the migration) can read the truth table. */
export const BUTTON_SKINS: Record<ButtonEmphasis, EmphasisSkin> = {
  primary: { fill: accent.fill, border: accent.fill, label: colors.dark.text },
  secondary: { fill: accent.tint, border: accent.tintBorder, label: accent.brandText },
  plain: { fill: 'transparent', border: 'transparent', label: accent.brandText },
  destructive: { fill: DANGER_TINT, border: DANGER_TINT_BORDER, label: accent.dangerText },
};

export default function Button({
  label,
  onPress,
  emphasis = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  cue,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const inert = disabled || loading;
  const { scale: pressScale, shake, onPressIn, onPressOut, armedPress } = usePressMotion(inert);
  const skin = BUTTON_SKINS[emphasis];
  const resolvedCue: CueEvent | null = cue === undefined ? (emphasis === 'primary' ? 'confirm' : null) : cue;

  const handlePress = () => {
    if (inert) return;
    fireCueHaptic(resolvedCue ?? undefined);
    armedPress(onPress);
  };

  return (
    <Animated.View
      style={[
        { transform: [{ translateX: shake }, { scale: pressScale }] },
        fullWidth ? styles.fullWidth : styles.hug,
        style,
      ]}
    >
      <Pressable
        testID={testID}
        onPress={handlePress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={inert}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: inert, busy: loading }}
        style={({ pressed }) => [
          styles.base,
          {
            minHeight: HEIGHT[size],
            backgroundColor: skin.fill,
            borderColor: skin.border,
            opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
          },
        ]}
      >
        <View style={[styles.content, loading && styles.hidden]}>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          <Text
            style={[styles.label, size === 'lg' && styles.labelLg, { color: skin.label }]}
            numberOfLines={1}
            maxFontSizeMultiplier={textCaps.chrome}
          >
            {label}
          </Text>
          {iconRight ? <View style={styles.icon}>{iconRight}</View> : null}
        </View>
        {loading ? (
          <View style={styles.spinner} pointerEvents="none">
            <ActivityIndicator size="small" color={skin.label} />
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hug: { alignSelf: 'flex-start' },
  fullWidth: { alignSelf: 'stretch' },
  base: {
    minWidth: MIN_TARGET,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: responsiveSpacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.sm,
  },
  hidden: { opacity: 0 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  label: { ...tier2, textAlign: 'center' },
  labelLg: { fontSize: fontScale(16), lineHeight: fontScale(22) },
  spinner: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
