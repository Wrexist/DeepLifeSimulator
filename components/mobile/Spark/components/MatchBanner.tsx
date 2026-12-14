import { uiPalette, typography, withAlpha } from '@/lib/config/theme';
/**
 * MatchBanner - celebratory full-screen overlay when a match lands.
 *
 * Two avatars slide in from either side (`duration.reveal`,
 * `easing.emphasized`), the flame between them does ONE scale pulse as they
 * meet, then everything is still: no animation is left running while the
 * banner is up (audit/S3.md §A1). Reduce Motion: the faces and flame are
 * simply there. "It's a match!" headline and a CTA to message the new match;
 * dismissed on tap.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, MessageCircle, X } from 'lucide-react-native';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import type { AvatarSource } from '@/lib/avatar/resolve';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { duration, easing, PRESSED_OPACITY } from '@/lib/config/motion';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { SPARK_COLORS, SPARK_MOTION } from '../styles/sparkTheme';

/** How far each face starts off-centre before it slides in. */
const FACE_SLIDE = scale(120);
/** The flame's one pulse: up to this scale and back. */
export const FLAME_PULSE_PEAK = 1.15;


interface MatchBannerProps {
  visible: boolean;
  partnerName: string;
  /** Remote URI for the partner's photo (degrades to an initial on load fail). */
  partnerPhoto?: string;
  /**
   * The dating profile behind the match. Takes precedence over `partnerPhoto`:
   * profiles no longer carry a photo URI, their face is derived from the id.
   */
  partnerFace?: { id: string; gender?: string; age?: number };
  playerPhoto?: string;
  /**
   * The player's own character. `userProfile.profilePhoto` is never set in
   * play, so without this the player's side was a grey "Y" disc next to the
   * match's real face (PLAY-9). Used whenever there is no photo.
   */
  playerFace?: { source: AvatarSource; seed?: string; sex?: string; age?: number };
  onMessage: () => void;
  onDismiss: () => void;
}

