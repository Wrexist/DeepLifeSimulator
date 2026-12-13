/**
 * FeedScreen - home tab of the Pulse app.
 *
 * Renders a single timeline that interleaves the player's own
 * `socialMedia.recentPosts` with ambient content - posts from relationships
 * the player knows plus trending posts from unknown profiles - so the feed
 * feels alive instead of showing one lonely post. Ambient posts regenerate
 * once per game week and their like/repost toggles are optimistic-only.
 *
 * Above the list: ONE compose entry - a composer row that opens the full
 * ComposeModal. The screen used to carry three (a floating FAB, an inline
 * send, and a chevron into the modal), all reaching the same action.
 *
 * Pull-to-refresh is decorative - Pulse posts are weekly so a swipe doesn't
 * actually fetch.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { generateNpcPostsForFeed } from '@/lib/social/npcPosts';
import { generateRandomProfilePosts } from '@/lib/social/randomProfiles';
import PostCard from '../components/PostCard';
import EmptyState from '../components/EmptyState';
import StoriesRail from '../components/StoriesRail';
import type { NpcStoryTarget } from '../modals/NpcProfileSheet';
import { PULSE_COLORS } from '../styles/pulseTheme';
import { pulseAuthorPhoto, pulseAuthorSeed } from '../utils/pulsePresentation';
import type { PulseRecentPost, SocialPost } from '@/contexts/game/types';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/**
 * A single row in the feed - either the player's own post or an ambient
 * NPC/trending post. Both are rendered through `PostCard`; the discriminant
 * `isPlayerPost` decides whether taps route to global game state (player) or
 * to the local optimistic toggler (ambient).
 */
interface FeedEntry {
  key: string;
  post: PulseRecentPost;
  authorHandle: string;
  authorPhoto?: string;
  /** Face seed: the relationship id for a known person, the handle otherwise. */
  authorSeed: string;
  isPlayerPost: boolean;
}

/** Local like/repost toggles for ambient posts (not persisted - the feed
 *  refreshes every game week anyway). */
type AmbientEngagement = Record<string, { liked?: boolean; reposted?: boolean }>;

/**
 * Map an NPC-authored `SocialPost` onto the `PulseRecentPost` shape `PostCard`
 * renders, folding in the viewer's local like/repost toggle so the counts and
 * filled icons respond to taps.
 */
function ambientToEntry(sp: SocialPost, engagement?: { liked?: boolean; reposted?: boolean }): FeedEntry {
  const liked = engagement?.liked ?? false;
  const reposted = engagement?.reposted ?? false;
  const post: PulseRecentPost = {
    id: sp.id,
    content: sp.content,
    likes: (sp.likes ?? 0) + (liked ? 1 : 0),
    comments: sp.replies ?? 0,
    timestamp: sp.timestamp,
    gameWeek: sp.gameWeek,
    contentType: (sp.contentType as PulseRecentPost['contentType']) ?? 'text',
    photo: sp.photo,
    isViral: sp.isViral,
    isLiked: liked,
    isReposted: reposted,
    reposts: (sp.reposts ?? 0) + (reposted ? 1 : 0),
  };
  return {
    key: sp.id,
    post,
    authorHandle: sp.authorHandle,
    // An initials-disc URL is not a photo: the author's face is drawn instead.
    authorPhoto: pulseAuthorPhoto(sp.authorPhoto),
    authorSeed: pulseAuthorSeed(sp),
    isPlayerPost: false,
  };
}

interface FeedScreenProps {
  /** Open the composer modal (owned by PulseApp). */
  onCompose: () => void;
  /** Open the PostDetailScreen for the given post id (owned by PulseApp). */
  onOpenPostDetail?: (postId: string) => void;
  /** Open the live-stream setup screen (owned by PulseApp). */
  onGoLive?: () => void;
  /** Open the gem-boost modal for a player post (owned by PulseApp). */
  onBoostPost?: (postId: string) => void;
  /** Tap an NPC story bubble → open the NPC follow sheet (owned by PulseApp). */
  onTapNpc?: (npc: NpcStoryTarget) => void;
  /** The player's post that just went viral (PulseApp's viral moment). */
  celebratePostId?: string | null;
}

