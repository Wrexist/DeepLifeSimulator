import { uiPalette, typography, withAlpha, colors } from '@/lib/config/theme';
/**
 * RewardedAdModal - watch ad for a follower boost.
 *
 * 1-per-week cap enforced by `watchAdForFollowerBoost` via weeksLived.
 * Verified Pro triples the reward (50 → 150 followers).
 *
 * Deliberately NOT converted to `BaseModal`: this sheet must stay MOUNTED with
 * visible=false through the watch flow so the native `onDismiss` fires (see the
 * note above the return), and BaseModal does not forward that prop.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { logger } from '@/utils/logger';
import { X, Play, Users } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { adsAvailable, areAdsRemoved, runRewardedAd, isGranted } from '@/lib/ads/rewardedAd';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { watchAdForFollowerBoost, canBoostFollowersWithAd } from '@/contexts/game/actions/PulseActions';
import { PULSE_COLORS } from '../styles/pulseTheme';
import { pulseHaptics } from '../utils/pulseHaptics';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface RewardedAdModalProps {
  visible: boolean;
  onDismiss: () => void;
}

export default function RewardedAdModal({ visible, onDismiss }: RewardedAdModalProps) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const { gameState, setGameState, saveGame } = useGame();
  const { theme } = useTheme();

  const proActive = gameState.socialMedia?.verifiedPro?.active === true;
  const expectedFollowers = proActive ? 150 : 50;

  // Re-entrancy guard for rapid double-taps on the CTA.
  const busyRef = useRef(false);

  // Timers are tracked so unmount cancels them - a dismissal fallback must
  // never continue into runRewardedAd after the component is gone.
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const addTimer = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  };
  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      dismissResolver.current = null;
    };

  }, []);

  // Resolves when the sheet's NATIVE dismissal finishes (iOS Modal.onDismiss),
  // with a tracked-timer fallback (Android has no onDismiss) so a missed
  // callback can never strand the flow. Same pattern as AdRewardOrb.
  const dismissResolver = useRef<(() => void) | null>(null);
  const handleModalDismissed = useCallback(() => {
    dismissResolver.current?.();
    dismissResolver.current = null;
  }, []);
  const waitForDismissal = useCallback(() => {
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        dismissResolver.current = null;
        resolve();
      };
      dismissResolver.current = finish;
      addTimer(finish, 600); // covers the slide-down animation with margin
    });

  }, []);

  const handleWatch = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      // P0-4: show a rewarded video ad and grant the boost ONLY when the ad
      // reports the reward earned (or when there's no ad to show - dev / ad-free).
      // Granting with no ad in an ads-on build is a deceptive-UX (Apple 2.3.1) risk
      // and lost revenue. All that logic lives in the shared `runRewardedAd`.
      // REFUSE BEFORE THE AD PLAYS. `watchAdForFollowerBoost` enforces a
      // one-per-game-week cooldown, but it was only consulted AFTER the ad had
      // been presented - so a player who had already used the boost watched a
      // full rewarded video for nothing. Checking first costs them nothing and
      // costs us no impression that would have been wasted anyway.
      // 2026-07-30 audit UX-1.
      if (!canBoostFollowersWithAd(gameState)) {
        pulseHaptics.error();
        onDismiss();
        gameAlert(
          'Already boosted this week',
          'You have used your ad boost for this week. Come back next week.',
          [{ text: 'OK' }],
        );
        return;
      }

      const adsRemoved = areAdsRemoved(gameState);
      if (adsAvailable(adsRemoved)) {
        // A real fullscreen ad is about to present. Showing it over this open
        // RN Modal is unsupported by the ad SDK (iOS: the sheet vanishes but an
        // invisible modal window keeps eating touches - total freeze - and the
        // reward callback is lost). Dismiss the sheet FIRST and wait for the
        // native teardown to finish before the ad presents.
        onDismiss();
        await waitForDismissal();
      }
      let result: { success: boolean; message?: string } = { success: false };
      const outcome = await runRewardedAd(
        () => {
          result = watchAdForFollowerBoost(setGameState, gameState);
        },
        { adsRemoved, placement: 'pulse_boost' },
      );
      // Reward earned AND the weekly cooldown allowed the grant.
      if (isGranted(outcome) && result.success) {
        pulseHaptics.success();
        // Persist the committed grant - deferred one macrotask so the save
        // captures the post-setGameState state (repo post-commit convention).
        // Intentionally an UNTRACKED plain setTimeout (not addTimer): the unmount
        // cleanup clears tracked timers, and if PulseApp unmounts within this
        // macrotask a tracked save would be silently dropped - the grant would
        // then live only in memory until the next autosave. This save MUST
        // survive unmount; saveGame reads current state via a context ref, so
        // executing it after unmount is safe. All OTHER timers stay tracked.
        setTimeout(() => { void saveGame?.(); }, 0);
        onDismiss(); // no-op when the ads path already dismissed the sheet
      } else {
        pulseHaptics.error();
        // TELL THE PLAYER. This branch used to fire a haptic and drop
        // `result.message` on the floor - so someone who watched a full
        // 30-second ad and received nothing got a buzz and no explanation,
        // with the sheet already dismissed so there was nowhere to show one.
        // 2026-07-30 audit UX-1.
        gameAlert(
          isGranted(outcome) ? 'Boost not applied' : 'No reward',
          result.message ||
            (isGranted(outcome)
              ? 'The boost could not be applied right now.'
              : 'The ad did not finish, so no reward was earned. Nothing was charged.'),
          [{ text: 'OK' }],
        );
      }
    } catch (adErr) {
      // `runRewardedAd` can reject (SDK error, no fill path throwing). Without
      // this the failure UI below never ran and nothing was logged - the sheet
      // just closed. Review of UX-1.
      logger.error('[Pulse] Rewarded ad failed', adErr);
      pulseHaptics.error();
      gameAlert(
        'Ad unavailable',
        'The ad could not be shown right now. Nothing was charged - try again in a moment.',
        [{ text: 'OK' }],
      );
    } finally {
      busyRef.current = false;
    }

  }, [setGameState, gameState, onDismiss, saveGame, waitForDismissal]);

  // NOTE: no `if (!visible) return null` - the parent renders this component
  // unconditionally, and the Modal must STAY MOUNTED with visible=false during
  // the watch flow so its native onDismiss can fire (unmounting tears the
  // native modal down without the callback).

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onDismiss}
      onDismiss={handleModalDismissed}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={styles.header}>
            <Pressable
              onPress={onDismiss}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <X size={fontScale(22)} color={theme.text} />
            </Pressable>
          </View>

          <View style={[styles.heroBadge, { backgroundColor: PULSE_COLORS.accent }]}>
            <Play size={scale(32)} color={uiPalette.white} strokeWidth={2.4} fill={uiPalette.white} />
          </View>

          <Text style={[styles.title, { color: theme.text }]}>Watch an ad for followers</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Watch a short video ad to gain followers instantly.
          </Text>

          <View style={[styles.rewardCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rewardRow}>
              <Users size={fontScale(20)} color={PULSE_COLORS.accent} />
              <Text style={[styles.rewardValue, { color: theme.text }]}>
                +{expectedFollowers}
              </Text>
              <Text style={[styles.rewardLabel, { color: theme.textSecondary }]}>followers</Text>
            </View>
            {proActive ? (
              <Text style={[styles.proBoost, { color: PULSE_COLORS.verified }]}>
                Verified Pro: ×3 reward
              </Text>
            ) : null}
            <Text style={[styles.note, { color: theme.textMuted }]}>
              Once per in-game week.
            </Text>
          </View>

          <Pressable
            onPress={handleWatch}
            accessibilityRole="button"
            accessibilityLabel="Watch ad"
            style={({ pressed }) => [styles.cta, { backgroundColor: PULSE_COLORS.accent }, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Play size={fontScale(14)} color={uiPalette.white} fill={uiPalette.white} />
            <Text style={styles.ctaText}>Watch ad</Text>
          </Pressable>
        </View>
      </View>
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.6),
    justifyContent: 'flex-end',
    zIndex: Z_INDEX.MODAL,
  },
  sheet: {
    borderTopLeftRadius: scale(24),
    borderTopRightRadius: scale(24),
    padding: responsiveSpacing.lg,
    paddingBottom: responsiveSpacing.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  closeBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    width: scale(56),
    height: scale(56),
    borderRadius: scale(28),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: responsiveSpacing.md,
  },
  title: {
    fontSize: fontScale(22),
    fontWeight: typography.weight.bold,
  },  // the one headline in this sheet
  subtitle: {
    fontSize: fontScale(13),
    marginTop: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.lg,
  },
  rewardCard: {
    borderRadius: scale(14),
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    alignItems: 'flex-start',
    marginBottom: responsiveSpacing.lg,
    gap: 4,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  rewardValue: {
    fontSize: fontScale(28),
    fontWeight: '600',
  },
  rewardLabel: {
    fontSize: fontScale(13),
  },
  proBoost: {
    fontSize: fontScale(12),
    fontWeight: '600',
    marginTop: 2,
  },
  note: {
    fontSize: fontScale(11),
    marginTop: 4,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    minHeight: touchTargets.minimum,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: scale(14),
  },
  ctaText: {
    color: uiPalette.white,
    fontSize: fontScale(15),
    fontWeight: '600',
  },
});
