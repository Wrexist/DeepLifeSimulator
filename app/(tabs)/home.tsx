import { responsiveSpacing as layoutSpace, responsivePadding, scale, getTabBarSafePadding } from '@/utils/scaling';
import { colors, uiPalette } from '@/lib/config/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { track } from '@/lib/analytics';
import { awardLegacyPassXp } from '@/contexts/game/actions/LegacyPassActions';
import { canClaimDailyGemsFor } from '@/contexts/game/actions/SubscriptionActions';
import { LEGACY_PASS_XP } from '@/lib/legacyPass/legacyPass';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import { logger } from '@/utils/logger';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { requestOpenEventInbox } from '@/utils/weekPulse';
import { useNavigationReady } from '@/hooks/useNavigationReady';
import { useGameActions } from '@/contexts/GameContext';
import { useGameSelector, useSetGameState, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import AchievementsSummaryCard from '@/components/AchievementsSummaryCard';
import BannerAd from '@/components/BannerAd';
import AchievementsModal from '@/components/AchievementsModal';
import IdentityCard from '@/components/IdentityCard';
import LastWeekRecap from '@/components/LastWeekRecap';
import { isPrestigeAvailable } from '@/lib/prestige/prestigeTypes';
import PrestigeStatsCard from '@/components/PrestigeStatsCard';
import PrestigeModal from '@/components/PrestigeModal';
import PrestigeShopModal from '@/components/PrestigeShopModal';
import PrestigeInfoModal from '@/components/PrestigeInfoModal';

import LifeChapterCard from '@/components/LifeChapterCard';
import AmbitionCard from '@/components/AmbitionCard';
import WeeklyChallengeCard from '@/components/WeeklyChallengeCard';
import LiveEventsCard from '@/components/LiveEventsCard';
import ScenarioChallengeCard from '@/components/ScenarioChallengeCard';
import NextGoalsCard from '@/components/NextGoalsCard';
import WeekAheadCard from '@/components/WeekAheadCard';
import AmbitionPickerCard from '@/components/AmbitionPickerCard';
import ElderCard from '@/components/ElderCard';
import FirstSessionCoach from '@/components/FirstSessionCoach';
import { useGoalRows } from '@/components/home/useGoalRows';
import HomeStage from '@/components/home/HomeStage';
import HomeLeadCard, { CoachGoalList, coachGoalRows } from '@/components/home/HomeLeadCard';
import DepthCard from '@/components/ui/DepthCard';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { ContextualTip, LETHAL_TIPS, useContextualTip, type ContextualTipType } from '@/components/ContextualTip';
import { projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';
import { computeHousingWellbeing, EVICTION_AFTER_WEEKS } from '@/lib/realEstate/rentals';
import { modalEventCount } from '@/lib/events/routing';
import { pickHomeLead, rankHomeRows, type HomeLead, type HomeRowId } from '@/lib/home/rankHomeRows';
import { RETIREMENT_AGE } from '@/lib/retirement/constants';
import DiscoveryIndicator from '@/components/depth/DiscoveryIndicator';
import ErrorBoundary from '@/components/ErrorBoundary';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  readDiscordClaim,
  beginDiscordClaim,
  finalizeDiscordClaim,
  applyDiscordRewardGrant,
} from '@/utils/discordRewardClaim';
import {
  readInviteOffers,
  recordInviteOffer,
  shouldOfferInvite,
  type InviteOfferRecord,
} from '@/utils/communityInvitePrompt';
import { DISCORD_URL } from '@/lib/config/appConfig';
import { discordJoinRewardMoney, DAILY_LOGIN_REWARDS } from '@/lib/config/gameConstants';
import { nextLoginStreak } from '@/lib/home/loginStreak';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { applyWelcomeBackBonus, welcomeBackClaimed, refreshSessionClock } from '@/utils/welcomeBackBonus';
import { getAge, weeksInThisLife } from '@/lib/progress/lifeChapters';
import { useInterruptionSlot, INTERRUPTION_PRIORITY } from '@/contexts/InterruptionContext';
import { kicker, rhythm, tier3, tier4 } from '@/lib/config/hierarchy';
import { PRESSED_OPACITY } from '@/lib/config/motion';

// Lazy load heavy modals and popups
const DailyRewardPopup = lazy(() => import('@/components/DailyRewardPopup'));
const WelcomeBackPopup = lazy(() => import('@/components/WelcomeBackPopup'));
const CommunityRewardPopup = lazy(() => import('@/components/CommunityRewardPopup'));

function HomeScreen() {
  return (
    <ErrorBoundary>
      <HomeScreenContent />
    </ErrorBoundary>
  );
}

function HomeScreenContent() {
  const insets = useSafeAreaInsets();
  // Sprint 2 perf: subscribe only to the slices this screen (and its goal /
  // tip / discovery / stat-change consumers) read - not the whole gameState -
  // so the dashboard subtree stops re-rendering on every decay tick. Actions
  // come from the action contexts, whose values are stable (no state sub).
  const gameState = useGameSelector(
    (s) => ({
      stats: s?.stats,
      careers: s?.careers,
      currentJob: s?.currentJob,
      bankSavings: s?.bankSavings,
      weeksLived: s?.weeksLived,
      // The v43 baseline that turns the absolute `weeksLived` into "weeks into
      // this life". Required by `weeksInThisLife` below AND by `unlockTier`;
      // omitting it silently degrades every gate on this screen back to the
      // absolute counter, which is the bug being fixed. CLAUDE.md §4.2.
      lifeStartWeek: s?.lifeStartWeek,
      week: s?.week,
      jailWeeks: s?.jailWeeks,
      date: s?.date,
      showDeathPopup: s?.showDeathPopup,
      showWeddingPopup: s?.showWeddingPopup,
      showDailyRewardPopup: s?.showDailyRewardPopup,
      dailyRewardAmount: s?.dailyRewardAmount,
      lastLoginRewardDate: s?.lastLoginRewardDate,
      // The daily-reward gate below reads these two as well. They were missing
      // from this slice, so the effect's outer check saw `undefined` for both:
      // the epoch high-water mark and the v31 game-week gate were silently off
      // at render time, only the inner updater re-check held, and a refused
      // claim still reported `daily_reward_claimed` to analytics.
      lastLoginRewardAt: s?.lastLoginRewardAt,
      lastLoginRewardWeek: s?.lastLoginRewardWeek,
      loginStreak: s?.loginStreak,
      lastLoginDate: s?.lastLoginDate,
      lastLogin: s?.lastLogin,
      streetJobsCompleted: s?.streetJobsCompleted,
      prestigeAvailable: s?.prestigeAvailable,
      prestige: s?.prestige,
      discoveredSystems: s?.discoveredSystems,
      // Required by unlockTier() for the Progress card's gate. Without these
      // the chapter path scores 0 and only the money/weeks fallback applies,
      // so a chapter-completing player would see a lock the Life tab does not
      // - the same inconsistency this gate exists to remove, inverted.
      completedChapters: s?.completedChapters,
      generationNumber: s?.generationNumber,
      // Keys the contextual-tip dismissals to this life (ContextualTip).
      lineageId: s?.lineageId,
      // PLAY-1: the zero-week countdown and whether there is a home - the tip
      // ladder ranks a vital at 0 first and names the room when there is none.
      healthZeroWeeks: s?.healthZeroWeeks,
      happinessZeroWeeks: s?.happinessZeroWeeks,
      rental: s?.rental,
      realEstate: s?.realEstate,
    }),
    shallowEqual
  ) as unknown as GameState;
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const { theme, isDark } = useTheme();
  const [showWelcomeBack, setShowWelcomeBack] = useState(false);
  const [showCommunityReward, setShowCommunityReward] = useState(false);
  // The offer record the visible popup was decided from. Spending an offer
  // increments THIS value rather than re-reading, so a dismissal can never
  // lose a concurrently-written count.
  const offerRecordRef = useRef<InviteOfferRecord>({ count: 0 });
  const [showPrestigeModal, setShowPrestigeModal] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showPrestigeShop, setShowPrestigeShop] = useState(false);
  const [showPrestigeInfo, setShowPrestigeInfo] = useState(false);
  // ONE disclosure on the feed ("More"): achievements, discoveries, the
  // chapter checklist, live events, the weekly challenge and the per-system
  // goal cards. It replaced "Show details" + "Show more" + two section bands:
  // three ways to fold one screen (S1 H1).
  const [showMore, setShowMore] = useState(false);
  // The stage's two doors: the avatar opens Details (H3), the number opens
  // the Net Worth breakdown. Both sheets live in IdentityCard's `sheets` mode.
  const [showDetails, setShowDetails] = useState(false);
  const [showNetWorth, setShowNetWorth] = useState(false);
  // IdentityCard subscribes to ~60 slices and recomputes net worth, passive
  // income and expenses on every change, so it mounts on the first open of
  // either sheet rather than on Home's first frame (HOME-16). It stays mounted
  // after that: its Details sheet hands off to its own Youth Pill and timeline
  // sheets after closing, which an unmount on close would cut off.
  const [identityMounted, setIdentityMounted] = useState(false);
  if (!identityMounted && (showDetails || showNetWorth)) setIdentityMounted(true);
  // The feed's scroll, native-driven, for the stage's parallax.
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
    [scrollY],
  );

  // The stage's on-screen flag (utils/weekPulse) has ONE owner: HomeStage,
  // which sets it from its own focus/ambient state. Two writers raced on blur.

  // Root-level blocking modals (death/wedding) own the screen - every
  // celebration/reward popup below defers to them.
  const blockingModalUp = !!(gameState.showDeathPopup || gameState.showWeddingPopup);

  // Evaluated on the FULL state, as a scalar. `gameState` above is a projected
  // slice, and isPrestigeAvailable reads net worth, i.e. property,
  // companies, stocks, vehicles, crypto, loans and luxury - none of which the
  // slice carries, so wealth held in assets never earned the Prestige lead
  // here while Profile said "Ready to prestige".
  const prestigeAvailable = useGameSelector((s) => isPrestigeAvailable(s));

  // Interruption slots. These popups used to gate on a hand-rolled chain of
  // `&&` terms that grew with every popup added - and could not see the weekly
  // result sheet, the premium promo or the ad orb, which live in other files.
  // Now every interrupting surface in the app competes in ONE priority queue and
  // exactly one wins. Death/wedding still short-circuit locally: they are
  // root-level modals that gate their own dismissal.
  const dailyRewardSlot = useInterruptionSlot(
    'home:daily-reward',
    INTERRUPTION_PRIORITY.DAILY_REWARD,
    !!gameState.showDailyRewardPopup && !blockingModalUp
  );
  const welcomeBackSlot = useInterruptionSlot(
    'home:welcome-back',
    INTERRUPTION_PRIORITY.WELCOME_BACK,
    showWelcomeBack && !blockingModalUp
  );
  const communitySlot = useInterruptionSlot(
    'home:community-reward',
    INTERRUPTION_PRIORITY.COMMUNITY_REWARD,
    showCommunityReward && !blockingModalUp
  );

  // Where the vitals are heading, flattened to primitives so this re-renders
  // only when the answer changes (the recap's pattern). Feeds the early
  // housing warning: a fresh life with nowhere to live slides to 0 happiness
  // in ~15 weeks and used to hear about the $45 room only in its obituary.
  const vitalOutlook = useGameSelector(
    (s) => {
      const d = projectWeeklyVitalDrift(s);
      return {
        homeless: computeHousingWellbeing(s).homeless,
        healthDrift: d.health,
        happinessDrift: d.happiness,
      };
    },
    shallowEqual,
  ) as { homeless: boolean; healthDrift: number; happinessDrift: number };

  // Contextual tips hook for showing help when player is stuck
  const { activeTip, tipDetail, dismissTip } = useContextualTip(gameState, vitalOutlook);
  const lethalTip = !!activeTip && LETHAL_TIPS.has(activeTip);

  // THE LEAD SLOT. Home's dominant element is chosen from player state, most
  // consequential first: a prestige the player can take now beats a crisis
  // tip (it is the one irreversible decision on the screen), a crisis beats
  // the goal ladder (a vital in the CRITICAL band is not a goal, it is a countdown), and
  // otherwise the closest objective leads. Everything else on the feed is
  // tier 2 or lower and sits under `rhythm.major` of whitespace.
  // A vital at 0 is the exception: that tip is a countdown to the end of the
  // life, so it leads even over a prestige the player could take (PLAY-1).
  const lead: HomeLead = pickHomeLead({ lethalTip, prestigeAvailable, hasTip: !!activeTip });

  // Every "how far into the game is this player" gate on this screen measures
  // weeks in THIS LIFE, never the raw `weeksLived`, which is seeded from the
  // starting age ((age - 18) * 52) and so is already 364 on frame one for an
  // age-25 scenario. Before this, every first-session affordance below was
  // resolved wrong for every scenario that does not start at 18: the tutorial
  // and the First Week Guide (`<= 1` / `<= 3`) never appeared at all, while the
  // "settled in" surfaces (`> 4`, `> 5`, `> 20`) appeared immediately.
  // CLAUDE.md §4.2.
  const weeksThisLife = weeksInThisLife(gameState);

  const router = useRouter();
  // Redirects that run on this screen's first commit throw "Attempted to
  // navigate before mounting the Root Layout component" when this screen IS
  // the entry route (restored URL / deep link), which surfaces as the crash
  // screen. See hooks/useNavigationReady.ts.
  const navReady = useNavigationReady();

  // Prevent staying on home screen when in prison - redirect to work tab
  useEffect(() => {
    if (!navReady) return;
    if (gameState.jailWeeks > 0) {
      router.replace('/(tabs)/work');
    }
  }, [navReady, gameState.jailWeeks, router]);

  // REMOVED: the linear goal system (`utils/goalSystem.ts` +
  // `GoalCompletionPopup`). `checkGoalCompletion` ran here every week and could
  // never fire: in `getNextGoal` each goal's `shouldShow` predicate was the exact
  // negation of its completion predicate, so a goal was only ever OFFERED while
  // it was incomplete and vanished the instant it completed. All six were
  // affected - e.g. `earn_100` showed only while `money < 200` but completed at
  // `money >= 200`; `get_job` was offered only while `!currentJob`, which pinned
  // its `current` at 0. Zero states in the whole predicate space were completable,
  // so the popup, the rewards and `completedGoals` were unreachable code.
  // Life Chapters (`LifeChapterCard` + `applyChapterProgress`) are the real
  // progression ladder and are paid by the week tick.

  // The modal tutorial is retired: FirstSessionCoach (below, in the feed) is
  // the one teaching surface, gated on live game state rather than a
  // device-wide AsyncStorage flag. Everything that used to wait for
  // `hasCompletedTutorial` now waits for actual play instead: `weeksThisLife`
  // only advances by living weeks, so it is the honest "past the first
  // moments" signal - and unlike the old flag it resets with each new life
  // and cannot be pre-satisfied by a previous install. CLAUDE.md §4.2.

  // ENGAGEMENT: Daily login reward with streak system
  useEffect(() => {
    // `< 2`, not `< 1`: the first Next Week of a life is the tick that teaches
    // the loop (the coach's "You earned $N" payoff, the first recap, the first
    // vital drift). Measured on a fresh quick start, this modal landed on that
    // same tick together with a gem floater and a "Perfect Week" toast - three
    // surfaces over the one consequence the player needed to read. One tap
    // later costs the player nothing (same session) and gives the wage its
    // moment. Program 6, pacing.
    if (weeksThisLife < 2) return undefined;
    if (gameState.showDailyRewardPopup) return undefined;

    // FARMABLE ON THE DEVICE CLOCK. The only gate here was
    // `lastRewardDate === today`, a raw string compare against a device-clock
    // day key - so moving the date to ANY other day, forward or back, re-armed
    // the claim. Repeat indefinitely: DAILY_LOGIN_REWARDS cycles 25→500 and the
    // 48h streak grace keeps the streak climbing, so ~157 gems per clock change
    // on the premium currency that is otherwise sold as an IAP.
    //
    // Reuse `canClaimDailyGemsFor`, the guard the OTHER daily gem faucet in this
    // app already uses (SubscriptionActions), rather than writing a second one:
    // strictly-increasing day keys (never the current or an earlier day) plus an
    // epoch high-water mark that refuses a clock rewound below the last claim.
    // 2026-07-30 audit ECON-1.
    const today = new Date().toISOString().split('T')[0];
    const nowMs = Date.now();
    // The game-week gate is what actually closes this. The two clock guards
    // only refuse a REWOUND clock; advancing the device date a day at a time
    // passed both, and the 48h streak grace kept the streak climbing, so the
    // 25→500 cycle was farmable forever on premium currency. `weeksLived` is
    // the one clock a scrubber cannot move - it advances only by playing.
    const weekGate = {
      current: gameState.weeksLived,
      lastClaim: gameState.lastLoginRewardWeek,
    };
    if (!canClaimDailyGemsFor(gameState.lastLoginRewardDate, gameState.lastLoginRewardAt, today, nowMs, weekGate)) {
      return undefined;
    }

    const currentStreak = gameState.loginStreak || 0;
    const lastLogin = gameState.lastLoginDate;

    // By day key, so the one-day grace actually forgives a missed day (HOME-9).
    const newStreak = nextLoginStreak(currentStreak, lastLogin, today);

    const rewardIndex = (newStreak - 1) % DAILY_LOGIN_REWARDS.length;
    const gemReward = DAILY_LOGIN_REWARDS[rewardIndex] || 25;

    const timer = setTimeout(() => {
      setGameState(prev => {
        // Re-check against `prev`, not the effect's captured snapshot. The gate
        // above ran at render time; without this, two effect runs in one React
        // batch would both pass it and both credit gems - the gate-then-grant
        // shape CLAUDE.md 4.4 exists to stop.
        if (!canClaimDailyGemsFor(prev.lastLoginRewardDate, prev.lastLoginRewardAt, today, nowMs, {
          current: prev.weeksLived,
          lastClaim: prev.lastLoginRewardWeek,
        })) {
          return prev;
        }
        return awardLegacyPassXp({
          ...prev,
          showDailyRewardPopup: true,
          dailyRewardAmount: gemReward,
          loginStreak: newStreak,
          lastLoginDate: today,
          lastLoginRewardDate: today,
          lastLoginRewardAt: nowMs,
          // Stamped in the SAME updater as the gem credit, so the marker and the
          // grant are always persisted together.
          lastLoginRewardWeek: prev.weeksLived,
          stats: {
            ...prev.stats,
            gems: (prev.stats?.gems || 0) + gemReward,
          },
        }, LEGACY_PASS_XP.dailyChallenge);
      });
      // No `track` here: the updater above may refuse, and a value decided
      // inside an updater is not visible out here (CLAUDE.md §4.1). The claim
      // is reported from the committed-marker effect below, which only runs
      // when a grant actually landed.
      // The persist happens in the committed-marker effect below - NOT here.
      // saveGame reads gameStateRef.current, which is synced to state in a
      // POST-COMMIT effect (in GameActionsProvider), so calling saveGame() in
      // this same tick would persist the PRE-grant state and let a force-kill
      // within ~2 min re-claim the reward. Keying the save on the committed
      // lastLoginRewardDate guarantees the post-grant state is what hits disk.
    }, 800);

    return () => clearTimeout(timer);
  }, [
    gameState.weeksLived,
    weeksThisLife,
    gameState.lastLoginRewardDate,
    gameState.lastLoginRewardAt,
    gameState.lastLoginRewardWeek,
    gameState.loginStreak,
    gameState.lastLoginDate,
    gameState.showDailyRewardPopup,
    setGameState,
  ]);

  // Persist AFTER the daily-reward grant commits. This effect fires only when
  // `lastLoginRewardDate` actually transitions to a new value (the grant above
  // stamps today's date), never on initial mount - the ref is seeded with the
  // value from first render, so mount sees `ref === current` and no-ops.
  //
  // The save is deferred to a macrotask: gameStateRef is synced in a
  // post-commit effect that lives in the *parent* GameActionsProvider, and
  // React fires passive effects child-before-parent - so at the instant this
  // (child) effect runs, the parent's ref sync for this commit has NOT run yet.
  // setTimeout(0) lets the whole passive-effect flush (including that ref sync)
  // complete first, so saveGame reads the committed post-grant state.
  //
  // No save loop: saveGame never mutates lastLoginRewardDate, so persisting
  // can't re-trigger this effect.
  const persistedRewardDateRef = useRef(gameState.lastLoginRewardDate);
  useEffect(() => {
    if (persistedRewardDateRef.current === gameState.lastLoginRewardDate) return undefined;
    persistedRewardDateRef.current = gameState.lastLoginRewardDate;
    // The grant stamps the date AND raises the popup in one updater; a date
    // that changed without the popup (a save/slot load) is not a claim.
    if (gameState.showDailyRewardPopup) {
      track('daily_reward_claimed', {
        streak: gameState.loginStreak ?? 1,
        gems: gameState.dailyRewardAmount ?? 0,
      });
    }
    const id = setTimeout(() => {
      void saveGame?.(false);
    }, 0);
    return () => clearTimeout(id);
  }, [
    gameState.lastLoginRewardDate,
    gameState.showDailyRewardPopup,
    gameState.loginStreak,
    gameState.dailyRewardAmount,
    saveGame,
  ]);

  // v44: the game-week marker gating the welcome-back cash bonus. Selected on
  // its own (a primitive) rather than pulling `settings` into the slice above,
  // which would re-render this screen on every unrelated settings mutation.
  const lastWelcomeBackWeek = useGameSelector((s) => s?.settings?.lastWelcomeBackWeek);

  // Honest session clock. `lastLogin` used to be stamped ONLY at life creation
  // and on welcome-back grant - so for a player who kept returning inside the
  // 24h window it went stale for as long as the habit lasted, and the next
  // day-plus absence was reported (and PAID) as the whole stale span: "Last
  // played: 1 week ago" plus seven days of salary for a one-day absence. Stamp
  // it once per Home mount, but only while inside the 24h window - a genuine
  // day-plus absence is left untouched so the popup can still measure it and
  // the grant can still close it (`applyWelcomeBackBonus` stamps on close).
  const sessionClockStampedRef = useRef(false);
  useEffect(() => {
    if (sessionClockStampedRef.current) return;
    sessionClockStampedRef.current = true;
    // All gates re-checked against `prev` inside the pure helper: a stale
    // stamp inside 24h is refreshed; a day-plus absence and a rewound clock
    // are both left untouched (the former belongs to the return summary).
    setGameState(prev => refreshSessionClock(prev, Date.now()));
  }, [setGameState]);

  // Show welcome back popup for returning players
  useEffect(() => {
    if (weeksThisLife > 1 && gameState.lastLogin) {
      const lastLogin = gameState.lastLogin || Date.now();
      const hoursAway = (Date.now() - lastLogin) / (1000 * 60 * 60);

      // Only after a genuine day-plus away. `lastLogin` is reset to now on
      // close, so this naturally fires at most once per ~24h absence - which
      // also gates the cash bonus granted on close (no grindable faucet).
      //
      // `welcomeBackClaimed` mirrors the inner rejection in
      // `applyWelcomeBackBonus` (the AdRewardOrb spawner pattern, v35): once the
      // bonus has been paid in this `weeksLived`, the popup is not offered at
      // all, so the player never sees one that would credit nothing.
      //
      // Deliberately NOT gated on `showDailyRewardPopup` any more: both may
      // want the slot on the same session, and the interruption queue orders
      // them (WELCOME_BACK 55 > DAILY_REWARD 50) - the old gate meant the
      // return summary was silently suppressed on exactly the session type it
      // was built for, because the daily popup's spawner fired 700ms earlier.
      if (
        hoursAway > 24 &&
        !welcomeBackClaimed({ settings: { lastWelcomeBackWeek }, weeksLived: gameState.weeksLived }) &&
        !showWelcomeBack
      ) {
        // 600ms: ahead of the daily popup's 800ms spawn, so the higher-priority
        // summary claims the slot before the gem popup ever presents - the
        // player sees summary → gems, not a gem flash replaced mid-animation.
        const timer = setTimeout(() => {
          setShowWelcomeBack(true);
        }, 600);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
  }, [gameState.lastLogin, weeksThisLife, gameState.week, gameState.weeksLived, lastWelcomeBackWeek, showWelcomeBack]);

  // ENGAGEMENT: low-key invite to join the Discord for a cash reward.
  // Subtle by design - only once the player is settled in (tutorial done + a few
  // weeks lived) and never stacked on the daily-reward / welcome-back popups.
  //
  // It is no longer one-shot. Joining still suppresses it forever (the shared
  // `discord_reward_claimed` marker), but DISMISSING now spends one of a small
  // number of asks and starts a cooldown in game weeks, instead of writing a
  // permanent tombstone - see utils/communityInvitePrompt.ts for why one "maybe
  // later" at week 4 was the worst possible moment to close this funnel on.
  // The Settings entry stays as the always-available fallback.
  useEffect(() => {
    if (gameState.showDailyRewardPopup || showWelcomeBack || showCommunityReward) return undefined;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const [claim, record] = await Promise.all([
          readDiscordClaim(),
          readInviteOffers(),
        ]);
        if (cancelled) return;
        // One predicate, shared with the tests. Treats BOTH 'finalized' AND a
        // pending (in-flight) claim as claimed - a claim already begun must
        // never re-surface the invite.
        if (!shouldOfferInvite({
          claim,
          record,
          weeksInThisLife: weeksThisLife,
          weeksLived: gameState.weeksLived,
        })) return;
        // Remember which record this offer was decided from, so spending it
        // increments the value that was actually read.
        offerRecordRef.current = record;
        // Brief delay so it eases in after the screen settles, not on load.
        timer = setTimeout(() => {
          if (!cancelled) setShowCommunityReward(true);
        }, 1400);
      } catch {
        // Non-critical: the popup simply won't show this session.
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [weeksThisLife, gameState.weeksLived, gameState.showDailyRewardPopup, showWelcomeBack, showCommunityReward]);

  // FINDING 1: derive the reward from the FULL state's net worth, not home's
  // PROJECTED selector slice (which omits properties, companies, stocks, vehicles
  // & crypto, so it understates net worth for wealthy players - home would grant
  // LESS than Settings for the identical reward). Select the scalar so the screen
  // re-renders only when the amount actually changes.
  const communityNetWorth = useGameSelector((s) => calculateNetWorth(s as GameState));
  const communityRewardAmount = useMemo(
    () => discordJoinRewardMoney(communityNetWorth),
    [communityNetWorth]
  );

  // Loaded-state grant flag (from FULL state), read by the reconciler to tell a
  // "grant not yet saved" crash from a "saved, just needs finalizing" one. Kept
  // in a ref so the once-on-mount reconciler always sees the latest committed value.
  const communityRewardGranted = useGameSelector((s) => s.discordRewardGranted === true);
  const communityRewardGrantedRef = useRef(communityRewardGranted);
  communityRewardGrantedRef.current = communityRewardGranted;

  // Discord reward reconciler - SINGLE OWNER (home is the always-mounted tab;
  // Settings is transient and can unmount mid-claim, so it cannot own recovery).
  // Completes, exactly once, any claim a force-kill interrupted. Ungated by
  // tutorial / weeksLived: a Settings claim can begin at any point, so recovery
  // must run regardless. Kill-point walkthrough (all exactly-once):
  //   - kill BEFORE begin              -> no marker; readDiscordClaim='unclaimed' -> no-op.
  //   - kill AFTER begin, before grant -> marker pending, flag FALSE -> grant the
  //                                       frozen amount, save, finalize.
  //   - kill AFTER grant+save, before finalize -> marker pending, flag TRUE (money
  //                                       already on disk) -> finalize only (no dupe).
  //   - kill AFTER finalize            -> marker 'true'; readDiscordClaim='finalized' -> no-op.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const claim = await readDiscordClaim();
        // 'unclaimed' | 'finalized' -> nothing was left in flight.
        if (cancelled || typeof claim !== 'object') return;
        const pendingAmount = claim.pendingAmount;
        if (communityRewardGrantedRef.current) {
          // Grant already landed AND saved before the crash - just finalize;
          // re-granting would duplicate the money.
          await finalizeDiscordClaim();
          return;
        }
        // Grant the FROZEN pending amount (never recomputed) + flag, atomically.
        setGameState(prev => applyDiscordRewardGrant(prev, pendingAmount));
        // Let the commit + GameActions ref-sync flush before saving: saveGame
        // reads gameStateRef.current, which lags the setGameState commit by one
        // passive-effect cycle (the same lag the daily-reward persist defers
        // around) - without this yield saveGame would persist the PRE-grant state.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (cancelled) return;
        try {
          // saveGame reports most failures by RESOLVING false (pristine state,
          // autosave suspended, slot changed) rather than throwing, so a bare
          // await finalized a claim whose grant never reached disk.
          if ((await saveGame()) !== true) {
            logger.warn('Discord reward reconcile save did not persist; will retry next launch');
            return;
          }
        } catch (err) {
          // Save failed - leave the pending marker; the next launch's reconciler
          // completes it. DO NOT finalize (the designed recovery).
          logger.warn('Discord reward reconcile save failed; will retry next launch', { error: err });
          return;
        }
        await finalizeDiscordClaim();
      } catch (err) {
        logger.warn('Discord reward reconcile failed', { error: err });
      }
    })();

    // (The redeem-code reconciler was removed with the promo-code feature -
    // App Review 3.1.1: a promo code cannot unlock digital content outside of
    // In-App Purchase. No in-app redemption path remains, so there is nothing
    // to recover on launch.)

    return () => {
      cancelled = true;
    };
    // Runs once on mount - a launch-time recovery. setGameState/saveGame are
    // stable and the grant flag is read via a ref, so no reactive deps apply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleJoinCommunity = useCallback(async () => {
    // Freeze the amount at claim time so the pending marker, the grant and the
    // popup display can never drift (shown == granted).
    const amount = communityRewardAmount;
    // EXACTLY-ONCE: durably record the pending marker BEFORE minting any cash.
    // On failure, grant nothing and stay claimable - never mint uncommitted cash.
    const begun = await beginDiscordClaim(amount);
    if (!begun) {
      logger.warn('Could not persist Discord reward claim; granting nothing');
      setShowCommunityReward(false);
      return;
    }
    // Grant money + flag in ONE atomic, idempotent state update (canonical
    // applyMoneyDelta folded in, so the money and the flag persist together).
    setGameState(prev => applyDiscordRewardGrant(prev, amount));
    setShowCommunityReward(false);
    // Let the commit + GameActions ref-sync flush before saving (saveGame reads
    // gameStateRef.current, which lags the commit by one passive-effect cycle),
    // otherwise the PRE-grant state would hit disk.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    try {
      // Finalize only a grant that reached disk: saveGame RESOLVES false for
      // most failures, which the old bare await treated as success.
      if ((await saveGame()) === true) {
        await finalizeDiscordClaim();
      } else {
        logger.warn('Discord reward claim save did not persist; will reconcile next launch');
      }
    } catch (err) {
      // saveGame rejected - DO NOT finalize. The pending marker + the home
      // reconciler complete the grant on next launch (the designed recovery).
      logger.warn('Discord reward claim save failed; will reconcile next launch', { error: err });
    }
    // No offer record is written here: the claim marker (finalized OR pending)
    // already outranks every offer rule, so a joined player is never re-asked.
    // Open the Discord invite (last).
    try {
      const canOpen = await Linking.canOpenURL(DISCORD_URL);
      if (canOpen) await Linking.openURL(DISCORD_URL);
    } catch {
      // Ignore - the reward has already been handled regardless of the link.
    }
  }, [setGameState, saveGame, communityRewardAmount]);

  const handleDismissCommunity = async () => {
    setShowCommunityReward(false);
    // Spend one ask and start the cooldown - NOT a tombstone. A failed write
    // costs one repeated ask next session, which is the safe direction.
    await recordInviteOffer(gameState.weeksLived, offerRecordRef.current);
  };

  const nowRows = useGameSelector((s) => rankHomeRows(s, { lead }).join(','));
  const rows = (nowRows ? nowRows.split(',') : []) as HomeRowId[];
  const openMore = useCallback(() => setShowMore(true), []);
  const prestigeLevel = gameState.prestige?.prestigeLevel ?? 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Animated.ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={{
          paddingBottom: getTabBarSafePadding(insets.bottom),
          paddingTop: layoutSpace.xs,
          paddingHorizontal: responsivePadding.horizontal,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {/* ZONE 1, the stage: the life as a lit place (world, no card). The
            identity strip card is gone; its two doors are the avatar
            (Details) and the number (Net Worth). The HUD's date box above
            still carries month, week and age. */}
        <HomeStage
          scrollY={scrollY}
          onOpenDetails={() => setShowDetails(true)}
          onOpenNetWorth={() => setShowNetWorth(true)}
          // The lit parts open what they mean (IM1-01). The `ts` nonce makes a
          // repeat tap land again on a deep-linked segment (life.tsx).
          onOpenHotspot={(target) =>
            router.push({ pathname: target.pathname, params: { ...target.params, ts: String(Date.now()) } } as never)
          }
        />

        {/* ZONE 2, THE LEAD - see `lead` above. The one e2 card, under the
            whole stage (it no longer rides up over it); everything below is
            "the rest". */}
        <View style={styles.leadSlot}>
          <HomeLeadCard
            lead={lead}
            tip={activeTip as ContextualTipType | null}
            tipDetail={tipDetail}
            onDismissTip={activeTip ? () => dismissTip(activeTip) : undefined}
            onPrestige={() => setShowPrestigeModal(true)}
            onShowGoalDetails={openMore}
          />
        </View>

        {/* ZONE 3, "Now": compact rows ranked by urgency (lib/home/
            rankHomeRows). A ranked list needs no section bands. */}
        <View style={styles.now}>
          {/* A tip that did not win the lead slot (prestige did) still shows:
              it is the only surface that names the fix for a failing vital. */}
          {lead !== 'tip' && activeTip && (
            <ContextualTip
              type={activeTip as ContextualTipType}
              detail={tipDetail}
              onDismiss={() => dismissTip(activeTip)}
            />
          )}
          {rows.map((id) => (
            <HomeNowRow key={id} id={id} onOpenMore={openMore} />
          ))}
        </View>

        {/* The one disclosure. Mounted only while open: these are the cards
            the audit found stacked five deep, and none of them is urgent. */}
        <Pressable
          onPress={() => setShowMore((v) => !v)}
          style={({ pressed }) => [styles.moreBtn, pressed && { opacity: PRESSED_OPACITY }]}
          accessibilityRole="button"
          accessibilityLabel={showMore ? 'Show less' : 'More: goals, achievements and discoveries'}
          accessibilityState={{ expanded: showMore }}
          testID="home-more-toggle"
        >
          <Text style={styles.moreText}>{showMore ? 'Less' : 'More'}</Text>
          {showMore
            ? <ChevronUp size={scale(15)} color={colors.dark.textMuted} />
            : <ChevronDown size={scale(15)} color={colors.dark.textMuted} />}
        </Pressable>
        {showMore && (
          <View style={styles.more} testID="home-more">
            <NextGoalsCard />
            <WeekAheadCard />
            {/* Life Chapter - the chunked-goal spine. */}
            <LifeChapterCard />
            {/* The chosen ambition; null for freeform lives. */}
            <AmbitionCard />
            {/* Challenge-scenario win conditions; null otherwise. */}
            <ScenarioChallengeCard />
            {/* Live events above the weekly challenge: the only real-world
                deadline here. Both render nothing when idle. */}
            <LiveEventsCard />
            <WeeklyChallengeCard />
            {prestigeLevel > 0 && (
              <PrestigeStatsCard
                onPress={() => setShowPrestigeModal(true)}
                onShopPress={() => setShowPrestigeShop(true)}
                onInfoPress={() => setShowPrestigeInfo(true)}
              />
            )}
            {weeksThisLife > 5 && (
              <DiscoveryIndicator
                gameState={gameState}
                compact={false}
                darkMode={isDark}
              />
            )}
            <AchievementsSummaryCard onViewAll={() => setShowAchievements(true)} />
          </View>
        )}

        {/* Banner ad at the end of the scroll content - non-obscuring (scrolls
            with content, never overlaps the tab bar). Self-gating: BannerAd
            renders nothing unless the AdMob SDK is configured and the player
            hasn't bought Remove Ads / Lifetime Premium. */}
        <BannerAd style={{ marginTop: layoutSpace.compact }} />
      </Animated.ScrollView>

      {/* The stage's sheets: Details (avatar) and the Net Worth breakdown
          (number). IdentityCard keeps owning both, without its strip. */}
      {identityMounted && <IdentityCard
        variant="sheets"
        detailsOpen={showDetails}
        onCloseDetails={() => setShowDetails(false)}
        netWorthOpen={showNetWorth}
        onCloseNetWorth={() => setShowNetWorth(false)}
        onOpenPrestigeShop={() => setShowPrestigeShop(true)}
      />}

      {/* NOISE: light popup coordination. The root layout owns blocking modals
          (death/wedding) - no celebration/reward popup may present on top of
          them. Within this screen, popups present strictly one at a time in
          priority order (welcome back > daily reward > community) instead of
          whichever setTimeout won the race.

          Each is MOUNTED only while it holds the slot, which is the pattern the
          rest of the app already uses for a lazy modal (`app/_layout.tsx` gates
          Death/Wedding/Sickness, `(tabs)/_layout.tsx` gates the life moment and
          the weekly sheet). This screen was the outlier: it mounted all three
          unconditionally and passed `visible={false}`, so every Home mount fired
          three dynamic `import()`s for modals the player almost never sees on
          that render - defeating the point of `lazy()`, which is to keep those
          graphs out of the screen's work, not merely out of its first paint.

          It also livelocked `__tests__/render/screens.render.test.tsx`. Under
          ts-jest an `import()` compiles to `Promise.resolve().then(() =>
          require(…))`, so it can only settle on a microtask - and the harness's
          synchronous `act()` never yields one. React kept restarting the render
          from the shell to retry the pending lazy: ~1.4M `beginWork` calls per
          pass, forever, with `scheduleUpdateOnFiber` never firing (so it was not
          a re-render loop, and jest's own `testTimeout` could not fire either
          because the spin blocks the event loop). Nothing suspends now, because
          nothing invisible mounts. */}
      {dailyRewardSlot && (
      <Suspense fallback={null}>
        <DailyRewardPopup
          visible={dailyRewardSlot}
          rewardAmount={gameState.dailyRewardAmount || 0}
          onClose={() => setGameState(prev => ({
            ...prev,
            showDailyRewardPopup: false,
            dailyRewardAmount: undefined,
          }))}
        />
      </Suspense>
      )}
      {welcomeBackSlot && (
      <Suspense fallback={null}>
        <WelcomeBackPopup
          visible={welcomeBackSlot}
          onClose={() => {
            setShowWelcomeBack(false);
            // Actually GRANT the welcome-back bonus the popup advertised (it was
            // previously only displayed, never credited). Atomic single updater:
            // compute from the OLD lastLogin, then stamp lastLogin=now so the
            // popup (and bonus) can't re-fire until another ~24h away.
            //
            // Both rejections live inside `applyWelcomeBackBonus` and are read
            // off `prev`, not off an outer flag: the daysAway<1 re-entry guard
            // (a second onClose in the same React batch), and the v44
            // forward-clock gate on `settings.lastWelcomeBackWeek` - the v35
            // `lastAdCashGrantWeek` pattern, since the day count alone only
            // refuses a REWOUND clock and a forward scrub farmed the bonus with
            // no game weeks played. Rejection is `prev` returned unchanged.
            setGameState(prev => applyWelcomeBackBonus(prev, Date.now()));
          }}
        />
      </Suspense>
      )}
      {communitySlot && (
      <Suspense fallback={null}>
        <CommunityRewardPopup
          visible={communitySlot}
          rewardAmount={communityRewardAmount}
          onJoin={handleJoinCommunity}
          onDismiss={handleDismissCommunity}
        />
      </Suspense>
      )}

      {/* Prestige/achievement modals - mounted only while open, the same rule
          the reward popups above follow. Mounting them permanently with
          visible={false} did all their subscription and layout work on every
          Home render for surfaces the player almost never opens. */}
      {showPrestigeModal && (
        <PrestigeModal visible onClose={() => setShowPrestigeModal(false)} />
      )}
      {showPrestigeShop && (
        <PrestigeShopModal visible onClose={() => setShowPrestigeShop(false)} />
      )}
      {showPrestigeInfo && (
        <PrestigeInfoModal visible onClose={() => setShowPrestigeInfo(false)} />
      )}
      {showAchievements && (
        <AchievementsModal visible onClose={() => setShowAchievements(false)} />
      )}

    </View>
  );
}

