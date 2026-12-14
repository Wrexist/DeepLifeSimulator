import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { MEDIA_ART } from './mediaArtAssets';
import { mediaArtForTopic, STREAM_ART_KEYS } from '@/lib/content/mediaArtwork';
import { uiPalette, creatorBrand, getThemeColors, accent, actionColors, colors, typography, withAlpha } from '@/lib/config/theme';
/**
 * GamingStreamingApp - "Streaming", the live half of the creator career.
 *
 * Shares the sibling GamingApp's monetization via `lib/content/` +
 * `ContentActions.ts`, and now its identity colour and its vocabulary: the
 * shared AppHeader/CashChip, SegmentedControl, StatStrip, Chip, SectionTitle,
 * ProgressBar, EmptyState, CollapsibleSection and useToast.
 *
 * Two things were said twice and are now said once. "Go Live" appeared in four
 * places; it lives on the Go Live console (the control) and on a past
 * broadcast ("Stream this again" - a different intent), while the dashboard
 * hero carries one button that opens the console. The five-category box-art
 * grid appeared on both Dashboard and Go Live; it is the SELECTION control, so
 * it belongs to Go Live alone and the dashboard shows the best stream instead.
 *
 * The dashboard reads "current activity + history" (Program 5): while a
 * broadcast is running the live console leads it in place of the box-art hero,
 * so the one thing the channel is doing right now is never a tab away.
 *
 * BRANDED app (S3 §1.1, §B6): Twitch purple (`creatorBrand.stream`) is the
 * active tab, the selected category's outline and the stage pool. Each screen
 * has ONE primary (the global primary token; see IDENTITY below). Numbers are
 * white, icons muted; red means LIVE.
 *
 * The channel preview IS the stage (`ChannelPreview`): OFFLINE / LIVE is its
 * state. Going live flips the pill to a red LIVE with one pulse and one glow
 * breath, and the viewer count counts up while live and again in the recap.
 * The Go Live tab keeps ONE preview mounted across the flip so the moment
 * plays where the player pressed the button.
 *
 * The real-time drain loop and the stale-session resolver are untouched.
 *
 * Tabs: Dashboard / Go Live / History / Shop   (+ category & broadcast pages)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  ImageSourcePropType,
  Pressable,
} from 'react-native';
import {
  Radio,
  Check,
  Activity,
  History,
  ShoppingBag,
  Zap,
  Sparkles,
  Trophy,
  Eye,
  ChevronRight,
  Clock,
  MessageCircle,
  Award,
  Cpu,
  Flame,
  Play,
  Square,
  Calendar,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeQuality } from '@/lib/content/quality';
import { monetizationSummary } from '@/lib/content/monetization';
import { membershipSoftCapEfficiency, projectedMembershipPayout } from '@/contexts/game/actions/weekly/applyContentMemberships';
import { nextHypeStreak, hypeChanceForStreak, HYPE_MAX_CHANCE } from '@/lib/content/streamMeta';
import {
  startLiveStream,
  tickLiveStreamSteps,
  applyLiveSteps,
  finalizeLiveStream,
  buyAccessory,
  upgradePCComponent,
  ACCESSORY_PRICES,
  ACCESSORY_LABELS,
  PC_LABELS,
  PC_BASE_PRICES,
  MAX_PC_TIER,
  LIVE_ENERGY_DRAIN_PER_SEC,
  LIVE_MIN_ENERGY,
  LIVE_TICK_MS,
  LIVE_MAX_TICK_GAP_S,
  LIVE_COMMIT_EVERY_TICKS,
  LIVE_SAVE_EVERY_TICKS,
  liveTickDelta,
  isLiveSessionFromThisRuntime,
} from '@/contexts/game/actions/ContentActions';
import { formatMoney } from '@/utils/moneyFormatting';

import {
  getGlassCard,
  getGlassIconContainer,
} from '@/utils/glassmorphismStyles';
import ProgressRing from '@/components/ui/ProgressRing';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import ProgressBar from '@/components/ui/ProgressBar';
import EmptyState from '@/components/ui/EmptyState';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import KeyValueRow from '@/components/ui/KeyValueRow';
import AppStage from '@/components/stage/AppStage';
import ChannelPreview from '@/components/streaming/ChannelPreview';
import Button from '@/components/ui/Button';
import { useToast } from '@/contexts/ToastContext';
import {
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  responsiveBorderRadius as br,
  scale,
  getAppScreenBottomPadding,
} from '@/utils/scaling';
import { GamingStreamingState, StreamHistoryItem, StreamSession } from '@/contexts/game/types';
import StreamSummaryModal, { type StreamSummary } from './StreamSummaryModal';
import { CREATOR_DESK_SOURCE, creatorDeskStage } from '@/components/creator/creatorDeskMasks';


// The brand: the stage pool, the active tab and the selected outline. The
// primaries stay the global primary token for now (VIS2-7, pinned by
// `vis2OneAccentRemainder`); S3 §1.1 would allow the brand purple there - an
// owner call listed in the Stage 7 reports. Live state keeps semantic red.
const IDENTITY = creatorBrand.stream.accent;
const LIVE_RED = accent.danger; // the LIVE pill and Stop (semantic red)

/** Whole-number counts on the stage ("12,345"), not money. */
const formatCount = (n: number) => Math.round(n).toLocaleString('en-US');

type IconCmp = React.ComponentType<{ size?: number; color?: string }>;
type TabType = 'dashboard' | 'live' | 'history' | 'shop';
type Route =
  | { kind: 'main' }
  | { kind: 'category'; id: string }
  | { kind: 'broadcast'; id: string };

// Presentation-only mirror of lib/content/quality's accessory weights, so gear
// rows can advertise their setup-score contribution (no logic, display text).
const ACCESSORY_QUALITY: Record<keyof GamingStreamingState['equipment'], number> = {
  microphone: 5,
  webcam: 4,
  gamingChair: 2,
  greenScreen: 3,
  lighting: 4,
};

const TABS: { key: TabType; label: string; icon: IconCmp }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: Activity },
  { key: 'live', label: 'Go Live', icon: Radio },
  { key: 'history', label: 'History', icon: History },
  { key: 'shop', label: 'Shop', icon: ShoppingBag },
];

const GAME_OPTIONS = [
  { id: 'fps', name: 'Just Chatting', viewersHint: 'Wide audience' },
  { id: 'rpg', name: 'RPG Marathon', viewersHint: 'Loyal core' },
  { id: 'esports', name: 'Competitive', viewersHint: 'Skill-based hype' },
  { id: 'creative', name: 'Creative / Art', viewersHint: 'Niche, sticky' },
  { id: 'speedrun', name: 'Speedrun', viewersHint: 'Big spikes if PB' },
];

// Shared original artwork; saved category names and IDs are unchanged.
function gameArtFor(name: string): ImageSourcePropType {
  const option = GAME_OPTIONS.find(o => o.name === name || o.id === name);
  return MEDIA_ART[option ? STREAM_ART_KEYS[option.id] : mediaArtForTopic(name) ?? 'competitive'];
}

