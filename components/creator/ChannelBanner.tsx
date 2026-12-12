/**
 * ChannelBanner - YouVideo's Channel tab header (S3 §B5, Stage 7 wave D).
 *
 * The YouTube channel page convention: a full-bleed banner of the channel's
 * own key art (the `media-v2` family the composer's draft thumbnail already
 * uses; content art is exempt from the studio-night rig), an image scrim, the
 * player's avatar sitting on the banner, and the subscriber count as the
 * headline number. The number is the app's `AppStage` caption (number-only,
 * the brand-red pool), placed INSIDE the banner's scrim band, so YouVideo
 * keeps one stage per tab and the pool glows behind the number on the
 * banner instead of in a separate band below it.
 *
 * Text over art is allowed here ONLY because it is the platform's own DNA, and
 * then only on the scrim: the name and the number sit in the darkened lower
 * band, to the RIGHT of the avatar, so they never cross a face (the avatar's or
 * one in the art's lit upper half). Everything else about the channel stays
 * below the banner as one muted line.
 *
 * Full-bleed inside a padded ScrollView: the caller passes the negative
 * horizontal margin it uses for its stage (`style`).
 */
import React from 'react';
import {
  ImageBackground,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import type { AvatarSource } from '@/lib/avatar/resolve';
import AppStage from '@/components/stage/AppStage';
import ImageScrim from '@/components/ui/ImageScrim';
import { colors, elevation, scrim } from '@/lib/config/theme';
import { responsiveFontSize as fs, responsiveSpacing as sp, scale } from '@/utils/scaling';

/** Banner height: a 3:1-ish band on a phone, the YouTube mobile banner ratio. */
export const BANNER_HEIGHT = scale(176);
export const BANNER_AVATAR_SIZE = scale(56);

export interface ChannelBannerProps {
  art: ImageSourcePropType;
  channelName: string;
  subscribers: number;
  /** The player's profile (stored avatar config, legacy id or just a name). */
  profile?: AvatarSource | null;
  /** The brand hue of the stage pool behind the number. */
  hue: string;
  /** The number's stage (one per tab). */
  stageTestID?: string;
  age?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const formatCount = (n: number) => Math.round(n).toLocaleString('en-US');

export default function ChannelBanner({
  art,
  channelName,
  subscribers,
  profile,
  hue,
  stageTestID = 'youvideo-stage',
  age,
  style,
  testID = 'youvideo-banner',
}: ChannelBannerProps) {
  return (
    <ImageBackground
      testID={testID}
      source={art}
      resizeMode="cover"
      resizeMethod="resize"
      style={[styles.banner, style]}
      accessibilityIgnoresInvertColors
    >
      <ImageScrim height={0.75} strength={scrim.image.strength} color={scrim.image.color} />
      <View style={styles.bottomRow}>
        <View style={styles.avatarRing} testID={`${testID}-avatar`}>
          <CharacterAvatar
            source={profile ?? undefined}
            seed={profile?.name ?? channelName}
            sex={profile?.sex}
            age={age}
            size={BANNER_AVATAR_SIZE}
            circular
          />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.name} numberOfLines={1}>{channelName}</Text>
          <AppStage
            testID={stageTestID}
            hue={hue}
            number={{ value: subscribers, label: 'SUBSCRIBERS', format: formatCount, testID: `${testID}-subscribers` }}
            style={styles.stage}
          />
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  banner: { height: BANNER_HEIGHT, justifyContent: 'flex-end', overflow: 'hidden' },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: sp.md,
    paddingHorizontal: sp.md,
    paddingBottom: sp.xs,
  },
  avatarRing: {
    borderRadius: BANNER_AVATAR_SIZE,
    borderWidth: 2,
    borderColor: colors.dark.text,
    backgroundColor: elevation.inset.fill,
    overflow: 'hidden',
  },
  textCol: { flex: 1, minWidth: 0 },
  name: { color: colors.dark.text, fontSize: fs.md, fontWeight: '600' },
  // The stage sits in the scrim band: no minimum height, no caption inset
  // (the column already starts beside the avatar).
  stage: { minHeight: 0, marginLeft: -sp.md },
});
