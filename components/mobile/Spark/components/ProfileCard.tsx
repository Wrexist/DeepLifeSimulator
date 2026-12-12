import { accent, colors, uiPalette, withAlpha } from '@/lib/config/theme';
/**
 * ProfileCard - single swipeable dating profile card.
 *
 * Used inside SwipeScreen's card stack. A Tinder portrait plate over a
 * Hinge-style prompt (audit/S3.md §A1):
 *
 *   - The top ~62% is the PLATE: the illustrated face (`CharacterAvatar`, which
 *     renders `VectorAvatar`) at scale(260), one ambient `Glow` in Spark rose
 *     behind the head, and an `ImageScrim` at the bottom carrying the name
 *     (28/600), the age (weight 400) and ONE meta line (distance, job). Text on
 *     the plate is the photo-card convention and is allowed here; it sits on
 *     the scrim at the plate's foot, never over the face.
 *   - Below the plate, the bio behind a tap-to-expand prompt. Expanded, it
 *     shows the whole bio and the chips (education, wealth, interests) and the
 *     plate gives up some height to make room.
 *   - LIKE / NOPE / SUPER stamps fade in with the drag distance the parent
 *     passes in.
 *
 * The drag/swipe gesture is handled by the parent (SwipeScreen) - this card
 * just renders. A tap on the prompt is not a drag: the parent's responder only
 * claims a move past 6 pt.
 */