/** Kicker + one line: the body of every "Now" row. */
function RowText({ label, line }: { label: string; line: string }) {
  return (
    <View style={styles.rowText}>
      <Text style={styles.rowKicker}>{label}</Text>
      <Text style={styles.rowLine} numberOfLines={2}>{line}</Text>
    </View>
  );
}

/**
 * A compact e1 row whose chevron discloses a full card underneath. Used for
 * the systems whose card owns real actions (the ambition picker, ElderCard's
 * Retire): the row ranks them, the card is unchanged.
 */
function DisclosureRow({ label, line, testID, children }: {
  label: string;
  line: string;
  testID: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <DepthCard padding="none" testID={testID}>
        <Pressable
          onPress={() => setOpen((v) => !v)}
          style={({ pressed }) => [styles.row, pressed && { opacity: PRESSED_OPACITY }]}
          accessibilityRole="button"
          accessibilityLabel={`${label}. ${line}`}
          accessibilityState={{ expanded: open }}
        >
          <RowText label={label} line={line} />
          {open
            ? <ChevronUp size={scale(16)} color={colors.dark.textMuted} />
            : <ChevronDown size={scale(16)} color={colors.dark.textMuted} />}
        </Pressable>
      </DepthCard>
      {open ? children : null}
    </View>
  );
}

