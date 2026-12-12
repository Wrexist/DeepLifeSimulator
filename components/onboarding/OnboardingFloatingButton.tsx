import React from 'react';
import Button from '@/components/ui/Button';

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
  return (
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
  );
}
