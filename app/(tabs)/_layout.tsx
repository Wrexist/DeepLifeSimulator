import WeekChangeToast from '@/components/feedback/WeekChangeToast';
import { subscribeEventInboxRequests, useHomeStageVisible } from '@/utils/weekPulse';
import {
  responsiveSpacing as layoutSpace,
  scale,
  fontScale,
  EVENT_PILL_MIN_HEIGHT,
  eventPillPlacement,
  tabBarHeightFor,
} from '@/utils/scaling';
import { uiPalette, withAlpha, colors, duration, typography } from '@/lib/config/theme';
import { UserRound , Home, Briefcase, Smartphone, ShoppingCart, Heart, Monitor, Bell, LayoutGrid, Activity } from 'lucide-react-native';
import { Tabs, useRouter, useSegments } from 'expo-router';
import { Platform, View, Text, Animated, Easing, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { modalEventCount, modalEvents } from '@/lib/events/routing';
import { dismissLifeMoment } from '@/lib/events/lifeMomentResolution';
import ErrorBoundary from '@/components/ErrorBoundary';
// M16: read through the leaf selector channel, not `useGame()`. `useGame()`
// subscribed the whole <Tabs> navigator - every tab screen's parent - to every
// GameState mutation, so a money tick re-rendered the navigator. The sibling
// app/(onboarding)/_layout.tsx documents the same reasoning (it also avoids the
// GameContext barrel's import cycle by importing the leaf module directly).
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';

import { useFullscreenApp } from '@/utils/fullscreenAppStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useTheme } from '@/hooks/useTheme';
import React, { useCallback, useEffect, useState, useRef, lazy, Suspense } from 'react';
import { getGlassTabBar } from '@/utils/glassmorphismStyles';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { StatChangeOverlay } from '@/contexts/StatChangeContext';
import SmartNotificationTicker from '@/components/SmartNotificationTicker';
import PremiumPassPromo from '@/components/PremiumPassPromo';
import AdRewardOrb from '@/components/AdRewardOrb';
import YearEndBreak from '@/components/YearEndBreak';
import RemoveAdsOrb from '@/components/RemoveAdsOrb';
import InAppReviewPrompt from '@/components/InAppReviewPrompt';
import { resumeLifeAutosave } from '@/utils/autosaveSuspension';
import { isPristineUnstartedState } from '@/utils/saveValidation';
import { logger } from '@/utils/logger';
import { useInterruptionSlot, INTERRUPTION_PRIORITY } from '@/contexts/InterruptionContext';
import { useNavigationReady } from '@/hooks/useNavigationReady';
import { textCaps } from '@/lib/config/hierarchy';

const WeeklyEventModal = lazy(() => import('@/components/WeeklyEventModal'));
const LifeMomentModal = lazy(() => import('@/components/LifeMomentModal'));

// The game home tab lives at `home`, NOT the bare `index`. app/index.tsx is the
// boot loader and owns "/"; if a (tabs)/index.tsx existed it would ALSO resolve
// to "/" and - in a production bundle - expo-router silently keeps whichever file
// sorts first by context key ("(tabs)/index" < "index"), dropping the loader and
// rendering the game home at launch (the long-standing launch crash). Anchoring
// the group on `home` keeps "/" unambiguously the loader.
export const unstable_settings = { initialRouteName: 'home' };

interface EventInboxPillProps {
  count: number;
  /** The tab bar's top edge plus the dock gap (eventPillPlacement). */
  bottom: number;
  onPress: () => void;
}

// The inbox pill conditional-mounts after weeks with queued events, so it would
// otherwise pop into place with no bridge. On mount it runs a small entrance:
// opacity 0→1 and translateY 8→0 in parallel (200ms, Easing.out(Easing.cubic),
// native driver). Reduce Motion keeps the opacity feedback but drops the
// movement - it renders settled. No exit animation (the conditional unmount is
// acceptable). Tap behavior and copy are unchanged from the inline pill.
function EventInboxPill({ count, bottom, onPress }: EventInboxPillProps) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reducedMotion ? 0 : 8)).current;

  useEffect(() => {
    if (reducedMotion) {
      // Settled: preserve opacity feedback, skip the movement.
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const entrance = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: duration.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: duration.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [reducedMotion, opacity, translateY]);

  const label = `${count} decision${count === 1 ? '' : 's'} waiting`;
  return (
    <Animated.View
      // Docked to the tab bar's top edge and as wide as the bar's content
      // (S1 N4): it reads as the top of the bar, never as a badge on a card.
      // The same labelled capsule at every height - the SE corner badge sat on
      // Manage, Try for a baby and Prestige (acceptance P1-4).
      testID="event-inbox-pill"
      style={{
        position: 'absolute',
        bottom,
        left: layoutSpace.md,
        right: layoutSpace.md,
        opacity,
        transform: [{ translateY }],
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [{
          flexDirection: 'row',
          alignItems: 'center',
          gap: layoutSpace.sm,
          paddingVertical: layoutSpace.sm,
          paddingHorizontal: layoutSpace.md,
          minHeight: EVENT_PILL_MIN_HEIGHT,
          borderRadius: scale(999),
          // Opaque: at 0.92 the card text it floats over ghosted through the
          // label ("Re[tir]ement", VIS-8).
          backgroundColor: uiPalette.navy,
          borderWidth: 1,
          borderColor: withAlpha(colors.palette.infoLight, 0.5),
        }, pressed && { opacity: 0.85 }]}
      >
        <Bell size={scale(15)} color={uiPalette.blue} />
        {/* A11Y-11: chrome cap, so the pill stays inside the space the tab
            scroll views reserve for it (EVENT_PILL_MIN_HEIGHT + 12). */}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={textCaps.chrome}
          style={{ flex: 1, color: uiPalette.paper, fontWeight: typography.weight.bold, fontSize: fontScale(13) }}
        >
          {label}
        </Text>
        <Text maxFontSizeMultiplier={textCaps.chrome} style={{ color: uiPalette.blue, fontWeight: typography.weight.semibold, fontSize: fontScale(13) }}>
          Review
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// STAB-3: everything below renders BESIDE <Tabs>, outside every tab screen's
// own ErrorBoundary. A render throw in any of it used to unwind past this
// layout to the root route boundary and replace the whole game. Each overlay
// now sits in a quiet boundary (`fallback={null}`): it disappears, the game
// stays up, and the error is logged.
function QuietOverlay({ name, children }: { name: string; children: React.ReactNode }) {
  const onError = useCallback(
    (error: Error) => {
      logger.error(`[TabLayout] ${name} failed to render and was hidden`, { error: error?.message });
    },
    [name]
  );
  return (
    <ErrorBoundary fallback={null} onError={onError}>
      {children}
    </ErrorBoundary>
  );
}

/**
 * The weekly event modal, guarded. The event is persisted in `pendingEvents`,
 * so a template that cannot render would come back on every Continue: on a
 * render error the offending event is dropped (the same removal-by-identity the
 * modal's own emergency dismiss uses) and saved. The boundary is keyed on the
 * head event, so the next event in the queue gets a fresh one.
 */
function WeeklyEventGuard({ children }: { children: React.ReactNode }) {
  const headEventId = useGameSelector((s) => modalEvents(s)[0]?.id ?? null);
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const dropBrokenEvent = useCallback(
    (error: Error) => {
      logger.error('[TabLayout] WeeklyEventModal failed to render - dropping the event', {
        eventId: headEventId,
        error: error?.message,
      });
      setGameState((prev) => {
        const head = modalEvents(prev)[0];
        // Only the event that was on screen; if the queue already moved, leave it.
        if (!head || (head.id ?? null) !== headEventId) return prev;
        return { ...prev, pendingEvents: (prev.pendingEvents ?? []).filter((e) => e !== head) };
      });
      saveGame();
    },
    [headEventId, setGameState, saveGame]
  );
  return (
    <ErrorBoundary key={headEventId ?? 'no-event'} fallback={null} onError={dropBrokenEvent}>
      {children}
    </ErrorBoundary>
  );
}

/**
 * The life moment modal, guarded. Same reasoning: the moment is persisted in
 * `lifeMoments.pendingMoment`, so a render error dismisses it without applying
 * a choice (`dismissLifeMoment`, the modal's own dismiss path) and saves.
 */
function LifeMomentGuard({ children }: { children: React.ReactNode }) {
  const momentId = useGameSelector((s) => s?.lifeMoments?.pendingMoment?.id ?? null);
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const dismissBrokenMoment = useCallback(
    (error: Error) => {
      logger.error('[TabLayout] LifeMomentModal failed to render - dismissing the moment', {
        momentId,
        error: error?.message,
      });
      if (!momentId) return;
      setGameState((prev) => dismissLifeMoment(prev, momentId));
      saveGame();
    },
    [momentId, setGameState, saveGame]
  );
  return (
    <ErrorBoundary key={momentId ?? 'no-moment'} fallback={null} onError={dismissBrokenMoment}>
      {children}
    </ErrorBoundary>
  );
}

/**
 * The tab change transition (IM3-09): bottom-tabs 7's built-in `fade`, which
 * animates scene opacity on the native driver and keeps every screen mounted
 * (screens are keyed by route; only the opacity changes). Reduce Motion: none.
 */
function tabAnimation(reducedMotion: boolean): 'fade' | 'none' {
  return reducedMotion ? 'none' : 'fade';
}

export default function TabLayout() {
  // The exact slices this layout reads. Each is a primitive or a stable
  // reference, so the navigator re-renders only when one of them actually
  // changes - not on every mutation.
  const jailWeeks = useGameSelector((s) => s?.jailWeeks ?? 0);

  const showDeathPopup = useGameSelector((s) => s?.showDeathPopup === true);
  const showWeddingPopup = useGameSelector((s) => s?.showWeddingPopup === true);
  const pendingMoment = useGameSelector((s) => s?.lifeMoments?.pendingMoment);
  // Letter-shaped events live in the mail app, so they must not inflate the
  // pill - a player who saw "2 decisions waiting", opened the inbox and found
  // one would have no way to find the other. One selector, shared with
  // `WeeklyEventModal`, so the two can never disagree.
  const pendingEventCount = useGameSelector((s) => modalEventCount(s));
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const eventPill = eventPillPlacement(insets.bottom);
  const router = useRouter();
  const segments = useSegments();
  
  const { isDark } = useTheme();
  // IM3-09: tabs fade on change. Bottom-tabs 7's own 150 ms fade on the
  // native driver (no `shift`: movement belongs to the world, not the
  // chrome). Reduce Motion is a cut.
  const reducedMotion = useReducedMotion();

  // R3-S1: being inside the tab tree means a life is in play, so the ambient
  // autosave must be live. Entering the pre-game stack suspends it; this is the
  // counterpart that covers every way back - loading a slot, starting a new
  // life, or simply backing out of SaveSlots without choosing anything. Without
  // this last case the player's progress would silently stop autosaving for the
  // rest of the session.
  useEffect(() => {
    resumeLifeAutosave();
  }, []);

  // VIS-1: the game tabs must never run on the provider's template state.
  // The state lives in a provider inside the ROOT route, so anything that
  // re-mounts the root (on web, React Navigation's `resetRoot` on a
  // browser Back/Forward to a history entry it did not create; on native, a
  // root reset from a deep link or a router reset) brings the provider back
  // up on `initialGameState` while the router stays on the tabs. The player
  // then saw a stranger ('Player', 18, $200) and could play weeks that the
  // pristine-state save guard silently never persisted. Bounce to the main
  // menu instead, where Continue loads the real save. A real life always has
  // a scenario or a name, so this never fires mid-game.
  //
  // PLAY-4: the template state is exactly what a reload or deep link onto a
  // tab URL mounts with, and on that first commit the root navigator is not
  // mounted yet - `router.replace` threw "Attempted to navigate before
  // mounting the Root Layout component" and the player got the crash screen
  // instead of the menu. Wait until the container can accept a navigation
  // (see hooks/useNavigationReady.ts for why not `useRootNavigationState`).
  const navReady = useNavigationReady();
  const isTemplateState = useGameSelector((s) => isPristineUnstartedState(s));
  useEffect(() => {
    if (!isTemplateState || !navReady) return;
    logger.warn('[TabLayout] Tabs mounted on the unstarted template state - returning to the main menu');
    router.replace('/(onboarding)/MainMenu');
  }, [isTemplateState, navReady, router]);

  const isInPrison = jailWeeks > 0;
  // Hide the floating tab bar while an in-phone app runs full-screen.
  const fullscreenApp = useFullscreenApp();
  const currentRoute = segments.length > 0 ? segments[segments.length - 1] : null;

  // The blocking end-of-week sheet is retired: LastWeekRecap on Home is the
  // week summary now, non-blocking and gated by the same Settings switch. One
  // less surface competing for the post-tick moment.

  // Non-blocking weekly-event inbox: events queue but never auto-pop. The
  // player opens them from a pill; the modal walks the queue on demand.
  const [eventInboxOpen, setEventInboxOpen] = useState(false);
  // Home's "Decisions" row opens the same inbox (utils/weekPulse). On Home the
  // row replaces the floating pill, so the pill hides while the stage shows.
  useEffect(() => subscribeEventInboxRequests(() => setEventInboxOpen(true)), []);
  const homeStageVisible = useHomeStageVisible();
  useEffect(() => {
    if (pendingEventCount === 0 && eventInboxOpen) setEventInboxOpen(false);
  }, [pendingEventCount, eventInboxOpen]);


  // ── The two surfaces the queue declared but nobody claimed ────────────────
  //
  // `INTERRUPTION_PRIORITY` has carried LIFE_MOMENT (80) and EVENT_INBOX (70)
  // since it was written, and NOTHING claimed either. Both were suppressed
  // downward by `higherModalUp` - which is exactly the hand-rolled, single-file
  // chain the queue exists to replace. It works one way only: these two hid the
  // surfaces in THIS file, while every surface in another file was blind to
  // them. So an open Life Moment could be covered by the daily reward (50),
  // welcome back (45) or community reward (42) from `home.tsx`, by the premium
  // promo (20), or by the ad orb (10) - the modal the player is supposed to be
  // reading, buried under an upsell.
  //
  // Claiming makes them visible to every other surface. Death and wedding stay
  // deliberately unclaimed: they are root-level modals that gate their own
  // dismissal, documented as short-circuiting locally in InterruptionContext.
  // That is why both still appear in the guards below.
  const showLifeMoment = useInterruptionSlot(
    'tabs:life-moment',
    INTERRUPTION_PRIORITY.LIFE_MOMENT,
    !!pendingMoment && !showDeathPopup && !showWeddingPopup
  );
  const showEventInbox = useInterruptionSlot(
    'tabs:event-inbox',
    INTERRUPTION_PRIORITY.EVENT_INBOX,
    eventInboxOpen && pendingEventCount > 0 && !showDeathPopup && !showWeddingPopup,
    // Player-initiated (the pill was tapped) - never deferred by the
    // per-week interruption budget; refusing a direct tap reads as a bug.
    { countsTowardBudget: false }
  );
  // The inbox pill shows when decisions are waiting and nothing else is up.
  // Keyed on the life moment actually SHOWING, not merely pending: a moment the
  // per-week budget has deferred is not on screen, and hiding the pill for it
  // left the player with decisions waiting and nothing to tap until next week.
  const higherModalUp = !!(
    showDeathPopup || showWeddingPopup || showLifeMoment || eventInboxOpen
  );
  // Home carries its own ranked Decisions row, so the pill never shows while
  // Home's stage is focused (S1 N4); every other tab gets the docked pill.
  const showEventPill = pendingEventCount > 0 && !higherModalUp && !isInPrison && !homeStageVisible;

  // Force navigation to work tab when entering prison
  useEffect(() => {
    if (!navReady) return;
    if (isInPrison && currentRoute && currentRoute !== 'work') {
      try {
        router.replace('/(tabs)/work');
      } catch (error) {
        // Navigation might fail if already navigating, ignore
        if (__DEV__) {
          console.warn('Navigation to work tab failed:', error);
        }
      }
    }
  }, [isInPrison, currentRoute, router, navReady]);

  // Apps remains a stable destination. Its launchers enforce device ownership.
  // Profile is the long-term progression destination; prison still owns navigation.


  return (
    <View style={{ flex: 1 }}>
    {/* Tab changes are silent (owner decision, IM1-03): a tab is navigation,
        nothing in the life changes, and the selected tab already shows it.
        SegmentedControl follows the same rule. */}
    <Tabs
      screenOptions={{
        headerShown: false,
        // PERF: freeze blurred tab screens (react-native-screens). Every tab
        // screen subscribes to game state, so without this all mounted tabs
        // re-rendered on every state change - 5 hidden screens' worth of work
        // on each "Next Week" press. Frozen screens catch up on focus.
        freezeOnBlur: true,
        animation: tabAnimation(reducedMotion),
        tabBarShowLabel: true,
        // The bar is a fixed scale(56) tall; unbounded Dynamic Type (up to
        // ~3.1x on iOS accessibility sizes) clips the labels out of it. Icons
        // carry the meaning at that point - native iOS tab bars do the same.
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginTop: -2,
        },
        tabBarActiveTintColor: isDark ? uiPalette.blue : colors.palette.info,
        tabBarInactiveTintColor: isDark ? uiPalette.muted : uiPalette.lightMuted,
        // Hide tab bar completely when in prison
        tabBarStyle: (isInPrison || fullscreenApp) ? { display: 'none' } : {
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          ...getGlassTabBar(isDark),
          paddingTop: layoutSpace.sm,
          // Sit the icon row lower and tighter. Still clears the home indicator /
          // Android nav bar, but trims the oversized inset padding + tall base
          // height that left the labels floating high with dead space beneath.
          // ~scale(10) is shaved off the inset (24pt clearance on a notched
          // iPhone - plenty), and the base height drops scale(70) → scale(56).
          paddingBottom: Math.max(scale(8), (insets.bottom || 0) - scale(10)),
          // The 24pt icon and the 10pt label do NOT scale, so the row they sit
          // in must not shrink below 56 either: at 320pt scale(56) is ~48 and
          // the labels lost their bottom half (VIS-5).
          height: tabBarHeightFor(insets.bottom),
        },
        tabBarBackground: () => (
          <View style={{
            flex: 1,
            ...getGlassTabBar(isDark),
            ...Platform.select({
              web: {
                backdropFilter: 'blur(20px) saturate(180%)',
              },
            }),
          }} />
        ),
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ size, color }) => <Home size={size} color={color} />,
          // Disable navigation when in prison
          href: isInPrison ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="work"
        options={{
          title: t('tabs.work'),
          tabBarIcon: ({ size, color }) => <Briefcase size={size} color={color} />,
          // Always allow work tab (prison screen is shown here)
        }}
      />
      {/* Apps - merged device tab. Shows the phone grid or (once owned) the
          desktop launcher with its own Desktop/Mobile sub-toggle. The bar stays stable; the launcher explains missing devices. Hidden in prison. */}
      <Tabs.Screen
        name="apps"
        options={{
          title: t('tabs.apps') || 'Apps',
          tabBarIcon: ({ size, color }) => <LayoutGrid size={size} color={color} />,
          href: isInPrison ? null : undefined,
        }}
      />
      {/* Life - merged personal tab: a Health / Shop / Stats sub-menu that opens
          on Health, so vitals stay one tap away without their own bar icon. */}
      <Tabs.Screen
        name="life"
        options={{
          title: t('tabs.life') || 'Life',
          tabBarIcon: ({ size, color }) => <Activity size={size} color={color} />,
          href: isInPrison ? null : undefined,
        }}
      />
      {/* Four screens below are no longer their own bottom-bar tabs - they're
          folded into Apps (mobile, computer) and Life (market, health). Their
          routes stay registered with href: null so deep links and direct
          router.push() navigation still resolve; they just never render a tab
          button. Without an explicit entry, expo-router would auto-surface each
          file as a default tab and undo the merge. `progression` is the
          exception: it IS the Profile tab, the one door to that screen and not
          tier-gated (TAB-3); Home's card points here. */}
      <Tabs.Screen
        name="mobile"
        options={{
          href: null,
          title: t('tabs.mobile'),
          tabBarIcon: ({ size, color }) => <Smartphone size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="computer"
        options={{
          href: null,
          title: t('tabs.computer'),
          tabBarIcon: ({ size, color }) => <Monitor size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="progression"
        options={{
          href: isInPrison ? null : undefined,
          title: 'Profile',
          tabBarIcon: ({ size, color }) => <UserRound size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="market"
        options={{
          href: null,
          title: t('tabs.market'),
          tabBarIcon: ({ size, color }) => <ShoppingCart size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          href: null,
          title: t('tabs.health'),
          tabBarIcon: ({ size, color }) => <Heart size={size} color={color} />,
        }}
      />
    </Tabs>
    <QuietOverlay name="WeekChangeToast">
      <WeekChangeToast />
    </QuietOverlay>
    {/* R2-H: render exclusively - both modals are <Modal transparent fade>,
        and on a tick that produces both a life moment AND a weekly event,
        their backdrops stack and taps on the lower one are blocked. Let the
        life moment win first; the weekly event will show after dismissal. */}
    {/* P2-6: suppress these tabs-layer modals while the root-level DeathPopup is
        up. DeathPopup gates its own dismissal, so a transparent LifeMoment/Weekly
        modal underneath would otherwise intercept taps and soft-lock the player.
        Same for the WeddingPopup - a wedding + life-moment landing on one tick
        stacked two full-screen modals. */}
    {showLifeMoment ? (
      <LifeMomentGuard>
        <Suspense fallback={null}>
          <LifeMomentModal />
        </Suspense>
      </LifeMomentGuard>
    ) : showEventInbox ? (
      <WeeklyEventGuard>
        <Suspense fallback={null}>
          <WeeklyEventModal />
        </Suspense>
      </WeeklyEventGuard>
    ) : null}
    {/* Urgent smart notifications (critical/high only) auto-surface after a
        week advance - the authored warning content was manual-only before. */}
    <QuietOverlay name="SmartNotificationTicker">
      <SmartNotificationTicker />
    </QuietOverlay>
    {/* Occasional animated premium-pass upsell (gated: unsubscribed + rewards
        already earned & waiting + long cooldown). */}
    <QuietOverlay name="PremiumPassPromo">
      <PremiumPassPromo />
    </QuietOverlay>
    {/* Non-blocking event inbox pill - tap to review decisions on your own time. */}
    {/* Not inside a full-screen app: those have their own bottom nav, and the
        compact pill sat on Spark's Profile tab and the Stocks star buttons
        (VIS-8). The decisions wait - the pill is back the moment the app
        closes. */}
    {showEventPill && !fullscreenApp ? (
      <QuietOverlay name="EventInboxPill">
        <EventInboxPill
          count={pendingEventCount}
          // Shared with getTabBarSafePadding, which reserves room for it (VIS-4):
          // docked on the bar's top edge at every height (S1 N4).
          bottom={eventPill.bottom}
          onPress={() => setEventInboxOpen(true)}
        />
      </QuietOverlay>
    ) : null}
    {/* ENGAGEMENT: Floating stat change indicators on week advance. Tracker +
        indicator live in one leaf overlay here (not on Home) so pills fire on
        whichever tab the player is on WITHOUT subscribing this layout to
        every stat mutation. */}
    <QuietOverlay name="StatChangeOverlay">
      <StatChangeOverlay />
    </QuietOverlay>
    {/* Floating "watch ad → cash / vitality" reward orb - mounted at the
        tab-group level so it drifts in over ANY game tab (Home / Work / Apps /
        Life), not just Home. Self-manages its own appear/hide scheduling and
        hides itself during blocking moments (death/wedding/jail) + when ads are
        removed. */}
    <QuietOverlay name="AdRewardOrb">
      <AdRewardOrb />
    </QuietOverlay>
    <QuietOverlay name="YearEndBreak">
      <YearEndBreak />
    </QuietOverlay>
    {/* The Remove Ads OFFER, as a matching circular orb on the same left edge
        (offset below the reward orb). Self-gating: hidden once ads are removed
        or when IAP is disabled, and paced slower than the reward orb. */}
    <QuietOverlay name="RemoveAdsOrb">
      <RemoveAdsOrb />
    </QuietOverlay>
    {/* Headless: asks for a store rating once, on a week worth celebrating
        (a ready promotion or a streak bonus), never on a timer. */}
    <QuietOverlay name="InAppReviewPrompt">
      <InAppReviewPrompt />
    </QuietOverlay>
    </View>
  );
}