/** Row 1: money the week could not pay, or rent behind. */
function ArrearsRow() {
  const router = useRouter();
  const overdue = useGameSelector((s) => Math.max(0, s?.overdueBalance ?? 0));
  const missedWeeks = useGameSelector((s) => Math.max(0, s?.rental?.missedWeeks ?? 0));
  const parts: string[] = [];
  if (overdue > 0) parts.push(`${formatMoney(overdue)} unpaid, taken from next week's income first`);
  if (missedWeeks > 0) parts.push(`rent ${missedWeeks} of ${EVICTION_AFTER_WEEKS} weeks behind`);
  const line = parts.join(' · ');
  return (
    <DepthCard
      state="warning"
      onPress={() => router.push('/(tabs)/work')}
      accessibilityLabel={`Overdue: ${line}. Opens Work.`}
      padding="none"
      testID="home-row-arrears"
    >
      <View style={styles.row}>
        <RowText label="Overdue" line={line.charAt(0).toUpperCase() + line.slice(1)} />
        <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
      </View>
    </DepthCard>
  );
}

/**
 * Row 2: decisions waiting. The same count the inbox pill shows
 * (`modalEventCount`). On Home this row replaces the floating pill (S1 N4):
 * tapping it asks the tab layout, which owns the inbox and its interruption
 * slot, to open it (`requestOpenEventInbox`).
 */