// "Quick (30 min)" -> ["Quick", "30 min"] (still used by the broadcast detail
// header to split a stored label).
function splitDur(label: string): [string, string] {
  const m = label.match(/^(.*?)\s*\((.*)\)$/);
  return m ? [m[1], m[2]] : [label, ''];
}

// Counts read in full up to 10,000 and abbreviate above (12.35K), so a big
// channel's numbers fit a quarter-width stat tile.
const fmt = (n?: number) => formatMoney(Math.round(n ?? 0), false);

interface Props {
  onBack: () => void;
}

export default function GamingStreamingApp({ onBack }: Props) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);
  // Icon wells are neutral: the brand colour is for the one primary (S3 §1.1).
  const neutralIcon = { backgroundColor: theme.surfaceElevated, borderWidth: 1, borderColor: theme.border };

  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [route, setRoute] = useState<Route>({ kind: 'main' });
  const [selectedGame, setSelectedGame] = useState(GAME_OPTIONS[0]);

  // PERF-6: live ticks measured but not yet committed to GameState. The loop
  // accrues every second here and commits them in one updater every few
  // seconds (and on Stop / unmount), so a broadcast no longer publishes a
  // full-state commit - waking every subscriber - once a second. The console
  // renders the projection, which is exactly what the commit will produce.
  const pendingStepsRef = useRef<number[]>([]);
  const [pendingSteps, setPendingSteps] = useState<readonly number[]>([]);
  const liveView = useMemo(
    () => (pendingSteps.length ? applyLiveSteps(gameState, pendingSteps) : gameState),
    [gameState, pendingSteps]
  );

  const channel = gameState.gamingStreaming;
  const streamHistory = useMemo(() => channel?.streamHistory ?? [], [channel?.streamHistory]);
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
  // taxed with the rest of the week's income, so the tile says "before tax".
  // Billed on CURRENT subscribers, as the tick does - not the stored
  // `paidMembers`, which is last week's count. The efficiency reads net worth,
  // which is identity-memoised, so this is cheap per render.
  const membershipEfficiency = membershipSoftCapEfficiency(gameState);
  const membershipWeekly = useMemo(
    () => projectedMembershipPayout(channel, membershipEfficiency),
    [channel, membershipEfficiency]
  );

  const week = gameState.weeksLived || 0;
  const money = gameState.stats?.money ?? 0;
  const energy = liveView.stats?.energy ?? 0;

  const level = channel?.level ?? 1;
  const experience = channel?.experience ?? 0;
  const ownedAccessories = channel?.equipment
    ? Object.values(channel.equipment).filter(Boolean).length
    : 0;
  const streamsThisWeek =
    channel?.lastStreamWeek === week ? channel?.streamsThisWeek ?? 0 : 0;
  // The in-progress real-time broadcast, if any (null-guarded - absent on old
  // saves and whenever offline).
  const liveStream = liveView.gamingStreaming?.currentStream;
  const liveSession = liveStream?.live ? liveStream : null;
  const isLiveNow = !!liveSession;
  // The preview's LIVE pill means broadcasting NOW. A stream earlier this
  // in-game week is said in words on the stage line instead.
  const streamedThisWeek = !isLiveNow && streamsThisWeek > 0;
  // Hype-train chance the NEXT stream would roll, given the streak it would be
  // on (consecutive-week streak → higher, bounded at HYPE_MAX_CHANCE).
  const projectedStreak = nextHypeStreak(channel?.hypeStreak, channel?.lastStreamWeek, week);
  const projectedHypeChance = hypeChanceForStreak(projectedStreak);

  // Group history by category so tiles / detail pages can aggregate cheaply.
  const historyByGame = useMemo(() => {
    const m: Record<string, StreamHistoryItem[]> = {};
    for (const s of streamHistory) (m[s.game] ||= []).push(s);
    return m;
  }, [streamHistory]);

  const statsFor = useCallback(
    (name: string) => {
      const list = historyByGame[name] ?? [];
      let viewers = 0, peak = 0, earnings = 0, subs = 0, followers = 0, donations = 0, chat = 0;
      for (const s of list) {
        viewers += s.viewers;
        peak = Math.max(peak, s.viewers);
        earnings += s.earnings;
        subs += s.subscribers ?? 0;
        followers += s.followers ?? 0;
        donations += s.donations ?? 0;
        chat += s.chatMessages ?? 0;
      }
      const count = list.length;
      return {
        count, viewers, peak, earnings, subs, followers, donations, chat,
        avg: count ? Math.round(viewers / count) : 0,
        list,
      };
    },
    [historyByGame]
  );

  const detailCategory = useMemo(
    () => (route.kind === 'category' ? GAME_OPTIONS.find((o) => o.id === route.id) ?? null : null),
    [route]
  );
  const detailBroadcast = useMemo(
    () => (route.kind === 'broadcast' ? streamHistory.find((s) => s.id === route.id) ?? null : null),
    [route, streamHistory]
  );

  const flash = useCallback((message: string) => showToast(message, 'info'), [showToast]);

  const goBack = useCallback(() => {
    if (route.kind !== 'main') setRoute({ kind: 'main' });
    else onBack();
  }, [route.kind, onBack]);

  const goLiveWith = useCallback((name: string) => {
    const opt = GAME_OPTIONS.find((o) => o.name === name);
    if (opt) setSelectedGame(opt);
    setActiveTab('live');
    setRoute({ kind: 'main' });
  }, []);

  // Refs so the interval closure and the ref-stable Stop handler always read the
  // freshest state/week without re-subscribing the drain loop every render.
  const gameStateRef = useRef(gameState);
  const weekRef = useRef(week);
  // Sync refs AFTER commit (not during render): React may replay or discard a
  // render, so mutating a ref in the render body can leak an uncommitted
  // snapshot into the drain interval / Stop handler that read these refs.
  useEffect(() => {
    gameStateRef.current = gameState;
    weekRef.current = week;
  }, [gameState, week]);

  const handleGoLive = useCallback(() => {
    const r = startLiveStream(gameState, setGameState, { game: selectedGame.name }, week);
    if (r.success) saveGame();
    else flash(r.message);
  }, [gameState, setGameState, saveGame, selectedGame, week, flash]);

  // Stop (manual or auto). Ref-stable: reads live state via refs so the drain
  // effect can depend on it without re-subscribing. Idempotent - finalize is a
  // no-op once the session is cleared, so a manual Stop racing an auto-stop
  // can't double-pay.
  // The recap shown after a broadcast ends - manual Stop and out-of-energy
  // alike. It used to be a two-line alert (manual) or a toast (auto-stop).
  const [summary, setSummary] = useState<StreamSummary | null>(null);
  const handleStopStream = useCallback(
    (autoStopped: boolean) => {
      // Fold the uncommitted seconds in first: commit them, and finalize from
      // the same projection so the payout counts every second streamed.
      const steps = pendingStepsRef.current;
      pendingStepsRef.current = [];
      setPendingSteps([]);
      tickLiveStreamSteps(setGameState, steps);
      const before = applyLiveSteps(gameStateRef.current, steps);
      const elapsed = before.gamingStreaming?.currentStream?.elapsedSeconds ?? 0;
      const priorBest = before.gamingStreaming?.bestStream?.viewers ?? 0;
      const r = finalizeLiveStream(
        before,
        setGameState,
        { autoStopped },
          weekRef.current
      );
      if (r.success && r.stream && r.outcome) {
        saveGame();
        setSummary({
          game: r.stream.game,
          art: gameArtFor(r.stream.game),
          seconds: elapsed,
          viewers: r.outcome.viewers,
          newFollowers: r.outcome.newFollowers,
          newSubs: r.outcome.newSubs,
          donations: r.outcome.donations,
          earnings: r.earnings ?? 0,
          hypeTrain: r.outcome.hypeTrain,
          autoStopped,
          newBest: r.outcome.viewers > priorBest && r.outcome.viewers > 0,
          levelBefore: r.levelBefore ?? 1,
          levelAfter: r.levelAfter ?? r.levelBefore ?? 1,
        });
      } else if (r.success) {
        saveGame();
        flash(r.message);
      }
    },
    [setGameState, saveGame, flash]
  );

  // Real-time drain loop: while live, every LIVE_TICK_MS drain energy + accrue
  // viewers; when energy hits 0 the stream auto-stops. The interval is cleared
  // on Stop, on auto-stop (isLiveNow flips false), AND on unmount - so no leaked
  // timers and no setState-after-unmount.
  //
  // Ref-stable on purpose: the effect depends on `isLiveNow` ALONE. It used to
  // also depend on the Stop handler and `saveGame`, so any re-render that
  // produced a new identity tore the interval down and started a fresh one-
  // second wait - on a device where something re-renders this screen more often
  // than once a second, the first tick never landed and the broadcast sat at
  // 0:00 (tester report, 2026-10-10). Accrual is also measured from the wall
  // clock rather than assumed to be one second per callback, so a late or
  // coalesced timer still pays out the time that really passed. The gap is
  // capped, so time the app spent suspended in the background is not charged.
  //
  // The clock itself lives outside this component (`liveTickDelta`) and the
  // loop ticks once immediately on mount, so a screen that keeps re-mounting
  // still advances the broadcast - the old-save 0:00 report (2026-10-11).
  const handleStopStreamRef = useRef(handleStopStream);
  const saveGameRef = useRef(saveGame);
  useEffect(() => {
    handleStopStreamRef.current = handleStopStream;
    saveGameRef.current = saveGame;
  }, [handleStopStream, saveGame]);
  useEffect(() => {
    if (!isLiveNow) return;
    let ticksSinceCommit = 0;
    let ticksSinceSave = 0;
    const flush = (updateView: boolean) => {
      const steps = pendingStepsRef.current;
      if (!steps.length) return false;
      pendingStepsRef.current = [];
      tickLiveStreamSteps(setGameState, steps);
      if (updateView) setPendingSteps([]);
      ticksSinceCommit = 0;
      return true;
    };
    // Checkpoint accrued progress so a crash/kill mid-stream can't make the
    // stale-session resolver finalize from a much older snapshot. saveGame
    // waits for the commit above before it reads, so it writes the new seconds.
    const checkpoint = () => {
      ticksSinceSave = 0;
      saveGameRef.current();
    };
    const runTick = () => {
      const gs = applyLiveSteps(gameStateRef.current, pendingStepsRef.current);
      const session = gs.gamingStreaming?.currentStream;
      if (!session?.live) return;
      const energyNow = gs.stats?.energy ?? 0;
      if (energyNow <= 0) {
        handleStopStreamRef.current(true);
        return;
      }
      const deltaSeconds = liveTickDelta(session.id, session.startedAtMs);
      if (deltaSeconds <= 0) return;
      pendingStepsRef.current = [...pendingStepsRef.current, deltaSeconds];
      // A capped gap means the app was suspended or the JS thread stalled:
      // commit straight away rather than sit on the time that passed.
      const saveDue = ++ticksSinceSave >= LIVE_SAVE_EVERY_TICKS;
      if (++ticksSinceCommit >= LIVE_COMMIT_EVERY_TICKS || deltaSeconds >= LIVE_MAX_TICK_GAP_S || saveDue) {
        flush(true);
        if (saveDue) checkpoint();
      } else {
        setPendingSteps(pendingStepsRef.current);
      }
    };
    runTick();
    const interval = setInterval(runTick, LIVE_TICK_MS);
    // Going to the background: the OS may kill the app without another JS
    // turn, and the app-level background save only writes what is committed.
    // Commit the pending seconds and checkpoint them now.
    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next !== 'background' && next !== 'inactive') return;
      if (flush(true)) checkpoint();
    });
    return () => {
      clearInterval(interval);
      appStateSub.remove();
      // Unmount (tab away / re-mount) or the session ended: the clock already
      // stamped these seconds, so commit them or they would be lost. Once the
      // session is finalized this is a no-op (the steps need a live session).
      flush(false);
      setPendingSteps([]);
    };
  }, [isLiveNow, setGameState]);

  // Safety: if a live session survived a save/reload (app closed mid-stream),
  // resolve it once on mount instead of letting it stream forever - but ONLY
  // when it really did come from a previous app launch.
  //
  // This used to finalize ANY live session it found on mount, and a remount is
  // indistinguishable from a relaunch by inspection: the player switching to
  // another tab for two seconds unmounts this screen exactly as an app kill
  // does. So tabbing away ENDED the broadcast, and coming back showed a stream
  // that "never goes all the way through on its own" (tester report, 2026-09-06).
  // `isLiveSessionFromThisRuntime` supplies the missing distinction from the
  // session's existing `startedAtMs`; nothing is added to the save format.
  const resolvedStaleRef = useRef(false);
  useEffect(() => {
    if (resolvedStaleRef.current) return;
    resolvedStaleRef.current = true;
    const ch = gameStateRef.current.gamingStreaming;
    if (ch?.currentStream?.live && !isLiveSessionFromThisRuntime(ch)) {
      const r = finalizeLiveStream(
        gameStateRef.current,
        setGameState,
        { autoStopped: true },
          weekRef.current
      );
      if (r.success) saveGame();
    }
  }, [setGameState, saveGame]);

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

  // ── Shared building blocks ────────────────────────────────────────────────

  // Twitch VOD row: box-art thumb + duration badge + peak viewers + metrics.
  const renderVodCard = (s: StreamHistoryItem) => (
    <Pressable
      key={s.id}
      onPress={() => setRoute({ kind: 'broadcast', id: s.id })}
      accessibilityRole="button"
      accessibilityLabel={`${s.game} broadcast, ${fmt(s.viewers)} peak viewers, view details`}
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.vodCard, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.vodThumbWrap}>
        <Image source={gameArtFor(s.game)} style={styles.vodThumb} resizeMode="cover" resizeMethod="resize" />
        <View pointerEvents="none" style={styles.thumbScrim} />
        <View pointerEvents="none" style={styles.vodDurBadge}>
          <Clock size={scale(9)} color={uiPalette.white} />
          <Text style={styles.vodDurText}>{s.duration}m</Text>
        </View>
      </View>
      <View style={styles.vodBody}>
        <View style={styles.rowTopLine}>
          <Text style={[styles.vodGame, { color: theme.text }]} numberOfLines={1}>{s.game}</Text>
          <ChevronRight size={scale(15)} color={theme.textMuted} />
        </View>
        <View style={styles.vodPeakRow}>
          <View style={styles.peakPill}>
            <Eye size={scale(11)} color={theme.textMuted} />
            <Text style={[styles.peakVal, { color: theme.text }]}>{fmt(s.viewers)}</Text>
            <Text style={[styles.peakLabel, { color: theme.textMuted }]}>peak</Text>
          </View>
          {s.uploadedAt != null ? (
            <View style={[styles.weekChip, { borderColor: theme.border }]}>
              <Calendar size={scale(10)} color={theme.textMuted} />
              <Text style={[styles.weekChipText, { color: theme.textSecondary }]}>{formatLifeWeek(s.uploadedAt, gameState.lifeStartWeek)}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.vodMeta, { color: theme.textSecondary }]} numberOfLines={1}>
          +{s.subscribers} subs · +{s.followers} followers ·{' '}
          <Text style={{ color: theme.text }}>{formatMoney(s.earnings ?? 0)}</Text>
        </Text>
      </View>
    </Pressable>
  );

  // ── Dashboard (Twitch channel home) ───────────────────────────────────────

  const renderDashboard = () => {
    const lastGame = streamHistory[0]?.game ?? selectedGame.name;
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {/* The channel stage (S3 §B6): followers on the brand-purple pool, and
            the channel preview on it - OFFLINE or LIVE is its state. A running
            broadcast shows live in the same preview and its console under it,
            so what the channel is doing now is never a tab away. */}
        <AppStage
          testID="streaming-stage"
          hue={IDENTITY}
          number={{ value: channel?.followers ?? 0, label: 'Followers', format: formatCount }}
          style={styles.stage}
        >
          <View style={styles.stagePreview}>
            <ChannelPreview
              art={gameArtFor(liveSession?.game ?? lastGame)}
              live={isLiveNow}
              title={liveSession?.game ?? lastGame}
              viewers={liveSession?.viewers ?? 0}
              hue={IDENTITY}
              meta={liveSession ? renderLiveMeta(liveSession) : null}
              testID="streaming-dashboard-preview"
            />
          </View>
          <Text style={[styles.stageLine, { color: theme.textSecondary }]} numberOfLines={2}>
            {fmt(channel?.averageViewers)} avg viewers · Level {level} creator · last: {lastGame}
            {streamedThisWeek ? ' · streamed this week' : ''}
          </Text>
        </AppStage>

        {liveSession ? (
          renderLiveConsole(liveSession)
        ) : (
          // The dashboard's one primary. It only opens the console (category +
          // energy gate live there), which is why it is never disabled here -
          // the gate would be a lie this far from the control.
          <Pressable onPress={() => setActiveTab('live')}
            accessibilityRole="button" accessibilityLabel="Open the Go Live console"
            style={({ pressed }) => [styles.publishBtn, { backgroundColor: actionColors.primary }, pressed && { opacity: 0.8 }]}>
            <Play size={scale(15)} color={uiPalette.white} />
            <Text style={styles.publishBtnText}>Go live</Text>
          </Pressable>
        )}

        {/* The three numbers a streamer decides on. The rest of the revenue
            readout is a record of what happened - it lives behind the fold. */}
        <StatStrip
          items={[
            { label: 'Followers', value: fmt(channel?.followers) },
            { label: 'Subs', value: fmt(channel?.subscribers) },
            { label: 'Members / wk', value: formatMoney(membershipWeekly), sub: 'before tax' },
          ]}
        />

        {/* Stream health - setup ring + partner level + gear/rig sub-scores. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle
            title="Stream health"
            right={<Chip label="Upgrade" onPress={() => setActiveTab('shop')} />}
          />
          <View style={styles.levelLine}>
            <Award size={scale(13)} color={theme.textMuted} />
            <Text style={[styles.levelText, { color: theme.text }]}>Level {level}</Text>
            <Text style={[styles.xpText, { color: theme.textMuted }]}>{fmt(experience)} XP</Text>
          </View>
          {quality.total > 0 ? (
            <View style={styles.healthRow}>
              <ProgressRing
                value={quality.total}
                size={78}
                strokeWidth={7}
                ambient={false}
                accentColor={theme.text}
                trackColor={theme.border}
                surfaceColor={theme.surface}
                borderColor={theme.border}
                inkColor={theme.text}
                label={`Setup quality ${quality.total} of 100`}
              >
                <Text style={[styles.ringTier, { color: theme.text }]}>{quality.tier.charAt(0).toUpperCase()}{quality.tier.slice(1)}</Text>
                <Text style={[styles.ringTierSub, { color: theme.textMuted }]}>setup</Text>
              </ProgressRing>
              <View style={styles.healthMeta}>
                <MeterRow label="Gear" value={quality.accessories} max={18} theme={theme} />
                <MeterRow label="Rig" value={Math.min(100, quality.pc)} max={100} theme={theme} />
              </View>
            </View>
          ) : (
            // A 0% ring beside two empty bars said nothing: one muted line does.
            <Text testID="streaming-health-empty" style={[styles.recordHint, { color: theme.textMuted }]}>
              No gear yet - setup quality 0/100. Gear from the Shop raises your viewers.
            </Text>
          )}
        </View>

        <CollapsibleSection
          id="streaming-all-revenue"
          title="All revenue"
          defaultCollapsed
          summary={`${formatMoney(channel?.totalEarnings ?? 0)} lifetime`}
        >
          <KeyValueRow label="$ / viewer" value={`$${monetization.viewerPay.toFixed(3)}`} />
          <KeyValueRow label="RPM" value={`$${monetization.rpm.toFixed(2)}`} />
          <KeyValueRow label="Members" value={fmt(channel?.paidMembers)} />
          <KeyValueRow label="Total views" value={fmt(channel?.totalViews)} />
          <KeyValueRow label="Watch hours" value={fmt(Math.round(channel?.streamHours ?? 0))} />
          <KeyValueRow label="Donations" value={formatMoney(channel?.totalDonations ?? 0)} />
          <KeyValueRow label="Sub earnings" value={formatMoney(channel?.totalSubEarnings ?? 0)} />
          <KeyValueRow label="Total earned" value={formatMoney(channel?.totalEarnings ?? 0)} />
        </CollapsibleSection>

        {/* Best stream. */}
        {channel?.bestStream ? (
          <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionTitle title="Best stream" />
            <View style={styles.bestRow}>
              <View style={[getGlassIconContainer(darkMode, 44), { backgroundColor: theme.surfaceElevated, borderWidth: 1, borderColor: theme.border }]}>
                <Trophy size={scale(20)} color={theme.textSecondary} />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.bestTitle, { color: theme.text }]} numberOfLines={1}>{channel.bestStream.game}</Text>
                <Text style={[styles.bestSub, { color: theme.textSecondary }]}>
                  {fmt(channel.bestStream.viewers)} peak · {channel.bestStream.duration}m · {formatMoney(channel.bestStream.earnings ?? 0)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>
    );
  };

  // Format elapsed seconds as mm:ss for the live timer.
  const fmtElapsed = (secs: number): string => {
    const s = Math.max(0, Math.floor(secs));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${mm}:${ss.toString().padStart(2, '0')}`;
  };

  // The live preview's meta line: elapsed time and chat.
  const renderLiveMeta = (session: StreamSession) => (
    <View style={styles.monitorMetaRow}>
      <View style={styles.monitorMeta}>
        <Clock size={scale(12)} color={colors.dark.textSecondary} />
        <Text style={styles.monitorMetaText}>{fmtElapsed(session.elapsedSeconds ?? 0)} elapsed</Text>
      </View>
      <View style={styles.monitorMeta}>
        <MessageCircle size={scale(12)} color={colors.dark.textSecondary} />
        <Text style={styles.monitorMetaText}>{fmt(session.chatMessages)} chat</Text>
      </View>
    </View>
  );

  // ── LIVE console - energy runway, session stats and Stop. ─────────────────
  // The picture itself is the `ChannelPreview` above it (live state), so this
  // is a fragment under the stage: the Go Live tab and the dashboard both put
  // it inside THEIR ScrollView - nesting two scroll views would break the
  // outer scroll.
  const renderLiveConsole = (session: StreamSession) => {
    const elapsed = session.elapsedSeconds ?? 0;
    const liveViewers = session.viewers ?? 0;
    const energyPct = Math.max(0, Math.min(100, energy));
    // Seconds of stream left at the current drain rate (rough runway readout).
    const secondsLeft = Math.max(0, Math.floor(energy / LIVE_ENERGY_DRAIN_PER_SEC));
    const low = energy < 20;
    return (
      <>
        {/* Energy bar - drains in real time; empties → auto-stop. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.capRow}>
            <View style={styles.hintRow}>
              <Zap size={scale(13)} color={low ? accent.dangerText : theme.textMuted} />
              <Text style={[styles.capLabel, { color: theme.textSecondary }]}>Energy</Text>
            </View>
            <Text style={[styles.capValue, { color: low ? accent.dangerText : theme.text }]}>{Math.round(energy)} / 100</Text>
          </View>
          <ProgressBar value={energyPct / 100} color={low ? accent.danger : theme.textSecondary} height={scale(7)} label="Energy" />
          <Text style={[styles.recordHint, { color: theme.textMuted, marginTop: sp.xs }]}>
            Streaming drains energy live - about {fmtElapsed(secondsLeft)} left before you run out.
          </Text>
        </View>

        {/* Live session stats. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Live session" />
          <StatStrip
            items={[
              { label: 'Viewers', value: fmt(liveViewers) },
              { label: 'Elapsed', value: fmtElapsed(elapsed) },
              { label: 'Chat', value: fmt(session.chatMessages) },
              { label: 'Setup', value: quality.tier.charAt(0).toUpperCase() + quality.tier.slice(1) },
            ]}
          />
        </View>

        {/* Stop Stream - end + finalise the broadcast. */}
        <Pressable
          onPress={() => handleStopStream(false)}
          accessibilityRole="button"
          accessibilityLabel="Stop stream"
          style={({ pressed }) => [styles.publishBtn, { backgroundColor: LIVE_RED }, pressed && { opacity: 0.85 }]}
        >
          <Square size={scale(14)} color={uiPalette.white} />
          <Text style={styles.publishBtnText}>Stop stream</Text>
        </Pressable>
      </>
    );
  };

  // ── Go Live (broadcast console) ───────────────────────────────────────────
  // ONE ScrollView and ONE ChannelPreview in the same slot whether or not the
  // broadcast is running, so pressing Go live flips the SAME preview to LIVE
  // (one pulse, one glow breath) instead of swapping in a different card.

  const renderLive = () => {
    const canGo = energy >= LIVE_MIN_ENERGY;
    const capped = streamsThisWeek >= 5;
    const ready = canGo && !capped;
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        <ChannelPreview
          art={liveSession ? gameArtFor(liveSession.game) : MEDIA_ART[STREAM_ART_KEYS[selectedGame.id]]}
          live={!!liveSession}
          offlineLabel="Preview"
          title={liveSession?.game ?? selectedGame.name}
          viewers={liveSession?.viewers ?? 0}
          hue={IDENTITY}
          topRight={liveSession ? null : (
            <View style={styles.monitorTierChip}>
              <Cpu size={scale(11)} color={colors.dark.textSecondary} />
              <Text style={styles.monitorTierText}>{quality.tier.charAt(0).toUpperCase()}{quality.tier.slice(1)} · {quality.total}</Text>
            </View>
          )}
          meta={liveSession ? renderLiveMeta(liveSession) : (
            <View style={styles.monitorMetaRow}>
              <View style={styles.monitorMeta}>
                <Zap size={scale(12)} color={colors.dark.textSecondary} />
                <Text style={styles.monitorMetaText}>Uses about {LIVE_ENERGY_DRAIN_PER_SEC} energy a second while live</Text>
              </View>
              <View style={styles.monitorMeta}>
                <Eye size={scale(12)} color={colors.dark.textSecondary} />
                <Text style={styles.monitorMetaText}>{selectedGame.viewersHint}</Text>
              </View>
            </View>
          )}
          testID="streaming-live-preview"
        />

        {liveSession ? renderLiveConsole(liveSession) : (
        <>
        {/* Broadcast console - weekly cap + hype + the one loud Go Live CTA. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.capRow}>
            <Text style={[styles.capLabel, { color: theme.textSecondary }]}>Streams this week</Text>
            <Text style={[styles.capValue, { color: capped ? accent.warning : theme.text }]}>{streamsThisWeek} / 5</Text>
          </View>
          <ProgressBar value={streamsThisWeek / 5} color={capped ? accent.warning : theme.textSecondary} height={scale(7)} label="Streams this week" />
          <View style={[styles.hintRow, { marginTop: sp.sm }]}>
            <Zap size={scale(13)} color={canGo ? theme.textMuted : accent.dangerText} />
            <Text style={[styles.recordHint, { color: theme.textMuted, marginTop: 0 }]}>
              Energy {Math.round(energy)} · Stop anytime to collect earnings.
            </Text>
          </View>
          <Pressable
            onPress={handleGoLive}
            disabled={!ready}
            accessibilityRole="button"
            // A11Y-7: speak what the button shows, including why it is off.
            accessibilityLabel={capped ? 'Go live, weekly cap reached' : canGo ? 'Go live' : `Go live, need ${LIVE_MIN_ENERGY} energy`}
            accessibilityState={{ disabled: !ready }}
            style={({ pressed }) => [styles.publishBtnWrap, pressed && { opacity: 0.85 }]}
          >
            {/* The tab's ONE primary. */}
            <View style={[styles.publishBtn, { backgroundColor: canGo && !capped ? actionColors.primary : theme.surfaceElevated }]}>
              <Play size={scale(15)} color={ready ? uiPalette.white : theme.textMuted} />
              <Text style={[styles.publishBtnText, { color: ready ? uiPalette.white : theme.textMuted }]}>
                {capped ? 'Weekly cap reached' : canGo ? 'Go live' : `Need ${LIVE_MIN_ENERGY} energy`}
              </Text>
            </View>
          </Pressable>
        </View>
        {/* Category - the SELECTION control, so it lives here and nowhere else. */}
        <View style={styles.section}>
          <SectionTitle title="Category" subtitle="Pick what you are streaming." />
          <View style={styles.tileGrid}>
            {GAME_OPTIONS.map((g) => {
              const selected = selectedGame.id === g.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setSelectedGame(g)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Stream ${g.name}`}
                  style={({ pressed }) => [getGlassCard(darkMode, 6),
                    styles.gameTile,
                    { backgroundColor: theme.surface, borderColor: selected ? IDENTITY : theme.border, borderWidth: 2 }, pressed && { opacity: 0.9 }]}
                >
                  <View style={styles.gameTileClip}>
                    <Image source={MEDIA_ART[STREAM_ART_KEYS[g.id]]} style={styles.gameTileImg} resizeMode="cover" resizeMethod="resize" />
                    {selected ? (
                      <View style={styles.gameTileCheck}>
                        <Check size={scale(12)} color={uiPalette.white} />
                      </View>
                    ) : null}
                  </View>
                  <View pointerEvents="none" style={styles.gameTileLabel}>
                    <Text style={[styles.gameTileName, { color: theme.text }]}>{g.name}</Text>
                    <Text style={[styles.gameTileHint, { color: theme.textSecondary }]} numberOfLines={1}>{g.viewersHint}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <View style={styles.hypeHeadRow}>
            <View style={[styles.hintRow, { flex: 1 }]}>
              <Flame size={scale(12)} color={theme.textMuted} />
              <Text style={[styles.recordHint, { color: theme.textMuted }]}>
                Hype-train chance {Math.round(projectedHypeChance * 100)}%
                {projectedStreak > 1 ? ` · ${projectedStreak}-week streak` : ''}
              </Text>
            </View>
            <Text style={[styles.hypeMax, { color: theme.textMuted }]}>max {Math.round(HYPE_MAX_CHANCE * 100)}%</Text>
          </View>
          <ProgressBar
            value={projectedHypeChance / HYPE_MAX_CHANCE}
            color={theme.textSecondary}
            height={scale(7)}
            label="Hype-train chance"
            style={styles.hypeBar}
          />
        </View>
        </>
        )}
      </ScrollView>
    );
  };

  // ── History (past broadcasts) ─────────────────────────────────────────────

  const renderHistory = () => (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
    >
      {streamHistory.length === 0 ? (
        <EmptyState
          icon={<History size={scale(26)} color={theme.textSecondary} />}
          observation="No broadcasts yet."
          nudge="Every stream you finish is banked here with its peak viewers and what it paid."
          ctaLabel="Go live"
          onCtaPress={() => setActiveTab('live')}
        />
      ) : (
        <>
          <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionTitle title="Broadcast summary" />
            <StatStrip
              items={[
                { label: 'Broadcasts', value: fmt(streamHistory.length) },
                { label: 'Avg viewers', value: fmt(channel?.averageViewers) },
                { label: 'Hours', value: fmt(Math.round(channel?.streamHours ?? 0)) },
                { label: 'Peak', value: fmt(channel?.bestStream?.viewers) },
              ]}
            />
          </View>
          {streamHistory.slice(0, 50).map(renderVodCard)}
        </>
      )}
    </ScrollView>
  );

  // ── Shop (studio gear) ────────────────────────────────────────────────────

  // The creator desk (IM2 W5, IM4-03): the shop's hero is the setup itself,
  // each piece of gear lit once it is owned; the rows below stay the list.
  const desk = creatorDeskStage(channel);
  const renderShop = () => (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
    >
      <AppStage
        testID="streaming-shop-stage"
        source={CREATOR_DESK_SOURCE}
        masks={desk.masks}
        accessibilityLabel={desk.label}
        hue={IDENTITY}
        style={styles.stage}
      />
      {/* Setup summary - links gear spend to the quality score. */}
      <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.bestRow}>
          <View style={[getGlassIconContainer(darkMode, 44), neutralIcon]}>
            <Cpu size={scale(20)} color={theme.textSecondary} />
          </View>
          <View style={styles.flex1}>
            <Text style={[styles.bestTitle, { color: theme.text }]}>{quality.tier.charAt(0).toUpperCase()}{quality.tier.slice(1)} setup · {quality.total}/100</Text>
            <Text style={[styles.bestSub, { color: theme.textSecondary }]}>{ownedAccessories}/5 gear owned · rig {quality.pc} pts</Text>
          </View>
        </View>
        <ProgressBar value={quality.total / 100} color={theme.textSecondary} height={scale(7)} label="Setup quality" />
      </View>

      {/* Accessories. */}
      <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <SectionTitle title="Accessories" />
        {(Object.keys(ACCESSORY_LABELS) as (keyof GamingStreamingState['equipment'])[]).map((k) => {
          const owned = !!channel?.equipment?.[k];
          const affordable = gameState.stats.money >= (ACCESSORY_PRICES[k] ?? 0);
          const locked = owned || !affordable;
          return (
            <View key={k} style={styles.gearRow}>
              <View
                style={[
                  getGlassIconContainer(darkMode, 36),
                  neutralIcon,
                ]}
              >
                {owned ? <Check size={scale(15)} color={theme.textSecondary} /> : <Sparkles size={scale(15)} color={theme.textSecondary} />}
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.gearName, { color: theme.text }]}>{ACCESSORY_LABELS[k]}</Text>
                <Text style={[styles.gearMeta, { color: theme.textMuted }]}>
                  {owned ? 'Owned' : `${formatMoney(ACCESSORY_PRICES[k] ?? 0)} · +${ACCESSORY_QUALITY[k]} quality${affordable ? '' : ` - Need ${formatMoney((ACCESSORY_PRICES[k] ?? 0) - gameState.stats.money)} more`}`}
                </Text>
              </View>
              <Pressable
                onPress={() => handleAccessory(k)}
                disabled={locked}
                accessibilityState={{ disabled: locked }}
                accessibilityRole="button"
                accessibilityLabel={owned ? `${ACCESSORY_LABELS[k]} owned` : `Buy ${ACCESSORY_LABELS[k]}`}
                style={({ pressed }) => [styles.gearBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
              >
                <Text style={[styles.gearBtnText, { color: locked ? theme.textMuted : theme.text }]}>{owned ? 'Owned' : affordable ? 'Buy' : 'Need cash'}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {/* PC components. */}
      <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <SectionTitle title="PC components" />
        {(Object.keys(PC_LABELS) as (keyof GamingStreamingState['pcUpgradeLevels'])[]).map((k) => {
          const tier = channel?.pcUpgradeLevels?.[k] ?? 0;
          const maxed = tier >= MAX_PC_TIER;
          const cost = Math.round(PC_BASE_PRICES[k] * Math.pow(2, tier));
          const affordable = gameState.stats.money >= cost;
          const locked = maxed || !affordable;
          return (
            <View key={k} style={styles.gearRow}>
              <View style={[getGlassIconContainer(darkMode, 36), neutralIcon]}>
                <Cpu size={scale(15)} color={theme.textSecondary} />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.gearName, { color: theme.text }]}>{PC_LABELS[k]}</Text>
                <View style={styles.gearTierRow}>
                  <Chip label={`T${tier}`} accessibilityLabel={`Tier ${tier}`} />
                </View>
              </View>
              <View style={styles.gearRight}>
                <Text style={[styles.gearPrice, { color: theme.textMuted }]}>
                  {maxed ? 'Max tier' : affordable ? formatMoney(cost) : `Need ${formatMoney(cost - gameState.stats.money)} more`}
                </Text>
                <Pressable
                  onPress={() => handlePCUpgrade(k)}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: locked }}
                  accessibilityLabel={maxed
                    ? `${PC_LABELS[k]} is at max tier`
                    : `Upgrade ${PC_LABELS[k]} to tier ${tier + 1} for ${formatMoney(cost)}`}
                  style={({ pressed }) => [styles.gearBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
                >
                  <Text style={[styles.gearBtnText, { color: locked ? theme.textMuted : theme.text }]}>
                    {maxed ? 'Maxed' : affordable ? 'Upgrade' : 'Need cash'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );

  // ── Category detail (sub-view) ────────────────────────────────────────────

  const renderCategoryDetail = () => {
    const g = detailCategory!;
    const st = statsFor(g.name);
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        <ChannelPreview
          art={MEDIA_ART[STREAM_ART_KEYS[g.id]]}
          live={false}
          offlineLabel="Category"
          title={g.name}
          hue={IDENTITY}
          topRight={(
            <View style={styles.viewersPill}>
              <Eye size={scale(12)} color={uiPalette.white} />
              <Text style={styles.viewersPillText}>{st.count ? `${fmt(st.avg)} avg` : 'New'}</Text>
            </View>
          )}
          meta={<Text style={styles.detailSub}>{g.viewersHint}</Text>}
          testID="streaming-category-preview"
        />

        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Your performance" />
          <StatStrip
            items={[
              { label: 'Broadcasts', value: fmt(st.count) },
              { label: 'Peak', value: fmt(st.peak) },
              { label: 'Avg', value: fmt(st.avg) },
              { label: 'Earned', value: formatMoney(st.earnings ?? 0) },
            ]}
          />
          <View style={styles.rowGroup}>
            <KeyValueRow label="Subs gained" value={fmt(st.subs)} />
            <KeyValueRow label="Followers gained" value={fmt(st.followers)} />
            <KeyValueRow label="Chat messages" value={fmt(st.chat)} />
            <KeyValueRow label="Donations" value={formatMoney(st.donations ?? 0)} />
          </View>
        </View>

        <Button
          label={`Go live with ${g.name}`}
          onPress={() => goLiveWith(g.name)}
          icon={<Play size={scale(15)} color={uiPalette.white} />}
          size="lg"
          fullWidth
        />

        {st.list.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="Recent broadcasts" />
            {st.list.slice(0, 20).map(renderVodCard)}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  // ── Broadcast detail (sub-view) ───────────────────────────────────────────

  const renderBroadcastDetail = () => {
    const s = detailBroadcast!;
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        <ChannelPreview
          art={gameArtFor(s.game)}
          live={false}
          offlineLabel="Broadcast"
          title={s.game}
          hue={IDENTITY}
          topRight={s.uploadedAt != null ? (
            <View style={styles.viewersPill}>
              <Calendar size={scale(11)} color={uiPalette.white} />
              <Text style={styles.viewersPillText}>{formatLifeWeek(s.uploadedAt, gameState.lifeStartWeek)}</Text>
            </View>
          ) : null}
          meta={(
            <View style={styles.bigPeakRow}>
              <Eye size={scale(16)} color={colors.dark.textSecondary} />
              <Text style={styles.bigPeakVal}>{fmt(s.viewers)}</Text>
              <Text style={styles.bigPeakLabel}>peak viewers</Text>
            </View>
          )}
          testID="streaming-broadcast-preview"
        />

        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Session details" />
          <StatStrip
            items={[
              { label: 'Duration', value: `${s.duration}m` },
              { label: 'Peak', value: fmt(s.viewers) },
              { label: 'Earnings', value: formatMoney(s.earnings ?? 0) },
            ]}
          />
          <View style={styles.rowGroup}>
            <KeyValueRow label="Category" value={splitDur(s.game)[0] || s.game} />
            <KeyValueRow label="Subs gained" value={`+${fmt(s.subscribers)}`} />
            <KeyValueRow label="Followers gained" value={`+${fmt(s.followers)}`} />
            <KeyValueRow label="Chat messages" value={fmt(s.chatMessages)} />
            <KeyValueRow label="Donations" value={formatMoney(s.donations ?? 0)} />
          </View>
        </View>

        <Button
          label="Stream this again"
          accessibilityLabel={`Stream ${s.game} again`}
          onPress={() => goLiveWith(s.game)}
          icon={<Play size={scale(15)} color={uiPalette.white} />}
          size="lg"
          fullWidth
        />
      </ScrollView>
    );
  };

  const inCategory = route.kind === 'category' && !!detailCategory;
  const inBroadcast = route.kind === 'broadcast' && !!detailBroadcast;
  const inDetail = inCategory || inBroadcast;
  const headerTitle = inCategory ? detailCategory!.name : inBroadcast ? 'Broadcast' : 'Streaming';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader
        title={headerTitle}
        onBack={goBack}
        backLabel={inDetail ? 'Back to Streaming' : 'Back'}
        right={<CashChip value={formatMoney(money)} />}
      />

      {inCategory ? (
        renderCategoryDetail()
      ) : inBroadcast ? (
        renderBroadcastDetail()
      ) : (
        <>
          <SegmentedControl
            segments={TABS}
            value={activeTab}
            onChange={setActiveTab}
            activeColor={IDENTITY}
            style={styles.tabs}
          />

          {activeTab === 'dashboard' && renderDashboard()}
          {activeTab === 'live' && renderLive()}
          {activeTab === 'history' && renderHistory()}
          {activeTab === 'shop' && renderShop()}
        </>
      )}

      <StreamSummaryModal
        summary={summary}
        onClose={() => setSummary(null)}
        // Only when another broadcast can actually start - an offer the
        // energy or weekly-cap gate would refuse is a dead button.
        onGoAgain={
          summary && energy >= LIVE_MIN_ENERGY && streamsThisWeek < 5
            ? () => {
                setSummary(null);
                setActiveTab('live');
                handleGoLive();
              }
            : undefined
        }
      />
    </View>
  );
}

function MeterRow({ label, value, max, theme }: { label: string; value: number; max: number; theme: ReturnType<typeof getThemeColors> }) {
  return (
    <View style={styles.meterRow}>
      <Text style={[styles.meterLabel, { color: theme.textSecondary }]}>{label}</Text>
      <ProgressBar value={max > 0 ? value / max : 0} color={theme.textSecondary} height={scale(7)} label={label} style={styles.meterBar} />
      <Text style={[styles.meterVal, { color: theme.text }]}>{Math.round(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  scrollPad: { padding: sp.md, gap: sp.md, paddingBottom: sp['3xl'] },
  tabs: { marginHorizontal: sp.md, marginTop: sp.sm, marginBottom: sp.sm },
  // Segmented control directly under the top bar; it has its own container
  // (glass tabs), so the top bar drops its bottom border.

  // ── Sections & cards ──
  section: { gap: sp.sm },
  card: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },

  // Key/value rows - the readout behind a strip's three headline numbers.
  rowGroup: { marginTop: sp.xs },

  // ── The app stage (full-bleed: undoes scrollPad's inset) ──
  stage: { marginHorizontal: -sp.md },
  stageLine: { fontSize: fs.sm, paddingHorizontal: sp.md, paddingBottom: sp.sm, paddingTop: sp.sm },
  stagePreview: { paddingHorizontal: sp.md },

  // ── Media (monitor / detail) ──
  // Fixed clamped height (not aspectRatio) so the hero can't balloon on wide
  // frames; scale() caps at 1.8x, preserving the ~16:9 look on phones.
  viewersPill: { flexDirection: 'row', alignItems: 'center', gap: scale(4), paddingHorizontal: sp.sm, paddingVertical: 4, borderRadius: br.full, backgroundColor: 'rgba(2,6,23,0.55)' },
  viewersPillText: { fontSize: fs.xs, fontWeight: typography.weight.bold, color: uiPalette.white, fontVariant: ['tabular-nums'] },

  // ── Stream health card ──
  healthRow: { flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingTop: sp.xs },
  ringTier: { fontSize: fs.sm, fontWeight: '600' },
  ringTierSub: { fontSize: fs.xs, fontWeight: '600' },
  healthMeta: { flex: 1, gap: sp.sm },
  levelLine: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  levelText: { fontSize: fs.md, fontWeight: '600' },
  xpText: { fontSize: fs.xs, fontWeight: '600', marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  meterLabel: { fontSize: fs.xs, fontWeight: '600', width: scale(34) },
  meterBar: { flex: 1 },
  meterVal: { fontSize: fs.xs, fontWeight: '600', width: scale(28), textAlign: 'right', fontVariant: ['tabular-nums'] },

  // ── Revenue grid ──

  // ── Category tiles (Twitch directory) ──
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  thumbScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,6,23,0.28)' },
  rowTopLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.xs },

  // ── Go Live monitor ──
  monitorTierChip: { flexDirection: 'row', alignItems: 'center', gap: scale(4), paddingHorizontal: sp.sm, paddingVertical: 4, borderRadius: br.full, backgroundColor: 'rgba(2,6,23,0.55)' },
  monitorTierText: { fontSize: fs.xs, fontWeight: typography.weight.bold, color: uiPalette.white },
  monitorMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: sp.md, marginTop: 2 },
  monitorMeta: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  monitorMetaText: { fontSize: fs.sm, fontWeight: typography.weight.bold, color: withAlpha(uiPalette.white, 0.9) },

  // ── Game picker tiles ──
  gameTile: { width: '47.5%', flexGrow: 0, borderRadius: br.lg, overflow: 'hidden' },
  gameTileClip: { width: '100%', height: scale(88), position: 'relative', justifyContent: 'flex-end' },
  gameTileImg: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  gameTileCheck: { position: 'absolute', top: sp.xs, right: sp.xs, width: scale(22), height: scale(22), borderRadius: scale(11), alignItems: 'center', justifyContent: 'center', backgroundColor: creatorBrand.stream.action },
  gameTileLabel: { padding: sp.sm, gap: 1 },
  gameTileName: { fontSize: fs.sm, fontWeight: typography.weight.bold, color: uiPalette.white },
  gameTileHint: { fontSize: fs.xs, fontWeight: '600', color: withAlpha(uiPalette.white, 0.8) },

  // ── Duration tiles ──

  // ── Publish console ──
  capRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  capLabel: { fontSize: fs.sm, fontWeight: '600' },
  capValue: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  recordHint: { fontSize: fs.sm, flex: 1 },
  hypeHeadRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, marginTop: sp.sm },
  hypeMax: { fontSize: fs.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hypeBar: { marginTop: sp.xs },
  publishBtnWrap: { borderRadius: br.full },
  publishBtn: { flexDirection: 'row', alignItems: 'center', gap: sp.xs, paddingVertical: sp.md, paddingHorizontal: sp.md, borderRadius: br.full, justifyContent: 'center', minHeight: Math.max(44, scale(48)) },
  publishBtnText: { fontSize: fs.md, fontWeight: '600', color: uiPalette.white },

  // ── History summary + VOD cards ──
  vodCard: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.sm, borderRadius: br.xl, borderWidth: 1 },
  vodThumbWrap: { width: scale(104), height: scale(72), borderRadius: br.lg, overflow: 'hidden', position: 'relative' },
  vodThumb: { width: '100%', height: '100%' },
  vodDurBadge: { position: 'absolute', right: scale(4), bottom: scale(4), flexDirection: 'row', alignItems: 'center', gap: scale(3), paddingHorizontal: scale(5), paddingVertical: 2, borderRadius: br.sm, backgroundColor: 'rgba(2,6,23,0.72)' },
  vodDurText: { fontSize: fs.xs, fontWeight: typography.weight.bold, color: uiPalette.white, fontVariant: ['tabular-nums'] },
  vodBody: { flex: 1, gap: sp.xs },
  vodMeta: { fontSize: fs.xs, fontVariant: ['tabular-nums'] },
  vodGame: { fontSize: fs.md, fontWeight: '600', flex: 1 },
  vodPeakRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  peakPill: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  peakVal: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  peakLabel: { fontSize: fs.xs, fontWeight: '600' },
  weekChip: { flexDirection: 'row', alignItems: 'center', gap: scale(3), paddingHorizontal: sp.xs, paddingVertical: 2, borderRadius: br.full, borderWidth: 1 },
  weekChipText: { fontSize: fs.xs, fontWeight: '600' },

  // ── Detail sub-views ──
  detailSub: { fontSize: fs.sm, fontWeight: '600', color: withAlpha(uiPalette.white, 0.85) },
  bigPeakRow: { flexDirection: 'row', alignItems: 'baseline', gap: sp.xs, marginTop: 2 },
  bigPeakVal: { fontSize: fs['3xl'], fontWeight: typography.weight.bold, color: uiPalette.white, fontVariant: ['tabular-nums'] },
  bigPeakLabel: { fontSize: fs.xs, fontWeight: '600', color: withAlpha(uiPalette.white, 0.75) },

  // ── Best stream ──
  bestRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  bestTitle: { fontSize: fs.md, fontWeight: '600' },
  bestSub: { fontSize: fs.xs },

  // ── Shop gear rows ──
  gearRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, paddingVertical: sp.xs },
  gearName: { fontSize: fs.sm, fontWeight: '600' },
  gearMeta: { fontSize: fs.xs },
  gearRight: { alignItems: 'flex-end', gap: 2 },
  gearTierRow: { flexDirection: 'row', marginTop: 2 },
  gearPrice: { fontSize: fs.xs, fontVariant: ['tabular-nums'] },
  gearBtn: { paddingHorizontal: sp.md, minHeight: scale(44), minWidth: scale(64), borderRadius: br.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  gearBtnText: { fontSize: fs.sm, fontWeight: '600' },

  // ── Empty state ──

});
