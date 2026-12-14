import { uiPalette, radius } from '@/lib/config/theme';
/**
 * StoriesRail - horizontal scroller above the feed.
 *
 * Shows: your own live status (when streaming), then NPCs with high
 * relationship scores as "story" bubbles. Tap your own bubble to go live;
 * tap an NPC bubble to open their profile / DMs (future).
 *
 * Every bubble is a generated face (one people style): an initials-disc URL
 * counts as no photo, and every bubble has a seed, so no letter disc remains.
 * The live ring's pulse is the rail's only loop, and it runs only while
 * `useAmbientActive` is true (focused, foregrounded, Reduce Motion off).
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Radio, Plus } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import { PULSE_COLORS, PULSE_MOTION } from '../styles/pulseTheme';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import type { AvatarSource } from '@/lib/avatar/resolve';
import type { NpcStoryTarget } from '../modals/NpcProfileSheet';
import { pulseAuthorPhoto } from '../utils/pulsePresentation';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/** Social media starts at 13; a child under that has no stories to post. */
export const STORY_MIN_AGE = 13;
export function isTooYoungForStories(r: { type?: string; age?: number }): boolean {
  return r.type === 'child' && (typeof r.age !== 'number' || r.age < STORY_MIN_AGE);
}

interface StoriesRailProps {
  onGoLive: () => void;
  /** Tap an NPC story bubble → open the NPC follow sheet (owned by PulseApp). */
  onTapNpc?: (npc: NpcStoryTarget) => void;
}

const BUBBLE = scale(60);

export default function StoriesRail({ onGoLive, onTapNpc }: StoriesRailProps) {
  const { gameState } = useGame();
  const { theme } = useTheme();
  const ringScale = useRef(new Animated.Value(1)).current;

  const liveSession = gameState.socialMedia?.liveSession;
  const isLive = !!liveSession?.active;

  // Loop the live ring pulse when broadcasting (ambient: paused at rest under
  // Reduce Motion, on a blurred screen and in background).
  const ambient = useAmbientActive();
  useEffect(() => {
    if (!isLive || !ambient) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringScale, { toValue: 1.06, duration: PULSE_MOTION.liveRingLoop / 2, useNativeDriver: true }),
        Animated.timing(ringScale, { toValue: 1, duration: PULSE_MOTION.liveRingLoop / 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      ringScale.setValue(1);
    };
  }, [isLive, ringScale, ambient]);

  // NPCs with relationship score >= 30 - show top 8 by score (no young children)
  const npcStories = useMemo(() => {
    const rels = gameState.relationships ?? [];
    return [...rels]
      // A baby or a young child does not post stories (APP-16).
      .filter((r) => (r.relationshipScore ?? 0) >= 30 && !isTooYoungForStories(r))
      .sort((a, b) => (b.relationshipScore ?? 0) - (a.relationshipScore ?? 0))
      .slice(0, 8);
  }, [gameState.relationships]);

  const handleSelfPress = useCallback(() => {
    onGoLive();
  }, [onGoLive]);

  // Note: the "your story" bubble renders even with no NPC stories - it is the
  // go-live affordance, not decoration.

  return (
    <View style={[styles.wrap, { borderBottomColor: theme.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {/* Your bubble */}
        <Pressable
          onPress={handleSelfPress}
          accessibilityRole="button"
          accessibilityLabel={isLive ? 'You are live, tap to manage' : 'Go live'}
          style={({ pressed }) => [styles.item, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Animated.View style={[styles.ringOuter, { transform: [{ scale: isLive ? ringScale : 1 }] }]}>
            {isLive ? (
              /* Live is a red ring - one colour, the same red as the LIVE tag. */
              <View style={[styles.ringInner, { backgroundColor: PULSE_COLORS.danger }]}>
                <Avatar
                  source={gameState.userProfile}
                  uri={gameState.userProfile?.profilePhoto}
                  fallback="Y"
                  seed={gameState.userProfile?.name || 'you'}
                  sex={gameState.userProfile?.sex}
                  age={gameState.date?.age}
                />
              </View>
            ) : (
              <View style={[styles.ringInnerStatic, { borderColor: theme.border }]}>
                <Avatar
                  source={gameState.userProfile}
                  uri={gameState.userProfile?.profilePhoto}
                  fallback="Y"
                  seed={gameState.userProfile?.name || 'you'}
                  sex={gameState.userProfile?.sex}
                  age={gameState.date?.age}
                />
                <View style={[styles.plusBadge, { backgroundColor: PULSE_COLORS.accent }]}>
                  <Plus size={fontScale(12)} color={uiPalette.white} strokeWidth={3} />
                </View>
              </View>
            )}
          </Animated.View>
          {isLive ? (
            <View style={styles.liveTag}>
              <Radio size={fontScale(10)} color={uiPalette.white} strokeWidth={3} />
              <Text style={styles.liveTagText}>Live</Text>
            </View>
          ) : (
            <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
              You
            </Text>
          )}
        </Pressable>

        {/* NPC bubbles */}
        {npcStories.map((npc) => (
          <Pressable
            key={npc.id}
            onPress={() => onTapNpc?.({ id: npc.id, name: npc.name, profilePicture: npc.profilePicture })}
            accessibilityRole="button"
            accessibilityLabel={`${npc.name}'s story`}
            style={({ pressed }) => [styles.item, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <View style={[styles.ringInnerStatic, { borderColor: PULSE_COLORS.accent }]}>
              <Avatar
                uri={npc.profilePicture}
                fallback={npc.name}
                seed={npc.id}
              />
            </View>
            <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
              {npc.name.split(' ')[0]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Avatar({ uri, fallback, seed, sex, age, source }: {
  source?: AvatarSource;
  uri?: string;
  fallback: string;
  /** Identity for the generated face shown when there is no photo. Required. */
  seed: string;
  sex?: string | null;
  age?: number;
}) {
  // R6 H-12: ImageWithFallback degrades rather than leaving a transparent gap
  // on a broken URI / 404 / network failure - to the character's face, never
  // to a letter.
  return (
    <ImageWithFallback
      uri={pulseAuthorPhoto(uri)}
      fallback={fallback}
      face={{ source, seed, sex, age, size: BUBBLE - 8 }}
      style={styles.avatar}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scroll: {
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    gap: responsiveSpacing.md,
  },
  item: {
    alignItems: 'center',
    width: BUBBLE + 12,
    gap: 4,
  },
  ringOuter: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE / 2,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInnerStatic: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE / 2,
    borderWidth: 2,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: BUBBLE - 8,
    height: BUBBLE - 8,
    borderRadius: (BUBBLE - 8) / 2,
  },
  plusBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: scale(20),
    height: scale(20),
    borderRadius: scale(10),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: uiPalette.navy,
  },
  label: {
    fontSize: fontScale(10),
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: BUBBLE + 8,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: PULSE_COLORS.danger,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  liveTagText: {
    color: uiPalette.white,
    fontSize: fontScale(10),
    fontWeight: '600',
  },
});
