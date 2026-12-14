import { MEDIA_ART } from './mediaArtAssets';
import { videoArtKey } from '@/lib/content/mediaArtwork';
import { uiPalette, creatorBrand, getThemeColors, accent, typography, withAlpha, colors } from '@/lib/config/theme';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { getAge } from '@/lib/progress/lifeChapters';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * GamingApp (YouVideo) - the video half of the creator career.
 *
 *   • Record tab    - the LANDING tab, because it holds the primary action: an
 *                     upload composer with a live thumbnail preview, projected
 *                     reach, the weekly-upload meter and the energy readout.
 *   • Channel tab   - the channel BANNER (full-bleed key art, scrim, the
 *                     player's avatar, subscribers as the NumberHero), the
 *                     featured video, three numbers a creator decides on
 *                     (followers / total earned / RPM) and the rest behind
 *                     "All channel stats".
 *   • Videos tab    - YouTube Studio "Content": 16:9 thumbnail rows (title,
 *                     views, age) with sort chips; each opens a video DETAIL
 *                     sub-page (list → detail routing).
 *   • Studio tab    - the gear-score ring plus the gear as plain buy rows.
 *
 * Built on the shared app primitives (AppHeader/CashChip, SegmentedControl,
 * StatStrip, Chip, SectionTitle, EmptyState, CollapsibleSection, useToast) so
 * it reads the same as every other launcher-hosted app.
 *
 * BRANDED app (S3 §1.1, §B5): YouTube red (`creatorBrand.video`) fills the ONE
 * primary ("Record & upload"), the active tab, a selected chip's outline and
 * the stage pool. Everything else is neutral: numbers white, icons muted.
 * The upload moment: a progress bar runs along the bottom of the draft
 * thumbnail over `duration.celebrate`, then the recap opens (a `Sheet`; a
 * viral video gets a `MilestoneSheet`). Draft previews never show earned
 * metrics.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  ImageBackground,
  ImageSourcePropType,
  Pressable,
} from 'react-native';
import {
  Video as VideoIcon,
  Users,
  Eye,
  TrendingUp,
  Cpu,
  Activity,
  Star,
  Play,
  Clock,
  ChevronRight,
  Gauge,
  Heart,
  MessageCircle,
  Flame,
  Wifi,
  HardDrive,
  MemoryStick,
  Monitor,
  Mic,
  Camera,
  Lightbulb,
  Armchair,
  Clapperboard,
  Fan,
  PlugZap,
  Box,
  CircuitBoard,
  Coins,
  Upload,
  Shuffle,
  Check,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeQuality } from '@/lib/content/quality';
import { monetizationSummary } from '@/lib/content/monetization';
import { membershipSoftCapEfficiency, projectedMembershipPayout } from '@/contexts/game/actions/weekly/applyContentMemberships';
import { projectVideoOutcome } from '@/lib/content/algorithm';
import { trendingTopicForWeek, trendBonusForTopic } from '@/lib/content/trending';
import {
  publishVideo,
  buyAccessory,
  upgradePCComponent,
  ACCESSORY_PRICES,
  ACCESSORY_LABELS,
  PC_LABELS,
  PC_BASE_PRICES,
  MAX_PC_TIER,
} from '@/contexts/game/actions/ContentActions';
import { formatMoney } from '@/utils/moneyFormatting';

