/**
 * ProfileScreen - player's own Pulse profile.
 *
 * Header (Stage 7 wave C, S3 §A4): name and handle ABOVE the art, the
 * player's face standing on the studio-night plinth over one quiet rose pool,
 * and the follower count UNDER it as a `NumberHero` (it counts up when it
 * changes while the profile is open). Nothing is drawn over the art. Then the
 * bio, Following / Posts, the InfluenceMeter and a compact SegmentedControl
 * (Posts / Replies / Media / Bookmarks). Tap the verified badge (when
 * unverified) to open the Pulse Pro upsell.
 *
 * A custom cover photo, when the profile has one, still sits on top with the
 * shared ImageScrim; the solid rose cover band it fell back to is gone.
 */
import React, { useState, useCallback, useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import Chip from '@/components/ui/Chip';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { scale, fontScale, responsiveSpacing, responsiveIconSize, touchTargets, getAppScreenBottomPadding } from '@/utils/scaling';
import { BarChart3, Calendar, Link2, MapPin } from 'lucide-react-native';
import PostCard from '../components/PostCard';
import CommentItem from '../components/CommentItem';
import InfluenceMeter from '../components/InfluenceMeter';
import VerifiedBadge from '../components/VerifiedBadge';
import EmptyState from '../components/EmptyState';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import ImageScrim from '@/components/ui/ImageScrim';
import NumberHero from '@/components/ui/NumberHero';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { duration } from '@/lib/config/motion';
import { formatPulseNumber } from '../utils/formatPulseNumber';
import { PULSE_COLORS } from '../styles/pulseTheme';
import type { PulseRecentPost, PulseComment } from '@/contexts/game/types';

type ProfileTab = 'posts' | 'replies' | 'media' | 'likes';

// 'likes' is the historical key; we now surface bookmark-style behavior
// because `isLiked` toggles on the player's own posts (not posts liked by
// others). Keep the key for save/state compat; show "Bookmarks" in the UI.
const PROFILE_TABS: { key: ProfileTab; label: string }[] = [
  { key: 'posts', label: 'Posts' },
  { key: 'replies', label: 'Replies' },
  { key: 'media', label: 'Media' },
  { key: 'likes', label: 'Bookmarks' },
];

interface ProfileScreenProps {
  onUpgradePro: () => void;
  /** Tap a post → open PostDetailScreen overlay (owned by PulseApp). */
  onOpenPostDetail?: (postId: string) => void;
  /** Tap the Boost button on a post → open BoostPostModal (owned by PulseApp). */
  onBoostPost?: (postId: string) => void;
  /** Tap "Edit profile" → open ProfileEditModal (owned by PulseApp). */
  onEditProfile?: () => void;
  /** Tap "Creator Studio" → open the Insights overlay (owned by PulseApp). */
  onOpenInsights?: () => void;
  /** The player's post that just went viral (PulseApp's viral moment). */
  celebratePostId?: string | null;
}

export default function ProfileScreen({
  onUpgradePro, onOpenPostDetail, onBoostPost, onEditProfile, onOpenInsights, celebratePostId,
}: ProfileScreenProps) {
  const { gameState } = useGame();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');

  const sm = gameState.socialMedia;
  const profile = gameState.userProfile ?? {};
  const followers = sm?.followers ?? 0;
  // BUG FIX: "Following" read the stale `profile.following` scalar (never
  // written by the follow/unfollow flow), so it was frozen. Derive it from the
  // authoritative follow graph the tick actually maintains; fall back to the old
  // field only if the graph is absent.
  const following = sm?.followGraph?.followingNpcIds?.length ?? profile.following ?? 0;
  const totalPosts = sm?.totalPosts ?? 0;
  const recentPosts: PulseRecentPost[] = sm?.recentPosts ?? [];
  const isVerified = !!profile.verified;

  const displayName =
    profile.displayName || profile.name || profile.handle || 'You';
  const handle = profile.handle || profile.username || 'you';
  const bio = profile.bio || 'No bio yet - tap edit profile to add one.';
  const location = profile.location;
  const website = profile.website;
  const joinedDate = profile.joinedDate;

  const filteredPosts = useCallback(() => {
    switch (activeTab) {
      case 'media':
        return recentPosts.filter((p) => !!p.photo || p.contentType === 'photo' || p.contentType === 'video');
      case 'replies':
        return []; // replies render via playerReplies below, not as PostCards
      case 'likes':
        // Bookmark-style: prefer the explicit `isBookmarked` flag when present;
        // fall back to `isLiked` so existing player saves still surface posts
        // they previously hearted.
        return recentPosts.filter((p) => p.isBookmarked || p.isLiked);
      case 'posts':
      default:
        return recentPosts;
    }
  }, [activeTab, recentPosts]);

  const posts = filteredPosts();

  // Player-authored comments across all post threads, newest first. Drives
  // the "Replies" tab.
  const playerReplies: PulseComment[] = useMemo(() => {
    const threads = sm?.commentThreads ?? {};
    const out: PulseComment[] = [];
    for (const list of Object.values(threads)) {
      for (const c of list) {
        if (c.isPlayerComment) out.push(c);
      }
    }
    return out.sort((a, b) => b.timestamp - a.timestamp);
  }, [sm?.commentThreads]);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      {/* A custom cover photo, only when the player has one. */}
      {profile.headerPhoto ? (
        <View style={styles.cover}>
          <ImageWithFallback
            uri={profile.headerPhoto}
            fallback={displayName}
            style={styles.coverImg}
          />
          <ImageScrim height={0.5} strength={0.7} />
        </View>
      ) : null}

      <View style={styles.identityWrap}>
        {/* Caption ABOVE the art: name, badge, handle. */}
        <View style={styles.nameRow}>
          <Text style={[styles.displayName, { color: theme.text }]} numberOfLines={1}>
            {displayName}
          </Text>
          <VerifiedBadge
            verified={isVerified}
            size={fontScale(18)}
            showUpsellOnTapIfUnverified
            onUpsell={onUpgradePro}
          />
        </View>
        <Text style={[styles.handle, { color: theme.textSecondary }]}>@{String(handle ?? '').replace(/^@+/, '')}</Text>

        {/* The player on the plinth, one quiet rose pool behind. Static. */}
        <View style={styles.stage} testID="pulse-profile-stage">
          <Glow size={STAGE_POOL} hue={PULSE_COLORS.accent} intensity="quiet" style={styles.pool} />
          <View style={styles.plinth}>
            <Image
              testID="pulse-profile-plinth"
              source={studioNightArt.plinth.base}
              style={styles.plinthArt}
              resizeMode="contain"
              resizeMethod="resize"
              fadeDuration={0}
              accessible={false}
            />
            <View
              style={[styles.avatarRing, isVerified ? styles.avatarRingPro : null]}
              testID="pulse-profile-avatar"
            >
              <ImageWithFallback
                uri={profile.profilePhoto}
                fallback={displayName}
                face={{
                  source: profile,
                  seed: profile.name || displayName,
                  sex: profile.sex,
                  age: gameState.date?.age,
                  size: AVATAR_SIZE,
                }}
                style={styles.avatar}
              />
            </View>
          </View>
        </View>

        {/* The number this profile is read by, UNDER the art. */}
        <NumberHero
          testID="pulse-profile-followers"
          size="large"
          label="Followers"
          value={followers}
          format={formatPulseNumber}
          countUp
          countDuration={duration.celebrate}
          tint={theme.text}
          style={styles.followersHero}
        />

        <Text style={[styles.bio, { color: theme.text }]}>{bio}</Text>

        <View style={styles.metaRow}>
          {location ? (
            <View style={styles.metaItem}>
              <MapPin size={responsiveIconSize.sm} color={theme.textSecondary} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>{location}</Text>
            </View>
          ) : null}
          {website ? (
            <View style={styles.metaItem}>
              <Link2 size={responsiveIconSize.sm} color={theme.textSecondary} />
              <Text style={[styles.metaText, { color: PULSE_COLORS.accent }]} numberOfLines={1}>
                {website}
              </Text>
            </View>
          ) : null}
          {joinedDate ? (
            <View style={styles.metaItem}>
              <Calendar size={responsiveIconSize.sm} color={theme.textSecondary} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>Joined {joinedDate}</Text>
            </View>
          ) : null}
        </View>

        {/* Edit profile + Creator Studio entries */}
        <View style={styles.actionRow}>
          {onEditProfile ? (
            <Pressable
              onPress={onEditProfile}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              style={[styles.editBtn, { borderColor: theme.border }]}
            >
              <Text style={[styles.editBtnText, { color: theme.text }]}>Edit profile</Text>
            </Pressable>
          ) : null}
          {onOpenInsights ? (
            <Pressable
              onPress={onOpenInsights}
              accessibilityRole="button"
              accessibilityLabel="Open Creator Studio insights"
              style={[styles.editBtn, styles.studioBtn, { borderColor: theme.border }]}
            >
              <BarChart3 size={fontScale(14)} color={PULSE_COLORS.accent} />
              <Text style={[styles.editBtnText, { color: theme.text }]}>Creator Studio</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Followers is the hero above; these are the other two. */}
        <StatStrip
          style={[styles.statsRow, { borderTopColor: theme.border, borderBottomColor: theme.border }]}
          items={[
            { label: 'Following', value: formatPulseNumber(following) },
            { label: 'Posts', value: formatPulseNumber(totalPosts) },
          ]}
        />

        {/* Influence meter */}
        <View style={styles.influenceWrap}>
          <InfluenceMeter
            followers={followers}
            tier={sm?.influenceLevel ?? 'novice'}
          />
        </View>

        {/* Pulse Pro upsell strip when not subscribed */}
        {!isVerified ? (
          <View style={styles.proStrip}>
            <Chip
              label="Upgrade to Verified Pro"
              tint={PULSE_COLORS.accent}
              size="md"
              onPress={onUpgradePro}
              accessibilityLabel="Upgrade to Pulse Verified Pro: +25% engagement, blue check, longer posts"
            />
          </View>
        ) : null}
      </View>

      {/* Profile sub-tabs - one shared control, no gradient underline. */}
      <SegmentedControl
        compact
        style={styles.tabs}
        segments={PROFILE_TABS}
        value={activeTab}
        onChange={setActiveTab}
        activeColor={PULSE_COLORS.accent}
      />

      {/* Posts list */}
      <View style={styles.postsWrap}>
        {activeTab === 'replies' ? (
          playerReplies.length === 0 ? (
            <EmptyState
              observation="No replies yet."
              nudge="Open any post and add a comment to see it here."
            />
          ) : (
            playerReplies.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => onOpenPostDetail?.(c.postId)}
                accessibilityRole="button"
                accessibilityLabel="Open post"
              >
                <CommentItem comment={c} currentWeeksLived={gameState.weeksLived ?? 0} />
              </Pressable>
            ))
          )
        ) : posts.length === 0 ? (
          <EmptyState
            observation={
              activeTab === 'posts'
                ? 'No posts yet.'
                : activeTab === 'media'
                ? 'No media posts yet.'
                : 'No bookmarks yet.'
            }
            nudge="Compose a post or interact with the feed to see content here."
          />
        ) : (
          posts.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              authorHandle={handle}
              authorPhoto={profile.profilePhoto}
              authorSource={profile}
              authorAge={gameState.date?.age}
              authorSeed={profile.name || handle}
              celebrate={p.id === celebratePostId}
              currentWeeksLived={gameState.weeksLived ?? 0}
              onOpenDetail={onOpenPostDetail}
              onBoost={onBoostPost}
              // Profile only renders the player's own posts (filtered from recentPosts)
              isPlayerPost
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const COVER_HEIGHT = scale(160);
const AVATAR_SIZE = scale(96);
/** Plinth geometry, as ProfileHall: the bake's top face sits ~45% down its canvas, its base ends ~70%. */
const PLINTH_SIZE = scale(140);
const PLINTH_FACE = 0.45;
const PLINTH_BASE = 0.7;
const PLINTH_TOP = AVATAR_SIZE - PLINTH_SIZE * PLINTH_FACE;
const STAGE_HEIGHT = PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE + scale(8);
const STAGE_POOL = STAGE_HEIGHT * 1.6;

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: scale(140),
  },
  cover: {
    width: '100%',
    height: COVER_HEIGHT,
    overflow: 'hidden',
  },
  coverImg: {
    width: '100%',
    height: COVER_HEIGHT,
  },
  // (the flat `coverScrim` half-cover band is gone - see ImageScrim above)
  identityWrap: {
    paddingHorizontal: responsiveSpacing.lg,
    paddingTop: responsiveSpacing.md,
  },
  stage: {
    height: STAGE_HEIGHT,
    marginTop: responsiveSpacing.md,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  pool: {
    position: 'absolute',
    top: (STAGE_HEIGHT - STAGE_POOL) / 2,
  },
  plinth: {
    width: PLINTH_SIZE,
    height: PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE,
    alignItems: 'center',
  },
  plinthArt: {
    position: 'absolute',
    left: 0,
    top: PLINTH_TOP,
    width: PLINTH_SIZE,
    height: PLINTH_SIZE,
  },
  avatarRing: {
    position: 'absolute',
    top: 0,
    borderRadius: AVATAR_SIZE,
  },
  // Verified Pro: the brand ring, all four sides (Hard Rule #7).
  avatarRingPro: {
    borderWidth: 2,
    borderColor: PULSE_COLORS.accent,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  followersHero: {
    alignItems: 'center',
    marginTop: responsiveSpacing.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.xs,
  },
  displayName: {
    fontSize: fontScale(22),
    fontWeight: '700',
  },  // the one headline on this screen
  handle: {
    fontSize: fontScale(13),
    marginTop: 2,
    textAlign: 'center',
  },
  bio: {
    fontSize: fontScale(14),
    marginTop: responsiveSpacing.sm,
    lineHeight: fontScale(20),
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.md,
    marginTop: responsiveSpacing.sm,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: fontScale(12),
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.md,
  },
  editBtn: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: touchTargets.minimum,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: 999,
    borderWidth: 1,
  },
  studioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editBtnText: {
    fontSize: fontScale(13),
    fontWeight: '600',
  },
  statsRow: {
    paddingVertical: responsiveSpacing.sm,
    marginTop: responsiveSpacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  influenceWrap: {
    marginTop: responsiveSpacing.md,
  },
  proStrip: {
    flexDirection: 'row',
    marginTop: responsiveSpacing.md,
  },
  tabs: {
    marginTop: responsiveSpacing.md,
    marginHorizontal: responsiveSpacing.md,
  },
  postsWrap: {
    paddingTop: responsiveSpacing.sm,
  },
});
