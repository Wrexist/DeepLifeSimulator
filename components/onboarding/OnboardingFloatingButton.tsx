import { actionColors, colors, uiPalette } from '@/lib/config/theme';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import usePressableScale from '@/hooks/usePressableScale';
import { responsiveBorderRadius, responsiveFontSize, responsiveSpacing, scale } from '@/utils/scaling';

interface OnboardingFloatingButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /**
   * Optional trailing icon for the ENABLED state. A disabled button always
   * shows the muted arrow instead: callers pass white icons, and a white glyph
   * on the neutral disabled surface read as a live button (VIS-18).
   */
  icon?: React.ReactNode;
}

/**
 * The one onboarding CTA (Intro, Scenarios, Create Character, Perks, Save
 * Slots). Flat brand fill, sentence-case label, trailing arrow - no gradient,
 * glow or play disc (VIS-17). Disabled is a neutral surface with muted text so
 * it cannot be mistaken for a live button (VIS-18).
 */
export default function OnboardingFloatingButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  icon,
}: OnboardingFloatingButtonProps) {
  // Native-driver press scale for instant tactile feedback. Handlers own the
  // action haptic, so disable the hook's press-in haptic to avoid doubling.
  const { AnimatedView, animatedStyle, onPressIn, onPressOut } = usePressableScale({ haptic: false });
  // Loading keeps the brand fill (the action is underway, not unavailable).
  const isInactive = disabled && !loading;
  const isDisabled = disabled || loading;

  return (
    <AnimatedView style={animatedStyle}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        style={[styles.button, isInactive ? styles.buttonDisabled : styles.buttonEnabled]}
        activeOpacity={0.85}
        testID="onboarding-cta"
      >
        <View style={styles.content}>
          <Text style={[styles.title, isInactive ? styles.titleDisabled : undefined]} numberOfLines={1}>
            {title}
          </Text>
          {loading ? (
            <ActivityIndicator size="small" color={uiPalette.white} />
          ) : isInactive ? (
            <ArrowRight size={scale(20)} color={colors.dark.textMuted} />
          ) : (
            icon ?? <ArrowRight size={scale(20)} color={uiPalette.white} />
          )}
        </View>
      </TouchableOpacity>
    </AnimatedView>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: scale(52),
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.comfortable,
  },
  buttonEnabled: {
    backgroundColor: actionColors.primary,
    borderColor: actionColors.primary,
  },
  buttonDisabled: {
    backgroundColor: colors.dark.surfaceElevated,
    borderColor: colors.dark.border,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.sm,
  },
  title: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: responsiveFontSize.lg,
    fontWeight: '600',
    color: uiPalette.white,
  },
  titleDisabled: {
    color: colors.dark.textMuted,
  },
});