function DecisionsRow() {
  const count = useGameSelector((s) => modalEventCount(s));
  const line = count === 1 ? 'A decision is waiting' : `${count} decisions waiting`;
  return (
    <DepthCard
      padding="none"
      testID="home-row-decisions"
      onPress={() => { requestOpenEventInbox(); }}
      accessibilityLabel={`${line}. Opens them.`}
    >
      <View style={styles.row}>
        <RowText label="Decisions" line={line} />
        <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
      </View>
    </DepthCard>
  );
}

/** Row 4: the top goal, when the lead card is something else. */
function NextGoalRow({ onOpenMore }: { onOpenMore: () => void }) {
  const router = useRouter();
  // Re-renders only when a goal row changes (HOME-16).
  const goalRows = useGoalRows();
  const top = goalRows[0];
  const pressFor = (row: { route?: string }) => {
    const route = row.route;
    return route
      ? () => router.push((route.includes('segment=') ? `${route}&ts=${Date.now()}` : route) as never)
      : onOpenMore;
  };
  return (
    <FirstSessionCoach embedded>
      {(coach) => {
        // The first-session coach outranks the ladder wherever goals show,
        // with GoalsCard's "Your goals" list under it, as before.
        if (coach) {
          return (
            <DepthCard padding="compact" testID="home-row-goal">
              {coach}
              <CoachGoalList rows={coachGoalRows(goalRows)} pressFor={pressFor} />
            </DepthCard>
          );
        }
        if (!top) return null;
        const go = pressFor(top);
        return (
          <DepthCard
            padding="none"
            onPress={go}
            accessibilityLabel={`Next goal: ${top.title}. ${top.fraction ?? ''}`}
            testID="home-row-goal"
          >
            <View style={styles.row}>
              <RowText label="Next goal" line={top.fraction ? `${top.title} · ${top.fraction}` : top.title} />
              <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
            </View>
          </DepthCard>
        );
      }}
    </FirstSessionCoach>
  );
}

