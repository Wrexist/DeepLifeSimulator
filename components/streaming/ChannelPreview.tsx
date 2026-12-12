/**
 * ChannelPreview - the Streaming app's stage (S3 §B6, Stage 7 wave D).
 *
 * Twitch's channel page leads with the channel's video player: dark and badged
 * OFFLINE when nobody is broadcasting, the live picture with a red LIVE pill
 * and a viewer count when someone is. Here that player IS the stage, and
 * OFFLINE / LIVE is its state, not a separate card:
 *
 *   offline  the category art under a deep scrim, a quiet OFFLINE (or PREVIEW)
 *            pill, the title and one meta line.
 *   live     the scrim lifts (the picture brightens), the pill turns red and
 *            says LIVE, and the viewer count is a `NumberHero` that counts up
 *            from its last value on every commit of the broadcast.
 *
 * Going live (`live` false -> true while mounted) plays ONE moment: the LIVE
 * pill pulses once (scale up and back, `duration.fast` each way) and a single
 * glow breath (the brand pool rises and fades over `reveal` + `celebrate`).
 * No `Animated.loop`, nothing idles. Reduce Motion: no pulse and no breath;
 * the brighter live state still applies (it is a state, not motion). Native
 * driver throughout.
 *
 * Text over art is the platform's DNA here (Twitch's player chrome) and stays
 * on the scrim: pills in the top band, the title and numbers in the bottom band.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import NumberHero from '@/components/ui/NumberHero';
import ImageScrim from '@/components/ui/ImageScrim';
import Glow from '@/components/stage/Glow';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { accent, colors, elevation, scrim, uiPalette, withAlpha } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  responsiveBorderRadius as br,
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  scale,
} from '@/utils/scaling';

/** Scrim strength per state: the live picture is brighter. */
export const PREVIEW_SCRIM = { offline: 0.86, live: 0.6 } as const;
/** The go-live pulse: the pill's peak scale. */
export const LIVE_PULSE_SCALE = 1.18;
/** The preview's height (a ~16:9 player on a phone). */
export const PREVIEW_HEIGHT = scale(176);

/** True exactly when a mounted preview turns live (and motion is allowed). */
export function shouldPulseLive(wasLive: boolean, isLive: boolean, reducedMotion: boolean): boolean {
  return !wasLive && isLive && !reducedMotion;
}

export interface ChannelPreviewProps {
  art: ImageSourcePropType;
  live: boolean;
  /** Category / game on the bottom band. */
  title: string;
  /** Live viewers: a counting `NumberHero` while live. */
  viewers?: number;
  /** The quiet pill's word when offline (default `OFFLINE`). */
  offlineLabel?: string;
  /** Top-right chip (setup tier, date). */
  topRight?: React.ReactNode;
  /** One line under the title (elapsed / chat, the category hint). */
  meta?: React.ReactNode;
  /** The brand hue of the go-live glow breath. */
  hue: string;
  testID?: string;
}

const fmtCount = (n: number) => formatMoney(Math.round(n || 0), false);

export default function ChannelPreview({
  art,
  live,
  title,
  viewers,
  offlineLabel = 'OFFLINE',
  topRight,
  meta,
  hue,
  testID = 'stream-preview',
}: ChannelPreviewProps) {
  const reduced = useReducedMotion();
  const pill = useRef(new Animated.Value(1)).current;
  const breath = useRef(new Animated.Value(0)).current;
  const wasLive = useRef(live);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const pulse = shouldPulseLive(wasLive.current, live, reduced);
    wasLive.current = live;
    if (!pulse) return undefined;
    pill.setValue(1);
    breath.setValue(0);
    const moment = Animated.parallel([
      Animated.sequence([
        Animated.timing(pill, { toValue: LIVE_PULSE_SCALE, duration: duration.fast, easing: easing.emphasized, useNativeDriver: true }),
        Animated.timing(pill, { toValue: 1, duration: duration.fast, easing: easing.standard, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: duration.reveal, easing: easing.emphasized, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: duration.celebrate, easing: easing.standard, useNativeDriver: true }),
      ]),
    ]);
    moment.start();
    return () => moment.stop();
  }, [live, reduced, pill, breath]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View testID={testID} style={styles.frame} onLayout={onLayout}>
      <Image source={art} style={styles.fill} resizeMode="cover" resizeMethod="resize" accessible={false} />
      <ImageScrim height={1} strength={live ? PREVIEW_SCRIM.live : PREVIEW_SCRIM.offline} color={scrim.image.color} />
      {width > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.breath, { opacity: breath }]} testID={`${testID}-breath`}>
          {/* Sized to the frame's SHORT side so the pool's rim fades out
              inside the box (the clipped-band lesson, 2026-12-11). */}
          <Glow size={Math.min(width, PREVIEW_HEIGHT)} hue={hue} intensity="active" />
        </Animated.View>
      ) : null}
      <View style={styles.topRow}>
        <Animated.View
          testID={`${testID}-pill`}
          accessible
          accessibilityRole="text"
          accessibilityLabel={live ? 'Live now' : offlineLabel.toLowerCase()}
          style={[
            styles.pill,
            { backgroundColor: live ? accent.danger : withAlpha(elevation.inset.fill, 0.78) },
            { transform: [{ scale: pill }] },
          ]}
        >
          <Text style={styles.pillText}>{live ? 'LIVE' : offlineLabel}</Text>
        </Animated.View>
        {topRight}
      </View>
      <View style={styles.bottom}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {live && typeof viewers === 'number' ? (
          <NumberHero
            testID={`${testID}-viewers`}
            value={viewers}
            label="WATCHING"
            format={fmtCount}
            size="medium"
            countUp
          />
        ) : null}
        {meta}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: PREVIEW_HEIGHT,
    borderRadius: br['2xl'],
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundColor: elevation.inset.fill,
  },
  fill: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  breath: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: sp.sm },
  pill: { paddingHorizontal: sp.sm, paddingVertical: scale(4), borderRadius: br.sm },
  pillText: { fontSize: fs.xs, fontWeight: '600', color: uiPalette.white, letterSpacing: 0.6 },
  bottom: { padding: sp.md, gap: sp.xs },
  title: { fontSize: fs.xl, fontWeight: '600', color: colors.dark.text },
});
