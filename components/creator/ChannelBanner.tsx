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
 * The name and the number sit UNDER the banner, on the canvas, beside the
 * avatar that overlaps the banner's bottom edge - the YouTube mobile channel
 * layout. They used to sit on the art inside the scrim band, and the quadratic
 * scrim is still light at the height of a kicker: over the bright lamp in the
 * key art "Subscribers" was unreadable (acceptance §4). The scrim stays on
 * the banner so the avatar ring has a dark edge to sit on; no text crosses
 * the art now.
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
export const BANNER_HEIGHT = scale(140);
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
    <View testID={testID} style={style}>
      <ImageBackground
        testID={`${testID}-art`}
        source={art}
        resizeMode="cover"
        resizeMethod="resize"
        style={styles.banner}
        accessibilityIgnoresInvertColors
      >
        <ImageScrim height={0.75} strength={scrim.image.strength} color={scrim.image.color} />
      </ImageBackground>
      <View style={styles.identityRow}>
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
        {/* On the canvas, below the art: legible whatever the key art is. */}
        <View style={styles.textCol} testID={`${testID}-identity`}>
          <Text style={styles.name} numberOfLines={1}>{channelName}</Text>
          <AppStage
            testID={stageTestID}
            hue={hue}
            number={{ value: subscribers, label: 'Subscribers', format: formatCount, testID: `${testID}-subscribers` }}
            style={styles.stage}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { height: BANNER_HEIGHT, overflow: 'hidden' },
  // The avatar overlaps the banner's bottom edge by half its height; the
  // text column starts below that edge, on the canvas.
  identityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: sp.md,
    paddingHorizontal: sp.md,
    marginTop: -BANNER_AVATAR_SIZE / 2,
  },
  avatarRing: {
    borderRadius: BANNER_AVATAR_SIZE,
    borderWidth: 2,
    borderColor: colors.dark.text,
    backgroundColor: elevation.inset.fill,
    overflow: 'hidden',
  },
  textCol: { flex: 1, minWidth: 0, paddingTop: BANNER_AVATAR_SIZE / 2 + sp.xs },
  name: { color: colors.dark.text, fontSize: fs.md, fontWeight: '600' },
  // No minimum height, no caption inset (the column already starts beside
  // the avatar).
  stage: { minHeight: 0, marginLeft: -sp.md },
});