import React, { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { scale, fontScale, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import { numberStyles, tier1Value } from '@/lib/config/hierarchy';
import Glow from '@/components/stage/Glow';
import ImageScrim from '@/components/ui/ImageScrim';
import { SPARK_COLORS, SPARK_CARD } from '../styles/sparkTheme';
import type { DatingProfile } from '@/lib/dating/datingProfiles';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

interface ProfileCardProps {
  profile: DatingProfile;
  /** 'like' stamp opacity (0-1) while dragging right - a pan interpolation or a number. */
  likeOpacity?: Animated.AnimatedInterpolation<number> | number;
  /** 'nope' stamp opacity (0-1) while dragging left. */
  nopeOpacity?: Animated.AnimatedInterpolation<number> | number;
  /** 'super' stamp opacity (0-1) while dragging up. */
  superOpacity?: Animated.AnimatedInterpolation<number> | number;
  /** True when this profile is flagged as a likely catfish. */
  catfishSuspected?: boolean;
}

const WEALTH_LABEL: Record<string, string> = {
  poor: 'Working class',
  average: 'Comfortable',
  wealthy: 'Wealthy',
  millionaire: 'Millionaire',
};

const AVATAR_SIZE = scale(SPARK_CARD.avatarSize);
const GLOW_SIZE = scale(SPARK_CARD.glowSize);
const AVATAR_TOP = scale(12);
/** Height of the name + meta block on the scrim, which the face must clear. */
const IDENTITY_BLOCK = scale(70);
/** Text on the plate's scrim: white and a softer white. */
const ON_PLATE = colors.dark.text;
const ON_PLATE_SOFT = colors.dark.textSecondary;
const CHIP_FILL = withAlpha(uiPalette.white, 0.1);

export default function ProfileCard({
  profile, likeOpacity, nopeOpacity, superOpacity, catfishSuspected,
}: ProfileCardProps) {
  const { isDark } = useTheme();
  const [expanded, setExpanded] = useState(false);
  // The face must end above the name on the scrim. On a short phone the plate
  // is shorter than the 260 pt face plus the name block, so the face shrinks
  // to fit the plate (Stage 7C screenshot: the name sat across the mouth).
  const [plateH, setPlateH] = useState(0);
  const faceSize = plateH > 0 ? Math.max(scale(120), Math.min(AVATAR_SIZE, plateH - AVATAR_TOP - IDENTITY_BLOCK)) : AVATAR_SIZE;
  const plateFlex = expanded ? SPARK_CARD.plateShareExpanded : SPARK_CARD.plateShare;

  const chips = [
    profile.education,
    WEALTH_LABEL[profile.wealth] ?? profile.wealth,
    ...profile.interests.slice(0, 4),
  ].filter(Boolean);

  return (
    // Anatomy: outer carries the L2 glass shadow + radius + border + solid fill;
    // inner clips the artwork/overlays (never put overflow:hidden on the shadow view).
    <View
      style={[
        getGlassCard(isDark, 12),
        styles.card,
        {
          // Artwork cards retain their navy field in either app theme.
          backgroundColor: colors.dark.surface,
          borderColor: colors.dark.border,
        },
      ]}
    >
      <View style={styles.cardInner}>
        {/* The portrait plate. */}
        <View
          testID="spark-card-plate"
          style={[styles.plate, { flex: plateFlex }]}
          onLayout={(e) => setPlateH(e.nativeEvent.layout.height)}
        >
          <Glow
            testID="spark-card-glow"
            size={GLOW_SIZE}
            hue={SPARK_COLORS.accent}
            intensity="ambient"
            style={styles.glow}
          />
          <View style={styles.avatar} pointerEvents="none">
            <CharacterAvatar
              seed={profile.id}
              sex={profile.gender}
              age={profile.age}
              size={faceSize}
              backdrop={false}
              circular={false}
            />
          </View>

          <ImageScrim height={0.5} strength={0.85} />

          {/* Identity on the scrim, at the plate's foot - below the face. */}
          <View testID="spark-card-identity" style={styles.identity} pointerEvents="none">
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>
                {profile.name}
              </Text>
              <Text style={styles.age}>{profile.age}</Text>
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {`${profile.distance} mi away · ${profile.job}`}
            </Text>
          </View>

          {/* Catfish suspicion chip */}
          {catfishSuspected ? (
            <View style={styles.catfishChip}>
              <AlertCircle size={fontScale(12)} color={uiPalette.white} strokeWidth={2.4} />
              <Text style={styles.catfishChipText}>Suspicious profile</Text>
            </View>
          ) : null}
        </View>

        {/* Hinge-style prompt: bio and chips behind a tap. */}
        <Pressable
          testID="spark-card-prompt"
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? `Hide ${profile.name}'s profile` : `Read ${profile.name}'s profile`}
          style={[styles.prompt, { flex: 100 - plateFlex }]}
        >
          <View style={styles.promptHead}>
            <Text style={styles.promptLabel}>About me</Text>
            {expanded ? (
              <ChevronUp size={fontScale(16)} color={ON_PLATE_SOFT} />
            ) : (
              <ChevronDown size={fontScale(16)} color={ON_PLATE_SOFT} />
            )}
          </View>
          <Text style={styles.bio} numberOfLines={expanded ? undefined : 2}>
            {profile.bio}
          </Text>
          {expanded ? (
            <View testID="spark-card-chips" style={styles.chips}>
              {chips.map((chip) => (
                <View key={chip} style={styles.chip}>
                  <Text style={styles.chipText}>{chip}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </Pressable>

        {/* Drag stamps. Rendered whenever a driver is supplied and faded by
            it: the old `> 0` gate compared an Animated node to a number,
            which is always false, so these never drew at all (Program 3
            logged them as dead; they were broken, not unused). */}
        {likeOpacity !== undefined ? (
          <Animated.View style={[styles.stamp, styles.stampLike, { opacity: likeOpacity }]} pointerEvents="none">
            <Text style={[styles.stampText, { color: SPARK_COLORS.success }]}>LIKE</Text>
          </Animated.View>
        ) : null}
        {nopeOpacity !== undefined ? (
          <Animated.View style={[styles.stamp, styles.stampNope, { opacity: nopeOpacity }]} pointerEvents="none">
            <Text style={[styles.stampText, { color: accent.dangerText }]}>NOPE</Text>
          </Animated.View>
        ) : null}
        {superOpacity !== undefined ? (
          <Animated.View style={[styles.stamp, styles.stampSuper, { opacity: superOpacity }]} pointerEvents="none">
            <Text style={[styles.stampText, { color: SPARK_COLORS.superLike }]}>SUPER</Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: responsiveBorderRadius['2xl'],
    borderWidth: 1,
  },
  cardInner: {
    flex: 1,
    borderRadius: responsiveBorderRadius['2xl'],
    overflow: 'hidden',
  },
  plate: {
    overflow: 'hidden',
    alignItems: 'center',
    backgroundColor: colors.dark.surfaceElevated,
  },
  // Centred on the avatar's head (the art frames the head at the box centre).
  glow: {
    position: 'absolute',
    top: AVATAR_TOP + AVATAR_SIZE / 2 - GLOW_SIZE / 2,
    alignSelf: 'center',
  },
  avatar: {
    position: 'absolute',
    top: AVATAR_TOP,
    alignSelf: 'center',
  },
  identity: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.sm,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: responsiveSpacing.sm,
  },
  // The card's one headline: 28/600.
  name: {
    ...tier1Value,
    fontVariant: undefined,
    color: ON_PLATE,
    flexShrink: 1,
  },
  age: {
    ...numberStyles.large,
    fontWeight: '400',
    color: ON_PLATE,
  },
  meta: {
    color: ON_PLATE_SOFT,
    fontSize: fontScale(13),
  },
  catfishChip: {
    position: 'absolute',
    top: scale(16),
    left: scale(16),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: withAlpha(accent.danger, 0.85),
  },
  catfishChipText: {
    color: uiPalette.white,
    fontSize: fontScale(11),
    fontWeight: '600',
  },
  prompt: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.sm,
    gap: responsiveSpacing.xs,
    overflow: 'hidden',
  },
  promptHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  promptLabel: {
    color: ON_PLATE_SOFT,
    fontSize: fontScale(12),
    fontWeight: '500',
  },
  bio: {
    color: ON_PLATE,
    fontSize: fontScale(15),
    lineHeight: fontScale(20),
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: responsiveSpacing.xs,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: CHIP_FILL,
  },
  chipText: {
    color: ON_PLATE,
    fontSize: fontScale(12),
    fontWeight: '500',
  },
  stamp: {
    position: 'absolute',
    top: scale(40),
    paddingHorizontal: scale(20),
    paddingVertical: scale(8),
    borderRadius: scale(8),
    borderWidth: 4,
  },
  stampLike: {
    left: scale(24),
    transform: [{ rotate: '-15deg' }],
    borderColor: SPARK_COLORS.success,
  },
  stampNope: {
    right: scale(24),
    transform: [{ rotate: '15deg' }],
    borderColor: accent.dangerText,
  },
  stampSuper: {
    alignSelf: 'center',
    left: '50%',
    marginLeft: scale(-50),
    borderColor: SPARK_COLORS.superLike,
  },
  stampText: {
    fontSize: fontScale(28),
    fontWeight: '600',
    letterSpacing: 2,
  },
});
