import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/config/theme';
import { responsiveBorderRadius, responsivePadding, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';

interface OnboardingStepBarProps {
  currentStep: number;
  totalSteps: number;
}

/**
 * The wizard's progress (Scenario -> Identity -> Perks). Inset to the header's
 * gutter and followed by its own breathing room, so the guidance line under it
 * no longer touches the bar (VIS-17). Done steps and the current step share the
 * one brand accent; upcoming steps are a hairline track.
 */
export default function OnboardingStepBar({ currentStep, totalSteps }: OnboardingStepBarProps) {
  return (
    <View
      style={styles.container}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${currentStep} of ${totalSteps}`}
      accessibilityValue={{ min: 1, max: totalSteps, now: currentStep }}
    >
      {Array.from({ length: totalSteps }, (_, i) => {
        const step = i + 1;
        return (
          <View
            key={step}
            style={[styles.segment, step <= currentStep ? styles.segmentFilled : styles.segmentEmpty]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: scale(6),
    marginTop: verticalScale(8),
    marginBottom: responsiveSpacing.md,
    paddingHorizontal: responsivePadding.large,
  },
  segment: {
    flex: 1,
    height: verticalScale(3),
    borderRadius: responsiveBorderRadius.full,
  },
  segmentEmpty: {
    backgroundColor: colors.dark.border,
  },
  segmentFilled: {
    backgroundColor: colors.palette.primary,
  },
});