export default function MatchBanner({
  visible, partnerName, partnerPhoto, partnerFace, playerPhoto, playerFace, onMessage, onDismiss,
}: MatchBannerProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  // 0 = faces off to the sides, 1 = met in the middle.
  const meet = useRef(new Animated.Value(0)).current;
  const flameScale = useRef(new Animated.Value(1)).current;

  const reduced = useReducedMotion();
  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      meet.setValue(0);
      flameScale.setValue(1);
      return undefined;
    }
    if (reduced) {
      opacity.setValue(1);
      meet.setValue(1);
      flameScale.setValue(1);
      return undefined;
    }
    // One sequence, run once: fade + faces slide in together, then the flame
    // pulses once as they meet. Nothing loops, so nothing needs pausing.
    const entrance = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: SPARK_MOTION.matchCelebration,
        useNativeDriver: true,
      }),
      Animated.timing(meet, {
        toValue: 1,
        duration: duration.reveal,
        easing: easing.emphasized,
        useNativeDriver: true,
      }),
    ]);
    const pulse = Animated.sequence([
      Animated.delay(duration.reveal),
      Animated.timing(flameScale, {
        toValue: FLAME_PULSE_PEAK,
        duration: duration.reveal / 2,
        easing: easing.emphasized,
        useNativeDriver: true,
      }),
      Animated.timing(flameScale, {
        toValue: 1,
        duration: duration.reveal / 2,
        easing: easing.emphasized,
        useNativeDriver: true,
      }),
    ]);
    entrance.start();
    pulse.start();
    return () => {
      entrance.stop();
      pulse.stop();
    };
  }, [visible, opacity, meet, flameScale, reduced]);

  const leftX = meet.interpolate({ inputRange: [0, 1], outputRange: [-FACE_SLIDE, 0] });
  const rightX = meet.interpolate({ inputRange: [0, 1], outputRange: [FACE_SLIDE, 0] });

  if (!visible) return null;

  return (
    <Animated.View style={[styles.root, { opacity }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: SPARK_COLORS.accent }]}
      />

      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Close match banner"
        hitSlop={8}
        style={({ pressed }) => [styles.close, pressed && { opacity: PRESSED_OPACITY }]}
      >
        <X size={fontScale(22)} color={uiPalette.white} />
      </Pressable>

      <View style={styles.avatarsRow}>
        <Animated.View testID="spark-match-face-player" style={[styles.avatarWrap, { transform: [{ translateX: leftX }] }]}>
          {playerFace && !playerPhoto ? (
            <CharacterAvatar
              source={playerFace.source}
              seed={playerFace.seed}
              sex={playerFace.sex}
              age={playerFace.age ?? 25}
              size={AVATAR_SIZE}
            />
          ) : (
            /* R5-A: degrade to initial letter on load failure. */
            <ImageWithFallback uri={playerPhoto} fallback="Y" style={styles.avatar} />
          )}
        </Animated.View>

        <Animated.View testID="spark-match-flame" style={[styles.flameWrap, { transform: [{ scale: flameScale }] }]}>
          <Flame size={scale(56)} color={uiPalette.white} fill={uiPalette.white} />
        </Animated.View>

        <Animated.View testID="spark-match-face-partner" style={[styles.avatarWrap, { transform: [{ translateX: rightX }] }]}>
          {partnerFace ? (
            <CharacterAvatar
              seed={partnerFace.id}
              sex={partnerFace.gender}
              age={partnerFace.age ?? 25}
              size={AVATAR_SIZE}
            />
          ) : (
            <ImageWithFallback uri={partnerPhoto} fallback={partnerName} style={styles.avatar} />
          )}
        </Animated.View>
      </View>

      <Text style={styles.title}>It's a match</Text>
      <Text style={styles.subtitle}>You and {partnerName} liked each other</Text>

      <View style={styles.ctaRow}>
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Keep swiping"
          style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Text style={styles.btnSecondaryText}>Keep swiping</Text>
        </Pressable>
        <Pressable
          onPress={onMessage}
          accessibilityRole="button"
          accessibilityLabel={`Message ${partnerName}`}
          style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.85 }]}
        >
          <MessageCircle size={fontScale(16)} color={SPARK_COLORS.accent} strokeWidth={2.4} />
          <Text style={[styles.btnPrimaryText, { color: SPARK_COLORS.accent }]}>Send a message</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const AVATAR_SIZE = scale(110);

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.xl,
    zIndex: Z_INDEX.MODAL,
  },
  close: {
    position: 'absolute',
    top: scale(48),
    right: scale(24),
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(-16),
    marginBottom: responsiveSpacing.lg,
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 3,
    borderColor: uiPalette.white,
    overflow: 'hidden',
    backgroundColor: withAlpha(uiPalette.white, 0.15),
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: AVATAR_SIZE / 2,
  },
  flameWrap: {
    width: scale(64),
    height: scale(64),
    borderRadius: scale(32),
    backgroundColor: withAlpha(uiPalette.white, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: scale(-12),
    zIndex: 2,
  },
  // The one headline on this screen - the only heavy weight left in Spark.
  title: {
    color: uiPalette.white,
    fontSize: fontScale(36),
    fontWeight: typography.weight.bold,
  },
  subtitle: {
    color: withAlpha(uiPalette.white, 0.92),
    fontSize: fontScale(15),
    marginTop: 6,
    marginBottom: responsiveSpacing.xl,
    textAlign: 'center',
  },
  ctaRow: {
    width: '100%',
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
  },
  btnSecondary: {
    flex: 1,
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.md,
    borderRadius: scale(14),
    borderWidth: 1.5,
    borderColor: withAlpha(uiPalette.white, 0.6),
    alignItems: 'center',
  },
  btnSecondaryText: {
    color: uiPalette.white,
    fontSize: fontScale(14),
    fontWeight: '600',
  },
  btnPrimary: {
    flex: 1.4,
    minHeight: touchTargets.minimum,
    paddingVertical: responsiveSpacing.md,
    borderRadius: scale(14),
    backgroundColor: uiPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  btnPrimaryText: {
    fontSize: fontScale(14),
    fontWeight: '600',
  },
});
