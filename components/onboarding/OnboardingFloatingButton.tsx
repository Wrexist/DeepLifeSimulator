import React from 'react';
import { StyleSheet, View } from 'react-native';
import Button from '@/components/ui/Button';
import { glassOpaque, radius } from '@/lib/config/theme';

interface OnboardingFloatingButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /**
   * Optional trailing icon for the ENABLED state. Never shown while disabled
   * or loading: a live-looking glyph on an inactive button read as tappable
   * (VIS-18).
   */
  icon?: React.ReactNode;
}

/**
 * The one onboarding CTA (Intro, Scenarios, Create Character, Perks, Save
 * Slots): THE primary `Button` at `lg`, full width (S1 O8). It used to be a
 * hand-rolled fill with its own disabled skin; now it is the system button,
 * so the onboarding steps and the game share one primary. Disabled is the
 * Button's own inert state (half opacity, `accessibilityState.disabled`), no
 * trailing icon, no shadow. Handlers own the action haptic, so the press cue
 * is silenced here to avoid doubling it.
 *
 * Put it in an `OnboardingFooterBar` so content scrolls under a bar, not
 * under a floating button.
 */
export default function OnboardingFloatingButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  icon,
}: OnboardingFloatingButtonProps) {
  const inert = disabled || loading;
  // OSM-10: the disabled Button is half opacity, and the footer bar is
  // translucent glass, so the card text scrolling under it read through the
  // label ("Social Butterfly" behind "Continue to identity"). An opaque plate
  // of the bar's own colour sits behind the button; the bar stays glass.
  return (
    <View style={styles.plate} testID="onboarding-cta-plate">
      <Button
        testID="onboarding-cta"
        label={title}
        onPress={onPress}
        emphasis="primary"
        size="lg"
        fullWidth
        disabled={disabled}
        loading={loading}
        cue={null}
        iconRight={!inert && icon ? icon : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    alignSelf: 'stretch',
    borderRadius: radius.control,
    backgroundColor: glassOpaque.bar,
  },
});
