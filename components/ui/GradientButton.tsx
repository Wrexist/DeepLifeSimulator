import { responsiveSpacing as layoutSpace , fontScale, responsiveBorderRadius, scale } from '@/utils/scaling';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { actionColors, colors as themeColors, uiPalette, withAlpha } from '@/lib/config/theme';
/**
 * Shared CTA. Despite the (kept) name it no longer draws a gradient: the app
 * has ONE accent, so a primary is a flat brand fill and a secondary is a
 * brand-tinted tonal button, whatever family the caller belongs to.
 *
 * VIS2-7: the work board's lead "Apply" was a green gradient, Crime's
 * "Execute" a red one and Street Hustle's "Work" blue - three "primary"
 * colours on one screen. Category colour belongs on chips and icons, not on
 * the button fill, so `colors`/`glow` are accepted for API compatibility but
 * no longer paint anything.
 */
import React, { useRef } from 'react';
import { Animated, StyleSheet, Text, View, ViewStyle, Pressable } from 'react-native';

import { haptic } from '@/utils/haptics';

/** The one primary fill and its tonal (secondary) twin. Exported for tests. */
export const GRADIENT_BUTTON_FILLS = {
  primary: actionColors.primary,
  secondaryBg: withAlpha(themeColors.palette.primary, 0.14),
  secondaryBorder: withAlpha(themeColors.palette.primary, 0.35),
  secondaryLabel: themeColors.palette.primaryLight,
} as const;

interface GradientButtonProps {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  /**
   * @deprecated Ignored. Kept so existing call sites compile; the fill is
   * always the brand primary (see the file header).
   */
  colors?: [string, string, string];
  /** @deprecated Ignored, as `colors`. */
  glow?: string;
  /** Optional leading icon element. */
  icon?: React.ReactNode;
  style?: ViewStyle;
  accessibilityLabel?: string;
  /**
   * 'primary' (default) is the filled brand button - ONE per viewport.
   * 'secondary' is the tonal version: a brand tint, a rim, the label in brand.
   */
  emphasis?: 'primary' | 'secondary';
}

export default function GradientButton({
  label,
  onPress,
  disabled = false,
  icon,
  style,
  accessibilityLabel,
  emphasis = 'primary',
}: GradientButtonProps) {
  const reduced = useReducedMotion();
  const secondary = emphasis === 'secondary';
  const press = useRef(new Animated.Value(0)).current;

  const scaleAnim = press.interpolate({ inputRange: [0, 1], outputRange: [1, reduced ? 1 : 0.97] });

  const animateTo = (v: number) =>
    Animated.timing(press, { toValue: v, duration: reduced ? 0 : 140, useNativeDriver: true }).start();

  const fillStyle = disabled
    ? styles.disabledFill
    : secondary
      ? [styles.fill, { backgroundColor: GRADIENT_BUTTON_FILLS.secondaryBg, borderColor: GRADIENT_BUTTON_FILLS.secondaryBorder }]
      : [styles.fill, { backgroundColor: GRADIENT_BUTTON_FILLS.primary, borderColor: 'transparent' }];

  return (
    <Animated.View style={[styles.wrap, { transform: [{ scale: scaleAnim }] }, style]}>
      <Pressable
        onPress={onPress}
        disabled={disabled || !onPress}
        onPressIn={() => {
          haptic.light();
          animateTo(1);
        }}
        onPressOut={() => animateTo(0)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: disabled || !onPress }}
        style={({ pressed }) => [styles.touch, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.clip}>
          <View testID="gradient-button-fill" style={fillStyle} />
          <View style={styles.content}>
            {icon}
            <Text
              style={[
                styles.label,
                disabled
                  ? styles.labelDisabled
                  : secondary
                    ? { color: GRADIENT_BUTTON_FILLS.secondaryLabel }
                    : styles.labelActive,
              ]}
              numberOfLines={2}
            >
              {label}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const RADIUS = responsiveBorderRadius.md;

const styles = StyleSheet.create({
  wrap: {
    borderRadius: RADIUS,
  },
  touch: {
    borderRadius: RADIUS,
  },
  clip: {
    borderRadius: RADIUS,
    overflow: 'hidden',
    minHeight: scale(44),
    justifyContent: 'center',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  disabledFill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS,
    backgroundColor: withAlpha(themeColors.palette.light400, 0.12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(themeColors.palette.white, 0.07),
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: layoutSpace.sm,
    paddingVertical: layoutSpace.sm,
    paddingHorizontal: layoutSpace.compact,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: fontScale(13),
    fontWeight: '600',
  },
  labelActive: {
    color: uiPalette.white,
  },
  labelDisabled: {
    color: withAlpha(themeColors.palette.light200, 0.5),
  },
});