import {
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  responsiveBorderRadius as br,
  scale,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';
import {
  getGlassCard,
  getGlassIconContainer,
} from '@/utils/glassmorphismStyles';
import ImageScrim from '@/components/ui/ImageScrim';
import MotionPressable from '@/components/ui/MotionPressable';
import ChannelBanner from '@/components/creator/ChannelBanner';
import UploadProgressBar from '@/components/creator/UploadProgressBar';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import KeyValueRow from '@/components/ui/KeyValueRow';
import DepthCard from '@/components/ui/DepthCard';
import AppStage from '@/components/stage/AppStage';
import { useToast } from '@/contexts/ToastContext';
import { GamingStreamingState, Video } from '@/contexts/game/types';
import VideoSummaryModal, { type VideoSummary } from './VideoSummaryModal';
import { suggestVideoTitle } from '@/lib/content/videoTitles';
import { characterName } from '@/utils/characterName';
import { CREATOR_DESK_SOURCE, creatorDeskStage } from '@/components/creator/creatorDeskMasks';

type TabType = 'channel' | 'record' | 'videos' | 'studio';
type SortType = 'recent' | 'views' | 'earnings';
type IconType = React.ComponentType<{ size?: number; color?: string }>;

// Mirrors MAX_VIDEOS_PER_WEEK inside ContentActions (display only).
const WEEKLY_VIDEO_CAP = 5;

// Gear icons - always crisp + correct even where a photo stand-in is used.
const ACCESSORY_ICON: Record<keyof GamingStreamingState['equipment'], IconType> = {
  microphone: Mic,
  webcam: Camera,
  gamingChair: Armchair,
  greenScreen: Clapperboard,
  lighting: Lightbulb,
};
const PC_ICON: Record<keyof GamingStreamingState['pcUpgradeLevels'], IconType> = {
  cpu: Cpu,
  gpu: Monitor,
  ram: MemoryStick,
  ssd: HardDrive,
  motherboard: CircuitBoard,
  cooling: Fan,
  psu: PlugZap,
  case: Box,
  network: Wifi,
};

const SORTS: { key: SortType; label: string; icon: IconType }[] = [
  { key: 'recent', label: 'Recent', icon: Clock },
  { key: 'views', label: 'Most viewed', icon: Eye },
  { key: 'earnings', label: 'Top earning', icon: Flame },
];

const TABS: { key: TabType; label: string; icon: IconType }[] = [
  { key: 'record', label: 'Record', icon: VideoIcon },
  { key: 'channel', label: 'Channel', icon: Activity },
  { key: 'videos', label: 'Videos', icon: Star },
  { key: 'studio', label: 'Studio', icon: Cpu },
];

const GAME_OPTIONS = [
  'Tutorial',
  'Speedrun',
  'Boss Fight',
  'Lore Deep Dive',
  'Top 10 List',
  'Reaction',
];

// YouVideo is a BRANDED app (S3 §1.1): its stage pool is the brand red.
const STAGE_HUE = creatorBrand.video.accent;

/** Whole-number counts on the stage ("12,345"), not money. */
const formatCount = (n: number) => Math.round(n).toLocaleString('en-US');

function videoThumb(v: Video): ImageSourcePropType {
  return MEDIA_ART[videoArtKey(v)];
}

function compact(n: number): string {
  const x = Math.max(0, Math.round(n || 0));
  if (x >= 1_000_000) return `${(x / 1_000_000).toFixed(x >= 10_000_000 ? 0 : 1)}M`;
  if (x >= 1_000) return `${(x / 1_000).toFixed(x >= 10_000 ? 0 : 1)}K`;
  return `${x}`;
}

interface Props {
  onBack: () => void;
}

export default function GamingApp({ onBack }: Props) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  // Lands on Record: the tab that holds the primary action.
  const [activeTab, setActiveTab] = useState<TabType>('record');
  const [title, setTitle] = useState('');
  // The recap shown after an upload (was a two-line alert, 2026-10-11).
  const [videoSummary, setVideoSummary] = useState<VideoSummary | null>(null);
  // The upload moment (S3 §B5): the upload has ALREADY been committed when this
  // is set; it only holds the recap back while the progress bar runs along the
  // draft thumbnail, then hands it to `videoSummary`.
  const [upload, setUpload] = useState<{ video: Video; summary: VideoSummary } | null>(null);
  // Press counter for the title shuffle - see `suggestVideoTitle`.
  const titleShuffles = useRef(0);
  const [selectedGame, setSelectedGame] = useState(GAME_OPTIONS[0]);
  // list → detail routing (presentational; no new mechanics).
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [videoSort, setVideoSort] = useState<SortType>('recent');

  const channel = gameState.gamingStreaming;
  const videos = useMemo(() => channel?.videos ?? [], [channel?.videos]);
  const quality = useMemo(
    () => computeQuality(channel?.equipment, channel?.pcUpgradeLevels),
    [channel]
  );
  const monetization = useMemo(
    () => monetizationSummary(quality, channel?.paidMembers ?? 0, channel?.membershipRate),
    [quality, channel?.paidMembers, channel?.membershipRate]
  );
  // The weekly membership figure the tick actually adds to taxable income -
  // the SAME formula (rate band, $75K cap, net-worth soft cap). Gross: it is
  // taxed with the rest of the week's income, so the row says "pre-tax".
  // Billed on CURRENT subscribers, as the tick does - not the stored
  // `paidMembers`, which is last week's count. The efficiency reads net worth,
  // which is identity-memoised, so this is cheap per render.
  const membershipEfficiency = membershipSoftCapEfficiency(gameState);
  const membershipWeekly = useMemo(
    () => projectedMembershipPayout(channel, membershipEfficiency),
    [channel, membershipEfficiency]
  );

  const week = gameState.weeksLived || 0;
  // This week's trending topic (deterministic from the week). A matching upload
  // earns the already-wired, pre-clamped trendBonus reach boost.
  const trendingTopic = useMemo(() => trendingTopicForWeek(week, GAME_OPTIONS), [week]);
  const money = gameState.stats?.money ?? 0;
  const energy = gameState.stats?.energy ?? 0;

  // Previously-hidden channel aggregates - now surfaced.
  const subscribers = channel?.subscribers ?? 0;
  const totalViews = channel?.totalViews ?? 0;
  const followers = channel?.followers ?? 0;
  const streamHours = channel?.streamHours ?? 0;
  const avgViewers = channel?.averageViewers ?? 0;
  const totalDonations = channel?.totalDonations ?? 0;
  const totalSubEarnings = channel?.totalSubEarnings ?? 0;
  const totalEarnings = channel?.totalEarnings ?? 0;
  const level = channel?.level ?? 1;
  const experience = channel?.experience ?? 0;
  const paidMembers = channel?.paidMembers ?? 0;
  // `userProfile.name` is the handle and defaults to "Player" (APP-4).
  const channelName = characterName(gameState) || 'Your channel';

  const ownedAccessories = useMemo(
    () =>
      (Object.keys(ACCESSORY_LABELS) as (keyof GamingStreamingState['equipment'])[]).filter(
        (k) => !!channel?.equipment?.[k]
      ).length,
    [channel?.equipment]
  );
  const pcTierSum = useMemo(
    () =>
      (Object.keys(PC_LABELS) as (keyof GamingStreamingState['pcUpgradeLevels'])[]).reduce(
        (s, k) => s + (channel?.pcUpgradeLevels?.[k] ?? 0),
        0
      ),
    [channel?.pcUpgradeLevels]
  );

  const uploadsThisWeek = channel?.lastVideoWeek === week ? channel?.videosThisWeek ?? 0 : 0;

  // Deterministic non-viral baseline projection using the real algorithm lib.
  // Includes this week's trend bonus when the chosen topic is hot, so the
  // preview reflects the reach the upload will actually get.
  const selectedTrendBonus = useMemo(
    () => trendBonusForTopic(selectedGame, week, GAME_OPTIONS),
    [selectedGame, week]
  );
  // Neutral (organic 1.0×, non-viral) baseline - the CENTRE of the estimate.
  const projected = useMemo(
    () => projectVideoOutcome({ quality, subscribers, rollViral: 1, trendBonus: selectedTrendBonus }),
    [quality, subscribers, selectedTrendBonus]
  );
  // Views now carry per-post organic variance, so the preview shows a plausible
  // RANGE rather than a fixed promise. The band mirrors the algorithm's typical
  // organic spread (~0.7×–1.6× of the neutral centre), excluding the rare viral
  // spike and the deepest flops.
  const projectedRange = useMemo(() => {
    // Guard against NaN/Infinity leaking into the displayed range from a
    // corrupt projection (would otherwise render "NaN–NaN").
    const views = isFinite(projected.views) ? Math.max(0, projected.views) : 0;
    const subs = isFinite(projected.subscribersGained) ? Math.max(0, projected.subscribersGained) : 0;
    const lowViews = Math.round(views * 0.7);
    const highViews = Math.round(views * 1.6);
    const lowSubs = Math.round(subs * 0.7);
    const highSubs = Math.round(subs * 1.6);
    return { lowViews, highViews, lowSubs, highSubs };
  }, [projected]);

  const sortedVideos = useMemo(() => {
    const arr = [...videos];
    if (videoSort === 'views') arr.sort((a, b) => (b.views || 0) - (a.views || 0));
    else if (videoSort === 'earnings') arr.sort((a, b) => (b.earnings || 0) - (a.earnings || 0));
    return arr; // 'recent' keeps publish order (newest-first)
  }, [videos, videoSort]);

  const avgVideoViews = videos.length ? Math.round(totalViews / videos.length) : 0;

  const selectedVideo = useMemo<Video | null>(
    () => (selectedVideoId ? videos.find((v) => v.id === selectedVideoId) ?? null : null),
    [selectedVideoId, videos]
  );
  const inDetail = !!selectedVideo;

  const flash = useCallback((message: string) => showToast(message, 'info'), [showToast]);

  const goBack = useCallback(() => {
    if (inDetail) setSelectedVideoId(null);
    else onBack();
  }, [inDetail, onBack]);

  const goTab = useCallback((tab: TabType) => {
    setSelectedVideoId(null);
    setActiveTab(tab);
  }, []);

  const openVideo = useCallback((id: string) => setSelectedVideoId(id), []);
  // Android back closes an open video before it leaves the app (APP-2).
  useAppBack(selectedVideoId != null, () => setSelectedVideoId(null));

  const handlePublish = useCallback(() => {
    if (upload) return; // an upload is still running its progress bar
    if (!title.trim()) {
      flash('Enter a video title first.');
      return;
    }
    const r = publishVideo(
      gameState,
      setGameState,
      {
        title: title.trim(),
        game: selectedGame,
        trendBonus: trendBonusForTopic(selectedGame, week, GAME_OPTIONS),
      },
      week
    );
    if (r.success && r.video && r.outcome) {
      saveGame();
      setTitle('');
      const prior = (channel?.videos ?? []).reduce((m, v) => Math.max(m, v.views ?? 0), 0);
      const summary: VideoSummary = {
        title: r.video.title,
        topic: selectedGame,
        art: videoThumb(r.video),
        views: r.outcome.views,
        newSubs: r.outcome.subscribersGained,
        earnings: r.earnings ?? 0,
        viral: r.outcome.viral,
        priorBestViews: prior,
        levelBefore: r.levelBefore ?? 1,
        levelAfter: r.levelAfter ?? r.levelBefore ?? 1,
        trending: selectedGame === trendingTopic,
        netWorthBefore: calculateNetWorth(gameState),
      };
      setUpload({ video: r.video, summary });
    } else if (r.success) {
      saveGame();
      setTitle('');
      flash(r.message);
    } else {
      flash(r.message);
    }
  }, [gameState, setGameState, saveGame, title, selectedGame, week, flash, channel?.videos, trendingTopic, upload]);

  // The progress bar landed: the existing success flow takes over.
  const finishUpload = useCallback(() => {
    if (!upload) return;
    setVideoSummary(upload.summary);
    setUpload(null);
  }, [upload]);

  const handleAccessory = useCallback(
    (id: keyof GamingStreamingState['equipment']) => {
      const r = buyAccessory(gameState, setGameState, id, ACCESSORY_PRICES[id]);
      if (r.success) saveGame();
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash]
  );

  const handlePCUpgrade = useCallback(
    (id: keyof GamingStreamingState['pcUpgradeLevels']) => {
      const r = upgradePCComponent(gameState, setGameState, id, PC_BASE_PRICES[id]);
      if (r.success) saveGame();
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash]
  );

  // ── Channel tab (YouTube channel page) ─────────────────────────────────────
  const renderChannel = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      {/* The channel banner (S3 §B5): the channel's own key art, the player's
          avatar on it and subscribers as the headline number, on the scrim.
          The rest of the old channel header is one muted line below it. */}
      <View style={styles.bannerWrap}>
        <ChannelBanner
          art={videos[0] ? videoThumb(videos[0]) : MEDIA_ART.chat}
          channelName={channelName}
          subscribers={subscribers}
          hue={STAGE_HUE}
          profile={gameState.userProfile}
          age={getAge(gameState)}
        />
        <Text style={[styles.stageLine, styles.bannerLine, { color: theme.textSecondary }]}>
          {totalViews.toLocaleString('en-US')} views · {videos.length} videos · {streamHours.toFixed(streamHours >= 100 ? 0 : 1)} watch hrs · Lv {level} · Gear {quality.total}/100 {quality.tier.charAt(0).toUpperCase()}{quality.tier.slice(1)}
        </Text>
      </View>

      {videos.length === 0 ? (
        <EmptyState
          icon={<VideoIcon size={scale(24)} color={theme.textSecondary} />}
          observation="Your channel has no videos yet."
          nudge="One upload starts the earnings, the subscribers and the catalog."
          ctaLabel="Record your first video"
          onCtaPress={() => goTab('record')}
        />
      ) : (
        <>
          <SectionTitle
            title="Featured"
            right={<Chip label="All videos" icon={<ChevronRight size={scale(12)} color={theme.textSecondary} />} onPress={() => goTab('videos')} />}
          />
          <Pressable
            onPress={() => openVideo(videos[0].id)}
            accessibilityRole="button"
            accessibilityLabel={`Featured video ${videos[0].title}`}
            style={({ pressed }) => [getGlassCard(darkMode, 6), styles.featuredCard, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.9 }]}
          >
            <VideoThumb v={videos[0]} style={styles.featuredThumb} scrim showPlay overlayTitle />
            <View style={styles.featuredBody}>
              <Text style={[styles.videoMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                {videos[0].game ?? 'General'} · {videos[0].views.toLocaleString('en-US')} views · +{(videos[0].subscribersGained ?? 0).toLocaleString('en-US')} subs
              </Text>
            </View>
          </Pressable>
        </>
      )}

      {/* The three numbers a creator actually decides on. The other twelve are
          a record of what happened, not an input - they live behind the fold. */}
      <StatStrip
        items={[
          { label: 'Followers', value: compact(followers) },
          { label: 'Total $', value: formatMoney(totalEarnings) },
          { label: 'RPM', value: `$${monetization.rpm}` },
        ]}
      />

      <CollapsibleSection
        id="youvideo-all-stats"
        title="All channel stats"
        defaultCollapsed
        summary={`${paidMembers} members · ${compact(totalViews)} views`}
      >
        <KeyValueRow label="Members" value={paidMembers.toLocaleString('en-US')} />
        <KeyValueRow label="$ / viewer" value={`$${monetization.viewerPay}`} />
        <KeyValueRow label="Members / wk (pre-tax)" value={formatMoney(membershipWeekly)} />
        <KeyValueRow label="Donations" value={formatMoney(totalDonations)} />
        <KeyValueRow label="Sub earnings" value={formatMoney(totalSubEarnings)} />
        <KeyValueRow label="Total views" value={totalViews.toLocaleString('en-US')} />
        <KeyValueRow label="Watch hours" value={streamHours.toFixed(streamHours >= 100 ? 0 : 1)} />
        <KeyValueRow label="Average viewers" value={compact(avgViewers)} />
        <KeyValueRow label="Level" value={`${level}`} />
        <KeyValueRow label="Experience" value={compact(experience)} />
      </CollapsibleSection>

      {videos.length > 0 ? (
        <>
          <SectionTitle
            title="Recent videos"
            right={<Chip label="See all" icon={<ChevronRight size={scale(12)} color={theme.textSecondary} />} onPress={() => goTab('videos')} />}
          />
          <VideoList videos={videos.slice(0, 5)} week={week} onOpen={openVideo} theme={theme} />
        </>
      ) : null}
    </ScrollView>
  );

  // ── Record tab (upload composer) ───────────────────────────────────────────
  const renderRecord = () => {
    const capped = uploadsThisWeek >= WEEKLY_VIDEO_CAP;
    const uploading = !!upload;
    const publishDisabled = uploading || !title.trim() || energy < 15 || capped;
    // Live preview stand-in so the composer is thumbnail-led like the real feed.
    // Cover keys off the topic (stable) but a game name typed in the title still
    // wins via VideoThumb's keyword match.
    // While the upload's progress bar runs, the thumbnail is the video that was
    // just published (its title has already been cleared from the field).
    const previewVideo: Video = upload?.video ?? { id: `preview_${selectedGame}`, title: title.trim() || 'Untitled video', game: selectedGame, views: 0, earnings: 0 };
    return (
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        <AppStage
          testID="youvideo-stage"
          hue={STAGE_HUE}
          number={{ value: uploadsThisWeek, label: 'Uploads this week', format: (n) => `${n}/${WEEKLY_VIDEO_CAP}` }}
          style={styles.stage}
        >
          <Text style={[styles.stageLine, { color: theme.textSecondary }]}>
            {subscribers.toLocaleString('en-US')} subscribers · Lv {level}
          </Text>
        </AppStage>

        {/* The composer: the tab's one tier-1 card, holding its one primary. */}
        <DepthCard level="e2" padding="compact">
          <View style={styles.composerInner}>

            <View style={styles.composerHeadRow}>
              <Text style={[styles.composerTitle, { color: theme.text }]}>Create a video</Text>
              <Text style={[styles.videoMeta, { color: theme.textSecondary }]}>{uploadsThisWeek}/{WEEKLY_VIDEO_CAP} this week</Text>
            </View>
            <VideoThumb
              v={previewVideo}
              style={styles.previewThumb}
              badge={uploading ? 'Uploading' : 'Draft'}
              footer={upload ? (
                <UploadProgressBar
                  key={upload.video.id}
                  color={creatorBrand.video.accent}
                  onDone={finishUpload}
                />
              ) : null}
            />

            {/* Title + a shuffle that fills it, so a player does not have to
                type one for every upload (2026-10-11). Typing still works. */}
            <View style={styles.titleRow}>
              <TextInput
                accessibilityLabel="Video title"
                value={title}
                onChangeText={setTitle}
                placeholder="Video title…"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, styles.titleInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
              />
              <Pressable
                onPress={() => {
                  titleShuffles.current += 1;
                  setTitle(suggestVideoTitle(selectedGame, titleShuffles.current, title));
                }}
                accessibilityRole="button"
                accessibilityLabel="Suggest a title"
                style={({ pressed }) => [styles.shuffleBtn, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}
              >
                <Shuffle size={scale(18)} color={theme.textSecondary} />
              </Pressable>
            </View>
            <View style={styles.topicHeadRow}>
              <Text style={[styles.label, { color: theme.textMuted, marginTop: 0 }]}>Topic</Text>
              {trendingTopic ? (
                <Chip label={`Trending: ${trendingTopic}`} icon={<Flame size={scale(11)} color={theme.textSecondary} />} />
              ) : null}
            </View>
            {/* Topics: ONE single-select chip row (S3 §B5). Neutral chips; the
                selected one takes the brand outline. Trending is a flame glyph,
                never an amber fill. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.topicScroller}
              contentContainerStyle={styles.topicRail}
              accessibilityRole="radiogroup"
              testID="youvideo-topics"
            >
              {GAME_OPTIONS.map((g) => {
                const active = selectedGame === g;
                const hot = g === trendingTopic;
                return (
                  <Chip
                    key={g}
                    label={g}
                    size="md"
                    icon={hot ? <Flame size={scale(12)} color={active ? creatorBrand.video.accent : theme.textSecondary} /> : undefined}
                    tint={active ? creatorBrand.video.accent : undefined}
                    selected={active}
                    onPress={() => setSelectedGame(g)}
                    accessibilityLabel={hot ? `${g} (trending, boosted reach)` : g}
                  />
                );
              })}
            </ScrollView>

            {/* The tab's ONE primary, and the only brand-red fill on it. */}
            <MotionPressable onPress={handlePublish} disabled={publishDisabled}
              accessibilityRole="button" accessibilityLabel="Record and upload"
              accessibilityState={{ disabled: publishDisabled, busy: uploading }}
              testID="youvideo-upload"
              style={[styles.publishBtnInner, { backgroundColor: publishDisabled ? theme.surfaceElevated : creatorBrand.video.action }]}>
              <Upload size={scale(16)} color={publishDisabled ? theme.textMuted : uiPalette.white} />
              <Text style={[styles.publishBtnText, { color: publishDisabled ? theme.textMuted : uiPalette.white }]}>
                {uploading ? 'Uploading…' : capped ? 'Weekly cap reached' : energy < 15 ? 'Need 15 energy' : 'Record & upload'}
              </Text>
            </MotionPressable>
            <Text style={[styles.videoMeta, { color: theme.textSecondary }]}>
              {!title.trim() ? 'Add a title to record. ' : ''}Costs 15 energy · {Math.round(energy)} available
            </Text>
          </View>
        </DepthCard>

        <CollapsibleSection
          id="youvideo-reach-details"
          title="Estimated reach"
          summary={`${compact(projectedRange.lowViews)}–${compact(projectedRange.highViews)} views`}
          defaultCollapsed
        >
          <KeyValueRow label="Estimated views" value={`${compact(projectedRange.lowViews)}–${compact(projectedRange.highViews)}`} />
          <KeyValueRow label="New subscribers" value={`+${compact(projectedRange.lowSubs)}–${compact(projectedRange.highSubs)}`} />
          <KeyValueRow label="Gear tier" value={quality.tier.charAt(0).toUpperCase() + quality.tier.slice(1)} />
          <Text style={[styles.recordHint, { color: theme.textSecondary }]}>
            Estimates vary with your topic and gear. Viral uploads can exceed this range.
          </Text>
          <Chip label="Upgrade gear" icon={<Cpu size={scale(12)} color={theme.textSecondary} />} onPress={() => goTab('studio')} />
        </CollapsibleSection>
      </ScrollView>
    );
  };

  // ── Videos tab (thumbnail grid + sort) ─────────────────────────────────────
  const renderVideos = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      {videos.length === 0 ? (
        <EmptyState
          icon={<VideoIcon size={scale(28)} color={theme.textSecondary} />}
          observation="Your catalog is empty."
          nudge="Every video keeps earning after it lands, so the first one is the one that compounds."
          ctaLabel="Go to Record"
          onCtaPress={() => goTab('record')}
        />
      ) : (
        <>
          <AppStage
            testID="youvideo-stage"
            hue={STAGE_HUE}
            number={{ value: totalViews, label: 'Catalog views', format: formatCount }}
            style={styles.stage}
          >
            <Text style={[styles.stageLine, { color: theme.textSecondary }]}>
              {videos.length} {videos.length === 1 ? 'video' : 'videos'} · ${compact(totalEarnings)} earned
            </Text>
          </AppStage>

          {/* Sort chips. */}
          <View style={styles.sortRow}>
            {SORTS.map(({ key, label, icon: Icon }) => (
              <Chip
                key={key}
                label={label}
                size="md"
                icon={<Icon size={scale(13)} color={videoSort === key ? creatorBrand.video.accent : theme.textSecondary} />}
                tint={videoSort === key ? creatorBrand.video.accent : undefined}
                selected={videoSort === key}
                onPress={() => setVideoSort(key)}
                accessibilityLabel={`Sort by ${label}`}
              />
            ))}
          </View>

          {/* YouTube Studio "Content": one grouped list of 16:9 thumbnail rows. */}
          <VideoList videos={sortedVideos} week={week} onOpen={openVideo} theme={theme} testID="youvideo-video-list" />
        </>
      )}
    </ScrollView>
  );

  // ── Video detail sub-page ──────────────────────────────────────────────────
  const renderDetail = (v: Video) => {
    const delta = avgVideoViews > 0 ? Math.round(((v.views - avgVideoViews) / avgVideoViews) * 100) : 0;
    const up = delta >= 0;
    const age = v.uploadedAt != null ? Math.max(0, week - v.uploadedAt) : null;
    return (
      <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        <View style={[getGlassCard(darkMode, 12), styles.detailHeroCard, { backgroundColor: theme.surface, borderColor: darkMode ? theme.glassBorder : theme.border }]}>
          <VideoThumb v={v} style={styles.detailThumb} scrim showPlay />
        </View>

        <Text style={[styles.detailTitle, { color: theme.text }]}>{v.title}</Text>
        <View style={styles.detailMetaRow}>
          <Chip label={v.game ?? 'General'} />
          {age != null ? (
            <Chip label={age === 0 ? 'This week' : `${age}w ago`} icon={<Clock size={scale(11)} color={theme.textMuted} />} />
          ) : null}
          <Chip label={`Quality ${v.quality ?? '?'}/100`} icon={<Gauge size={scale(11)} color={theme.textMuted} />} />
        </View>

        {/* Full per-video readout - surfaces fields the list never showed. */}
        <View style={[getGlassCard(darkMode, 6), styles.statsCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Performance</Text>
          <View style={styles.aGrid}>
            <AnalyticStat Icon={Eye} label="Views" value={v.views.toLocaleString('en-US')} theme={theme} darkMode={darkMode} />
            <AnalyticStat Icon={TrendingUp} label="Earned" value={formatMoney(v.earnings)} theme={theme} darkMode={darkMode} />
            <AnalyticStat Icon={Users} label="Subs" value={`+${(v.subscribersGained ?? 0).toLocaleString('en-US')}`} theme={theme} darkMode={darkMode} />
            {v.rpm != null ? <AnalyticStat Icon={Coins} label="RPM ×" value={`${v.rpm}`} theme={theme} darkMode={darkMode} /> : null}
            {v.likes != null ? <AnalyticStat Icon={Heart} label="Likes" value={compact(v.likes)} theme={theme} darkMode={darkMode} /> : null}
            {v.comments != null ? <AnalyticStat Icon={MessageCircle} label="Comments" value={compact(v.comments)} theme={theme} darkMode={darkMode} /> : null}
          </View>
          {/* A signed change: green up, dangerText down, muted at 0. */}
          <View style={[styles.perfBanner, { backgroundColor: theme.surfaceElevated }]}>
            <TrendingUp size={scale(14)} color={deltaTone(delta, theme.textMuted)} />
            <Text style={[styles.perfText, { color: deltaTone(delta, theme.textMuted) }]}>
              {up ? '+' : ''}{delta}% vs channel average ({compact(avgVideoViews)} views)
            </Text>
          </View>
        </View>

        <View style={styles.detailBackRow}>
          <Chip
            label="Back to all videos"
            size="md"
            icon={<ChevronRight size={scale(13)} color={theme.textSecondary} />}
            onPress={() => setSelectedVideoId(null)}
          />
        </View>
      </ScrollView>
    );
  };

  // ── Studio tab (gear grid) ─────────────────────────────────────────────────
  // The creator desk (IM2 W5): one scene whose gear lights as it is bought.
  const desk = creatorDeskStage(channel);
  const renderStudio = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      <AppStage
        testID="youvideo-stage"
        source={CREATOR_DESK_SOURCE}
        masks={desk.masks}
        accessibilityLabel={desk.label}
        hue={STAGE_HUE}
        number={{ value: quality.total, label: 'Gear score', format: (n) => `${n}/100` }}
        style={styles.stage}
      >
        <Text style={[styles.stageLine, { color: theme.textSecondary }]}>
          {quality.tier.charAt(0).toUpperCase()}{quality.tier.slice(1)} rig · Accessories {ownedAccessories}/5 · PC tiers {pcTierSum}
        </Text>
      </AppStage>

      <SectionTitle title="Studio kit" subtitle="One-time buys that lift your gear score." />
      <View style={styles.gearList}>
        {(Object.keys(ACCESSORY_LABELS) as (keyof GamingStreamingState['equipment'])[]).map((k) => {
          const owned = !!channel?.equipment?.[k];
          return (
            <GearRow
              key={k}
              title={ACCESSORY_LABELS[k]}
              Icon={ACCESSORY_ICON[k]}
              priceLabel={owned ? 'In your kit' : formatMoney(ACCESSORY_PRICES[k] ?? 0)}
              actionLabel={owned ? 'Owned' : 'Buy'}
              done={owned}
              onPress={() => handleAccessory(k)}
              accessibilityLabel={owned ? `${ACCESSORY_LABELS[k]}, owned` : `${ACCESSORY_LABELS[k]}, ${formatMoney(ACCESSORY_PRICES[k] ?? 0)}`}
              theme={theme}
              darkMode={darkMode}
            />
          );
        })}
      </View>

      <SectionTitle title="PC components" subtitle={`Upgrade tiers up to T${MAX_PC_TIER} - each tier adds gear score.`} />
      <View style={styles.gearList}>
        {(Object.keys(PC_LABELS) as (keyof GamingStreamingState['pcUpgradeLevels'])[]).map((k) => {
          const tier = channel?.pcUpgradeLevels?.[k] ?? 0;
          const maxed = tier >= MAX_PC_TIER;
          const cost = Math.round(PC_BASE_PRICES[k] * Math.pow(2, tier));
          return (
            <GearRow
              key={k}
              title={PC_LABELS[k]}
              Icon={PC_ICON[k]}
              tier={tier}
              // The tier chip shows what you OWN; the action names the TARGET,
              // so the two can never be read as the same number.
              priceLabel={maxed ? 'Max tier' : formatMoney(cost)}
              actionLabel={maxed ? 'Maxed' : `→ T${tier + 1}`}
              done={maxed}
              onPress={() => handlePCUpgrade(k)}
              accessibilityLabel={
                maxed
                  ? `${PC_LABELS[k]}, maxed at tier ${tier}`
                  : `${PC_LABELS[k]}, tier ${tier}, upgrade to tier ${tier + 1} for ${formatMoney(cost)}`
              }
              theme={theme}
              darkMode={darkMode}
            />
          );
        })}
      </View>
    </ScrollView>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader
        title={inDetail ? 'Video' : 'YouVideo'}
        onBack={goBack}
        backLabel={inDetail ? 'Back to videos' : 'Back'}
        right={<CashChip value={formatMoney(money)} />}
      />

      <SegmentedControl
        segments={TABS}
        value={activeTab}
        onChange={goTab}
        activeColor={creatorBrand.video.accent}
        style={styles.tabs}
      />

      {inDetail && selectedVideo
        ? renderDetail(selectedVideo)
        : activeTab === 'channel'
        ? renderChannel()
        : activeTab === 'record'
        ? renderRecord()
        : activeTab === 'videos'
        ? renderVideos()
        : renderStudio()}

      <VideoSummaryModal
        summary={videoSummary}
        onClose={() => setVideoSummary(null)}
        // Only when another upload is possible - the cap or energy would
        // refuse it otherwise. Pre-fills a fresh title so it is one tap away.
        onRecordAgain={
          videoSummary && energy >= 15 && uploadsThisWeek < WEEKLY_VIDEO_CAP
            ? () => {
                setVideoSummary(null);
                goTab('record');
                titleShuffles.current += 1;
                setTitle(suggestVideoTitle(selectedGame, titleShuffles.current, videoSummary.title));
              }
            : undefined
        }
      />
    </View>
  );
}

// ── Presentational building blocks ───────────────────────────────────────────

function VideoThumb({
  v,
  style,
  scrim,
  showPlay,
  overlayTitle,
  badge,
  footer,
}: {
  v: Video;
  style: any;
  scrim?: boolean;
  showPlay?: boolean;
  overlayTitle?: boolean;
  badge?: string;
  /** Drawn last, over the bottom edge (the upload progress bar). */
  footer?: React.ReactNode;
}) {
  const durStr = typeof v.duration === 'string' && v.duration.trim() ? v.duration.trim() : null;
  return (
    <ImageBackground source={videoThumb(v)} style={[styles.thumbBase, style]} imageStyle={styles.thumbImg} resizeMode="cover" resizeMethod="resize">
      {scrim ? <ImageScrim height={0.55} strength={0.5} color="#000000" /> : null}
      {badge ? (
        <View pointerEvents="none" style={[styles.thumbChip, styles.thumbBadge]}>
          <Text style={styles.thumbBadgeText}>{badge}</Text>
        </View>
      ) : null}
      {showPlay ? (
        <View pointerEvents="none" style={styles.thumbPlayWrap}>
          <View style={styles.thumbPlayBtn}>
            <Play size={scale(18)} color={uiPalette.white} />
          </View>
        </View>
      ) : null}
      <View pointerEvents="none" style={styles.thumbChipRow}>
        {!badge && <View style={styles.thumbChip}>
          <Eye size={scale(10)} color={uiPalette.white} />
          <Text style={styles.thumbChipText}>{compact(v.views)}</Text>
        </View>}
        {durStr ? (
          <View style={styles.thumbChip}>
            <Clock size={scale(10)} color={uiPalette.white} />
            <Text style={styles.thumbChipText}>{durStr}</Text>
          </View>
        ) : v.game ? (
          <View style={styles.thumbChip}>
            <Text style={styles.thumbChipText}>{v.game}</Text>
          </View>
        ) : null}
      </View>
      {overlayTitle ? (
        <View pointerEvents="none" style={styles.thumbTitleWrap}>
          <Text style={styles.thumbTitleText} numberOfLines={2}>{v.title}</Text>
        </View>
      ) : null}
      {footer}
    </ImageBackground>
  );
}

/** "this week" / "3w ago" from the upload's `weeksLived`, or null when unknown. */
export function videoAgeLabel(v: Pick<Video, 'uploadedAt'>, week: number): string | null {
  if (v.uploadedAt == null) return null;
  const age = Math.max(0, week - v.uploadedAt);
  return age === 0 ? 'this week' : `${age}w ago`;
}

/**
 * YouTube Studio "Content" rows: ONE grouped e1 list, each row a 16:9 thumb,
 * the title, then views and age. Flat rows with hairline dividers; no per-row
 * card, glow or colour.
 */
function VideoList({
  videos,
  week,
  onOpen,
  theme,
  testID,
}: {
  videos: Video[];
  week: number;
  onOpen: (id: string) => void;
  theme: ReturnType<typeof getThemeColors>;
  testID?: string;
}) {
  return (
    <DepthCard level="e1" padding="none" testID={testID}>
      {videos.map((v, i) => {
        const age = videoAgeLabel(v, week);
        return (
          <Pressable
            key={v.id}
            onPress={() => onOpen(v.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open video ${v.title}`}
            testID={`video-row-${v.id}`}
            style={({ pressed }) => [styles.vRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }, pressed && { opacity: 0.85 }]}
          >
            <VideoThumb v={v} style={styles.rowThumb} />
            <View style={styles.vRowBody}>
              <Text style={[styles.videoTitle, { color: theme.text }]} numberOfLines={2}>{v.title}</Text>
              <Text style={[styles.videoMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                {v.views.toLocaleString('en-US')} views{age ? ` · ${age}` : ''}
              </Text>
            </View>
            <ChevronRight size={scale(18)} color={theme.textMuted} />
          </Pressable>
        );
      })}
    </DepthCard>
  );
}

function GearRow({
  title,
  Icon,
  tier,
  priceLabel,
  actionLabel,
  done,
  onPress,
  accessibilityLabel,
  theme,
  darkMode,
}: {
  title: string;
  Icon: IconType;
  tier?: number;
  priceLabel: string;
  actionLabel: string;
  done: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={done}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: done, selected: done }}
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.gearRow, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
    >
      <View style={[getGlassIconContainer(darkMode, 36), { backgroundColor: theme.surfaceElevated, borderColor: theme.border, borderWidth: 1 }]}>
        <Icon size={scale(16)} color={theme.textSecondary} />
      </View>
      <View style={styles.gearRowBody}>
        <Text style={[styles.gearRowName, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.gearRowPrice, { color: theme.textSecondary }]} numberOfLines={1}>
          {priceLabel}
        </Text>
      </View>
      {tier != null && tier > 0 ? <Chip label={`T${tier}`} /> : null}
      <View style={[styles.gearAction, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
        {done ? <Check size={scale(12)} color={theme.textMuted} /> : null}
        <Text style={[styles.gearActionText, { color: done ? theme.textMuted : theme.text }]}>{actionLabel}</Text>
      </View>
    </Pressable>
  );
}

function AnalyticStat({
  Icon,
  label,
  value,
  valueColor,
  theme,
  darkMode,
}: {
  Icon: IconType;
  label: string;
  value: string;
  valueColor?: string;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
}) {
  return (
    <View style={styles.aStat}>
      <View style={[getGlassIconContainer(darkMode, 30), { backgroundColor: theme.surfaceElevated, borderColor: theme.border, borderWidth: 1 }]}>
        <Icon size={scale(13)} color={theme.textSecondary} />
      </View>
      <Text style={[styles.aValue, { color: valueColor ?? theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      <Text style={[styles.aLabel, { color: theme.textSecondary }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** A signed change's colour: green up, `dangerText` down, muted at 0. */
function deltaTone(delta: number, muted: string): string {
  if (!Number.isFinite(delta) || delta === 0) return muted;
  return delta > 0 ? accent.success : accent.dangerText;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  scrollPad: { padding: sp.md, gap: sp.md, paddingBottom: sp['3xl'] },
  tabs: { marginHorizontal: sp.md, marginBottom: sp.sm },

  // The app stage: full-bleed (undoes scrollPad's inset), with one muted line.
  stage: { marginHorizontal: -sp.md },
  stageLine: { fontSize: fs.sm, paddingHorizontal: sp.md, paddingBottom: sp.sm },
  // The channel banner: full-bleed like the stage; its muted line sits BELOW it.
  bannerWrap: { marginHorizontal: -sp.md, marginTop: -sp.md },
  bannerLine: { paddingTop: sp.sm },

  // Featured cover.
  featuredCard: { borderRadius: br.xl, borderWidth: 1, overflow: 'hidden' },
  featuredThumb: { width: '100%', height: scale(200) },
  featuredBody: { padding: sp.md },

  // Thumbnail primitive.
  thumbBase: { backgroundColor: '#0B1220', justifyContent: 'flex-end' },
  thumbImg: { borderRadius: 0 },
  // (the flat `thumbScrim` band is gone - VideoThumb renders ImageScrim)
  thumbPlayWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  thumbPlayBtn: {
    width: scale(44), height: scale(44), borderRadius: scale(22),
    backgroundColor: withAlpha(colors.palette.black, 0.55), alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: withAlpha(uiPalette.white, 0.5),
  },
  thumbChipRow: { position: 'absolute', top: sp.sm, right: sp.sm, flexDirection: 'row', gap: sp.xs },
  thumbChip: {
    flexDirection: 'row', alignItems: 'center', gap: scale(3),
    backgroundColor: withAlpha(colors.palette.black, 0.66), paddingHorizontal: scale(7), paddingVertical: scale(3), borderRadius: br.sm,
  },
  thumbChipText: { color: uiPalette.white, fontSize: fs.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  thumbBadge: { position: 'absolute', top: sp.sm, left: sp.sm },
  thumbBadgeText: { color: uiPalette.white, fontSize: fs.xs, fontWeight: '600' },
  thumbTitleWrap: { padding: sp.md },
  thumbTitleText: { color: uiPalette.white, fontSize: fs.md, fontWeight: typography.weight.bold },

  // Video rows (Channel "Recent videos", the Videos tab): 16:9 thumbs in one list.
  vRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.sm, minHeight: 44 },
  vRowBody: { flex: 1, gap: scale(2) },
  rowThumb: { width: scale(128), height: scale(72), borderRadius: br.md, overflow: 'hidden' },
  videoTitle: { fontSize: fs.sm, fontWeight: '600' },
  videoMeta: { fontSize: fs.xs },

  // Sort chips.
  sortRow: { flexDirection: 'row', gap: sp.xs, flexWrap: 'wrap' },

  // Stat cards / grids.
  statsCard: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },
  aGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  aStat: { alignItems: 'center', gap: scale(3), flexBasis: '30%', flexGrow: 1, minWidth: scale(92), paddingVertical: sp.xs },
  aValue: { fontSize: fs.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  aLabel: { fontSize: fs.xs, fontWeight: '600' },

  // Record composer.
  composerTitle: { flex: 1, fontSize: fs.md, fontWeight: '600', letterSpacing: 0.2 },
  cardTitle: { fontSize: fs.md, fontWeight: '600', letterSpacing: 0.2 },
  composerHeadRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  composerInner: { gap: sp.sm },
  topicScroller: { marginHorizontal: -sp.sm },
  topicRail: { flexDirection: 'row', gap: sp.xs, paddingHorizontal: sp.sm },
  previewThumb: { width: '100%', height: scale(112), borderRadius: br.lg, overflow: 'hidden', marginTop: sp.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  titleInput: { flex: 1 },
  shuffleBtn: { width: 44, height: 44, borderWidth: 1, borderRadius: br.lg, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: br.lg, paddingHorizontal: sp.md, paddingVertical: sp.sm, fontSize: fs.md },
  label: { fontSize: fs.xs, fontWeight: '600' },
  topicHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.xs, marginTop: sp.sm },
  recordHint: { fontSize: fs.sm },

  // The upload CTA (the one brand-red primary).
  publishBtnInner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: sp.sm,
    minHeight: Math.max(44, touchTargets.minimum), paddingHorizontal: sp.md, borderRadius: br.full, overflow: 'hidden',
  },
  publishBtnText: { fontSize: fs.md, fontWeight: '600' },

  // Video detail.
  detailHeroCard: { borderRadius: br['2xl'], borderWidth: 1, overflow: 'hidden' },
  detailThumb: { width: '100%', height: scale(200) },
  detailTitle: { fontSize: fs.xl, fontWeight: typography.weight.bold },
  detailBackRow: { flexDirection: 'row', justifyContent: 'center', marginTop: sp.xs },
  detailMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  perfBanner: { flexDirection: 'row', alignItems: 'center', gap: sp.xs, padding: sp.sm, borderRadius: br.lg, marginTop: sp.xs },
  perfText: { fontSize: fs.xs, fontWeight: '600' },

  // Gear rows.
  gearList: { gap: sp.sm },
  gearRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.sm, borderRadius: br.xl, borderWidth: 1, minHeight: touchTargets.minimum },
  gearRowBody: { flex: 1, gap: scale(2) },
  gearRowName: { fontSize: fs.sm, fontWeight: '600' },
  gearRowPrice: { fontSize: fs.xs, fontVariant: ['tabular-nums'] },
  gearAction: { minHeight: scale(36), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: scale(4), paddingHorizontal: sp.md, borderRadius: br.full, borderWidth: 1 },
  gearActionText: { fontSize: fs.xs, fontWeight: '600' },

});
