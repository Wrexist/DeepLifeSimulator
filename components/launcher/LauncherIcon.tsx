/**
 * LauncherIcon - one app icon on the home-screen grid (audit/S3.md §L1).
 *
 * A squircle straight on the canvas (no card behind it, the iOS home screen):
 * `ICON_SIZE` square, corner radius `ICON_RADIUS_RATIO` x size.
 *
 *   open      full colour.
 *   locked    the same icon at `LOCKED_OPACITY` under a grey wash (the
 *             desaturation), with a `LOCK_GLYPH` pt padlock at the bottom-right
 *             corner at full strength. No pill: the sheet a tap opens says
 *             what unlocks it.
 *   install   the app was seen locked earlier this session and is open now:
 *             it starts in the locked look, a ring of segments fills around it
 *             clockwise over `duration.celebrate`, then the wash lifts to full
 *             colour over `duration.fast` and the `levelUp` cue fires its
 *             success haptic with the sound OFF. Native driver, opacity only.
 *             Reduce Motion: the end state at once (the haptic still fires;
 *             it is not motion).
 *
 * The grey wash is a View over the art, not `tintColor` on the Image: a tint
 * replaces every pixel's colour, so the full-bleed icons would become a flat
 * grey squircle with no glyph, and the player could no longer tell the
 * locked apps apart.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Lock } from 'lucide-react-native';
import { accent, uiPalette } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cue } from '@/utils/cue';
import { scale } from '@/utils/scaling';

/** The icon square, in pt. */
export const ICON_SIZE = scale(60);
/** The squircle corner radius as a share of the size. */
export const ICON_RADIUS_RATIO = 0.225;
/** A locked icon's opacity. */
export const LOCKED_OPACITY = 0.35;
/** The grey wash over a locked icon, before `LOCKED_OPACITY` applies. */
export const LOCKED_WASH = 0.55;
/** The padlock glyph, in pt. */
export const LOCK_GLYPH = scale(14);
/** Segments in the install ring. */
export const INSTALL_SEGMENTS = 24;

const RING_GAP = scale(4);
const SEGMENT_W = scale(3);
const SEGMENT_H = scale(6);
const LOCK_DISC = LOCK_GLYPH + scale(8);

export interface LauncherIconProps {
  appId: string;
  source?: ImageSourcePropType | null;
  /** Lucide glyph for an app with no icon art. */
  Glyph: React.ComponentType<{ size?: number; color?: string }>;
  /** The catalogue brand tint behind the glyph (DeepMail). */
  tint?: string;
  locked: boolean;
  /** Play the install moment once (see the header). */
  installing?: boolean;
  onInstalled?: (appId: string) => void;
  darkMode: boolean;
}

export default function LauncherIcon({
  appId,
  source,
  Glyph,
  tint,
  locked,
  installing = false,
  onInstalled,
  darkMode,
}: LauncherIconProps) {
  const reducedMotion = useReducedMotion();
  // 0 = the locked look, 1 = full colour.
  const colour = useRef(new Animated.Value(locked || installing ? 0 : 1)).current;
  // 0..1 round the ring.
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!installing) {
      colour.setValue(locked ? 0 : 1);
      return undefined;
    }
    const finish = () => {
      cue('levelUp', { soundEnabled: false, key: `install-${appId}` });
      onInstalled?.(appId);
    };
    if (reducedMotion) {
      ring.setValue(1);
      colour.setValue(1);
      finish();
      return undefined;
    }
    colour.setValue(0);
    ring.setValue(0);
    const moment = Animated.sequence([
      Animated.timing(ring, {
        toValue: 1,
        duration: duration.celebrate,
        easing: easing.standard,
        useNativeDriver: true,
      }),
      Animated.timing(colour, {
        toValue: 1,
        duration: duration.fast,
        easing: easing.standard,
        useNativeDriver: true,
      }),
    ]);
    moment.start(({ finished }) => {
      if (finished) finish();
    });
    return () => moment.stop();
    // `onInstalled` is a fresh closure per parent render; the moment must not
    // restart because of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installing, locked, reducedMotion, appId]);

  const radius = ICON_SIZE * ICON_RADIUS_RATIO;
  const art = source ? (
    <Image
      testID={`launcher-icon-image-${appId}`}
      source={source}
      style={[styles.square, { borderRadius: radius }]}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View
      testID={`app-icon-fallback-${appId}`}
      style={[
        styles.square,
        styles.center,
        { borderRadius: radius, backgroundColor: tint ?? (darkMode ? uiPalette.raised : uiPalette.line) },
      ]}
    >
      <Glyph size={ICON_SIZE * 0.5} color={tint ? uiPalette.white : darkMode ? uiPalette.secondary : uiPalette.lightSecondary} />
    </View>
  );

  const dimmed = locked || installing;
  const ringBox = ICON_SIZE + RING_GAP * 2 + SEGMENT_H * 2;

  return (
    <View testID={`launcher-icon-${appId}`} style={styles.square}>
      <Animated.View
        testID={dimmed ? `launcher-icon-dim-${appId}` : undefined}
        style={[
          styles.square,
          { opacity: colour.interpolate({ inputRange: [0, 1], outputRange: [LOCKED_OPACITY, 1] }) },
        ]}
      >
        {art}
        {dimmed ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: radius,
                backgroundColor: uiPalette.muted,
                opacity: colour.interpolate({ inputRange: [0, 1], outputRange: [LOCKED_WASH, 0] }),
              },
            ]}
          />
        ) : null}
      </Animated.View>
      {installing ? (
        <Animated.View
          testID={`launcher-install-ring-${appId}`}
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: ringBox,
              height: ringBox,
              left: (ICON_SIZE - ringBox) / 2,
              top: (ICON_SIZE - ringBox) / 2,
              opacity: colour.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            },
          ]}
        >
          {Array.from({ length: INSTALL_SEGMENTS }, (_, i) => (
            <View
              key={i}
              style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${(i * 360) / INSTALL_SEGMENTS}deg` }] }]}
            >
              <Animated.View
                style={[
                  styles.segment,
                  {
                    opacity: ring.interpolate({
                      inputRange: [i / INSTALL_SEGMENTS, (i + 1) / INSTALL_SEGMENTS],
                      outputRange: [0, 1],
                      extrapolate: 'clamp',
                    }),
                  },
                ]}
              />
            </View>
          ))}
        </Animated.View>
      ) : null}
      {locked ? (
        <View testID={`launcher-lock-${appId}`} style={styles.appLockBadge} pointerEvents="none">
          <Lock size={LOCK_GLYPH} color={uiPalette.white} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  square: { width: ICON_SIZE, height: ICON_SIZE },
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
  segment: {
    alignSelf: 'center',
    width: SEGMENT_W,
    height: SEGMENT_H,
    borderRadius: SEGMENT_W / 2,
    backgroundColor: accent.brand,
  },
  /** The padlock on a locked icon, bottom-right, at full strength. */
  appLockBadge: {
    position: 'absolute',
    right: -scale(3),
    bottom: -scale(3),
    width: LOCK_DISC,
    height: LOCK_DISC,
    borderRadius: LOCK_DISC / 2,
    backgroundColor: uiPalette.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