/** Row 6: retirement, from 45 (rankHomeRows gates it). */
function ElderRow() {
  const age = useGameSelector((s) => Math.floor(getAge(s)));
  const retired = useGameSelector((s) => s?.isRetired === true);
  const years = Math.max(1, RETIREMENT_AGE - age);
  const line = retired
    ? 'Retired: pension, elder activities and legacy'
    : age >= RETIREMENT_AGE
      ? 'Open now: retire, pension and elder activities'
      : `Opens at ${RETIREMENT_AGE}, in ${years} year${years === 1 ? '' : 's'}; earlier with enough net worth`;
  return (
    <DisclosureRow label="Retirement" line={line} testID="home-row-elder">
      <ElderCard />
    </DisclosureRow>
  );
}

function HomeNowRow({ id, onOpenMore }: { id: HomeRowId; onOpenMore: () => void }) {
  switch (id) {
    case 'arrears':
      return <ArrearsRow />;
    case 'decisions':
      return <DecisionsRow />;
    case 'recap':
      return <LastWeekRecap variant="compact" />;
    case 'nextGoal':
      return <NextGoalRow onOpenMore={onOpenMore} />;
    case 'ambition':
      return (
        <DisclosureRow label="Ambition" line="Choose what this life is for" testID="home-row-ambition">
          <AmbitionPickerCard />
        </DisclosureRow>
      );
    case 'elder':
      return <ElderRow />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  /** The gap under the lead is the feed's one wide gap (`rhythm.section`). */
  leadSlot: {
    // Below the stage's gutter, never over it: the plinth stands in that
    // gutter and the scene's ground must stay visible (art reset phase 4).
    marginTop: rhythm.tight,
    marginBottom: rhythm.section,
  },
  now: {
    gap: rhythm.tight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.compact,
    minHeight: MIN_TARGET,
    paddingVertical: layoutSpace.sm,
    paddingHorizontal: layoutSpace.md,
  },
  rowText: { flex: 1 },
  rowKicker: { ...kicker, color: colors.dark.textMuted },
  rowLine: { ...tier3, color: colors.dark.text },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: layoutSpace.xs,
    alignSelf: 'center',
    minHeight: MIN_TARGET,
    marginTop: layoutSpace.sm,
    paddingHorizontal: layoutSpace.md,
  },
  moreText: {
    ...tier4,
    color: colors.dark.textMuted,
  },
  more: {
    gap: rhythm.tight,
  },
  container: {
    flex: 1,
    backgroundColor: uiPalette.navy,
  },
  scrollContainer: {
    flex: 1,
  },
});

export default React.memo(HomeScreen);
