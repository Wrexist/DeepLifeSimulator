import { actionColors, uiPalette } from '@/lib/config/theme';
/**
 * WatchAdRewardButton - a reusable, self-contained "watch ad → reward" CTA that
 * any in-app screen can drop in to offer an optional rewarded ad.
 *
 * Behaviour:
 *  - When the player owns Remove Ads / DeepLife+ (`areAdsRemoved`) it still
 *    renders, as an "Ad-free perk" with no ad copy, and grants directly (BAL-2):
 *    paying to remove ads must not cost the player the bonus. Same gate and
 *    same `disabled` cooldown as the ad version.
 *  - On press, funnels through the shared `runRewardedAd` helper: shows a real
 *    rewarded video when AdMob is live, otherwise grants directly. The `onReward`
 *    mutation runs ONLY when the reward is actually earned.
 *  - Guards against double-taps while an ad is in flight, and can be `disabled`
 *    (e.g. a once-per-week cooldown) with its own label.
 */
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Play } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { areAdsRemoved, runRewardedAd, isGranted } from '@/lib/ads/rewardedAd';
import { adFreePerkCtaLabel } from '@/lib/ads/orbGates';
import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import { haptic } from '@/utils/haptics';


// Matches the lucide-react-native icon call signature we rely on here.
type IconComponent = React.ComponentType<{
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
}>;

/**
 * PLACEMENT CONSTRAINT: never render this button inside a react-native
 * `Modal`. It presents a fullscreen ad directly on tap, and showing an ad over
 * an open RN Modal is unsupported by the ad SDK (iOS freezes with an invisible
 * touch-blocking modal window and the reward is lost - see `adsAvailable` in
 * lib/ads/rewardedAd.ts). Modal hosts must dismiss their sheet first and run
 * the ad themselves, like AdRewardOrb / Pulse RewardedAdModal do.
 */
interface WatchAdRewardButtonProps {
  /** Primary CTA text, e.g. "Watch ad → cash bonus". */
  label: string;
  /** Optional secondary line, e.g. "+$500 to your wallet". */
  sublabel?: string;
  /** Applies the reward. Called exactly once, only when the ad is earned. */
  onReward: () => void;
  /** Optional side-effect after a successful grant (e.g. queue a save). */
  onGranted?: () => void;
  /** Leading icon. Defaults to a Play glyph. */
  icon?: IconComponent;
  /** When true, the button is shown but not tappable (e.g. cooldown). */
  disabled?: boolean;
  /** Label to show while disabled, e.g. "Come back next week". */
  disabledLabel?: string;
  /** Names this surface in ad analytics (`ad_shown.placement`). */
  placement?: string;
  style?: StyleProp<ViewStyle>;
}

export default function WatchAdRewardButton({
  label,
  sublabel,
  onReward,
  onGranted,
  icon: Icon = Play,
  disabled = false,
  disabledLabel,
  placement = 'reward_button',
  style,
}: WatchAdRewardButtonProps) {
  const { gameState } = useGame();
  const [busy, setBusy] = useState(false);

  const adsRemoved = areAdsRemoved(gameState);

  const handlePress = useCallback(async () => {
    if (busy || disabled) return;
    setBusy(true);
    haptic.medium();
    try {
      const outcome = await runRewardedAd(onReward, { adsRemoved, placement });
      if (isGranted(outcome)) {
        haptic.success();
        onGranted?.();
      } else {
        haptic.error(); // no-fill / error - reward NOT granted
      }
    } finally {
      setBusy(false);
    }
  }, [busy, disabled, adsRemoved, onReward, onGranted, placement]);

  // A paid ad-free player keeps the bonus as a perk (BAL-2, the MON-5 rule the
  // orb and the daily doubler already follow): same pill, no ad copy, and
  // `runRewardedAd` grants directly because `adsRemoved` is passed through.
  // It used to return null here, so a Remove Ads buyer could never claim it.
  const ctaLabel = adsRemoved ? adFreePerkCtaLabel(label) : label;
  const inactive = disabled || busy;
  // One accent (VIS2-7): a flat primary fill like GradientButton's primary,
  // not the indigo gradient this pill used to carry. Muted while inactive.
  const fill = inactive ? uiPalette.muted : actionColors.primary;
  const primaryText = busy
    ? (adsRemoved ? 'Claiming…' : 'Loading ad…')
    : disabled && disabledLabel ? disabledLabel : ctaLabel;

  return (
    <Pressable
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={ctaLabel}
      accessibilityState={{ disabled: inactive, busy }}
      style={[styles.wrap, style]}
    >
      <View style={[styles.fill, { backgroundColor: fill }]}>
        <Icon size={fontScale(18)} color={uiPalette.white} strokeWidth={2.3} fill={Icon === Play ? uiPalette.white : 'none'} />
        <View style={styles.textWrap}>
          <Text style={styles.label} numberOfLines={1}>{primaryText}</Text>
          {sublabel && !busy ? (
            <Text style={styles.sublabel} numberOfLines={1}>{sublabel}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: scale(14),
    overflow: 'hidden',
  },
  fill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  textWrap: {
    flex: 1,
  },
  label: {
    color: uiPalette.white,
    fontSize: fontScale(14),
    fontWeight: '800',
  },
  sublabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: fontScale(11),
    fontWeight: '600',
    marginTop: 1,
  },
});