export default function FeedScreen({
  onCompose, onOpenPostDetail, onGoLive, onBoostPost, onTapNpc, celebratePostId,
}: FeedScreenProps) {
  const { gameState } = useGame();
  const { theme } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const handle = gameState.userProfile?.handle
    || gameState.userProfile?.username
    || gameState.userProfile?.name
    || 'you';
  const avatar = gameState.userProfile?.profilePhoto;

  const weeksLived = gameState.weeksLived ?? 0;
  const playerPhoto = gameState.userProfile?.profilePhoto;

  // Fresh game state for the ambient generators, read through a ref so they
  // refresh on the WEEK boundary rather than on every unrelated state change
  // (which would reshuffle the whole feed on each render).
  const gsRef = useRef(gameState);
  gsRef.current = gameState;

  const playerPosts: PulseRecentPost[] = useMemo(
    () => gameState.socialMedia?.recentPosts ?? [],
    [gameState.socialMedia?.recentPosts],
  );

  // Ambient feed: posts from relationships the player actually knows, plus
  // trending posts from unknown profiles so the timeline feels alive even for
  // a brand-new player with a single post. Regenerated once per game week.
  const ambientRaw: SocialPost[] = useMemo(() => {
    const npc = generateNpcPostsForFeed(gsRef.current, weeksLived, 4);
    const trending = generateRandomProfilePosts(weeksLived, 7);
    return [...npc, ...trending];

  }, [weeksLived]);

  // Local optimistic like/repost toggles for ambient posts - they aren't in
  // the player's persisted `recentPosts`, so the global actions would no-op.
  const [ambientEngagement, setAmbientEngagement] = useState<AmbientEngagement>({});
  const toggleAmbientLike = useCallback((id: string) => {
    setAmbientEngagement((prev) => ({ ...prev, [id]: { ...prev[id], liked: !prev[id]?.liked } }));
  }, []);
  const toggleAmbientRepost = useCallback((id: string) => {
    setAmbientEngagement((prev) => ({ ...prev, [id]: { ...prev[id], reposted: !prev[id]?.reposted } }));
  }, []);

  // Merge player + ambient into one timeline, newest game week first. Player
  // posts win ties so the player always sees their own latest post up top.
  const entries: FeedEntry[] = useMemo(() => {
    const playerEntries: FeedEntry[] = playerPosts.map((p) => ({
      key: p.id,
      post: p,
      authorHandle: handle,
      authorPhoto: playerPhoto,
      authorSeed: gameState.userProfile?.name || handle,
      isPlayerPost: true,
    }));
    const ambientEntries: FeedEntry[] = ambientRaw.map((sp) => ambientToEntry(sp, ambientEngagement[sp.id]));
    return [...playerEntries, ...ambientEntries].sort((a, b) => {
      const diff = (b.post.gameWeek ?? 0) - (a.post.gameWeek ?? 0);
      if (diff !== 0) return diff;
      if (a.isPlayerPost !== b.isPlayerPost) return a.isPlayerPost ? -1 : 1;
      return 0;
    });
  }, [playerPosts, ambientRaw, ambientEngagement, handle, playerPhoto, gameState.userProfile?.name]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    // Feed content is driven by the weekly tick. The pull gesture is here
    // for muscle-memory; clear it after a beat so the spinner doesn't hang.
    setTimeout(() => setRefreshing(false), 600);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: FeedEntry }) => (
      <PostCard
        post={item.post}
        authorHandle={item.authorHandle}
        authorPhoto={item.authorPhoto}
        authorSource={item.isPlayerPost ? gameState.userProfile : undefined}
        authorAge={item.isPlayerPost ? gameState.date?.age : undefined}
        authorSeed={item.authorSeed}
        celebrate={item.isPlayerPost && item.key === celebratePostId}
        currentWeeksLived={weeksLived}
        // Only the player's own posts route to global state + detail/boost.
        onOpenDetail={item.isPlayerPost ? onOpenPostDetail : undefined}
        onBoost={item.isPlayerPost ? onBoostPost : undefined}
        isPlayerPost={item.isPlayerPost}
        // Ambient posts toggle like/repost locally so their icons still respond.
        onLike={item.isPlayerPost ? undefined : toggleAmbientLike}
        onRepost={item.isPlayerPost ? undefined : toggleAmbientRepost}
      />
    ),
    [weeksLived, onOpenPostDetail, onBoostPost, toggleAmbientLike, toggleAmbientRepost, gameState.userProfile, gameState.date?.age, celebratePostId],
  );

  const keyExtractor = useCallback((e: FeedEntry) => e.key, []);

  // ONE compose entry. The row is the affordance: tapping anywhere on it opens
  // ComposeModal, which owns the content-type picker, hashtags, the sponsor
  // selection and the 500-char Verified Pro limit. The inline text input and
  // its send button (a second entry point onto the same `composePost` the modal
  // calls) and the floating FAB (a third) are gone.
  const composerEntry = (
    <Pressable
      onPress={onCompose}
      accessibilityRole="button"
      accessibilityLabel="Compose a post"
      style={({ pressed }) => [styles.composerEntry, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
    >
      {/* R5-A: a failed load degrades to the player's face, never a letter. */}
      <ImageWithFallback
        uri={avatar}
        fallback={handle}
        // The player's own face, so composing a post shows who is posting.
        face={{
          source: gameState.userProfile,
          seed: gameState.userProfile?.name || handle,
          sex: gameState.userProfile?.sex,
          age: gameState.date?.age,
          size: scale(34),
        }}
        style={styles.composerAvatar}
      />
      <Text style={[styles.composerPrompt, { color: theme.textSecondary }]} numberOfLines={1}>
        What&apos;s on your mind?
      </Text>
      <ChevronRight size={fontScale(18)} color={theme.textSecondary} />
    </Pressable>
  );

  const header = (
    <>
      {onGoLive ? <StoriesRail onGoLive={onGoLive} onTapNpc={onTapNpc} /> : null}
      {composerEntry}
    </>
  );

  if (entries.length === 0) {
    return (
      <View style={styles.emptyWrap}>
        {header}
        <EmptyState
          observation="Your feed is quiet."
          nudge="Compose a post or follow someone to fill it."
        >
          <Pressable style={({ pressed }) => [pressed && { opacity: PRESSED_OPACITY }]} onPress={onCompose} accessibilityRole="button" accessibilityLabel="Compose first post">
            <Text style={[styles.cta, { color: PULSE_COLORS.accent }]}>Compose your first post →</Text>
          </Pressable>
        </EmptyState>
      </View>
    );
  }

  return (
    <FlatList
      data={entries}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      ListHeaderComponent={header}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={PULSE_COLORS.accent}
          colors={[PULSE_COLORS.accent]}
        />
      }
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    flex: 1,
  },
  listContent: {
    paddingBottom: scale(140),
  },
  composerEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    marginHorizontal: responsiveSpacing.md,
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.xs,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    minHeight: touchTargets.minimum,
    borderRadius: scale(13),
    borderWidth: StyleSheet.hairlineWidth,
  },
  composerAvatar: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
  },
  composerPrompt: {
    flex: 1,
    fontSize: fontScale(14),
  },
  cta: {
    fontSize: fontScale(14),
    fontWeight: '600',
  },
});
