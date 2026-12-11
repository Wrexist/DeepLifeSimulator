import { uiPalette } from '@/lib/config/theme';
/**
 * AdRewardOrb - a small "watch ad → reward" orb that drifts in from the LEFT
 * edge of the screen at random during play. Each appearance randomly offers one
 * of two rewards:
 *
 *   • cash     - a cash bonus scaled to the player's wealth (net worth / cash),
 *                floored/capped so it's meaningful early and never game-breaking.
 *   • vitality - a full refill of Health, Happiness and Energy (+100 each).
 *
 * Tapping the orb opens a clean rewarded-ad sheet; watching the ad grants the
 * reward. When the player owns the Remove Ads IAP (or DeepLife+), the orb still
 * appears at the same cadence and caps, labelled as an ad-free perk, and the
 * reward is granted directly with no ad (MON-5, `lib/ads/orbGates.ts`).
 *
 * It first appears only once `REWARD_ORB_MIN_PLAYED_WEEKS` of THIS life have
 * been played (MON-7), never in a brand-new player's first minutes.
 *
 * Self-contained: owns its own appear/hide scheduling, animations, reward math,
 * and the ad sheet. Mount once (e.g. on the home screen).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, Play, Gift, DollarSign, Heart, Smile, Zap, Sparkles } from 'lucide-react-native';
import Gradient from '@/components/ui/Gradient';
import DeepLifePlusUpsell from '@/components/DeepLifePlusUpsell';
import { useGameSelector, useSetGameState, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game';
import { useTheme } from '@/hooks/useTheme';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import { applyMoneyDelta } from '@/contexts/game/actions/MoneyActions';
import { applyStatsDelta } from '@/contexts/game/actions/StatsActions';
import { adsAvailable, areAdsRemoved, runRewardedAd, isGranted, isNoFillGrant, rewardedAdReady } from '@/lib/ads/rewardedAd';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { useInterruptionSlot, INTERRUPTION_PRIORITY } from '@/contexts/InterruptionContext';
import { formatMoney } from '@/utils/moneyFormatting';
import { haptic } from '@/utils/haptics';
import { cue } from '@/utils/cue';
import type { GameState } from '@/contexts/game/types';
import { noFillOnCooldown, stampNoFillGrant } from '@/lib/ads/noFillCourtesy';
import { AD_FREE_PERK_LABEL, rewardOrbUnlocked } from '@/lib/ads/orbGates';

const LinearGradient = Gradient;
const MONEY_GRADIENT = ['#059669', '#34D399'] as const;
const VITALITY_GRADIENT = ['#E11D48', '#FB7185'] as const;

// Reward kinds offered by the orb, one picked at random per appearance.
type RewardKind = 'cash' | 'vitality';
const VITALITY_BOOST = 100; // +100 Health / Happiness / Energy (caps them at 100)

// ── Tuning ──────────────────────────────────────────────────────────────────
// Cash reward = a small % of net worth, floored/capped so it's meaningful early
// and never game-breaking late.
// 0.3% (was 1.5%) and a $50k cap (was $500k), BAL-1, swarm pass 2, 2026-12-09.
// One cash orb a game week at 1.5% of net worth is ~78% a year, compounding on
// top of the bank's weekly bonus: measured on the economy personas (150 weeks,
// a cash orb every third week plus the weekly bank claim) an AVERAGE janitor
// ended at $699k against $28k with no ads, 27x his career's salary from ads.
// At 0.3% the same run ends at $122k. The cap binds from ~$16.7M of worth and
// stays at or above the bank's AD_CASH_BONUS_MAX.
const REWARD_PCT = 0.003;
// $1k floor (owner request): a fresh Age-18 character starts with ~$200, so the
// early-game offer must be worth a 30s ad - $50 read as an insult and was never
// tapped. Whales stay bounded by REWARD_MAX exactly as before.
const REWARD_MIN = 1_000;
const REWARD_MAX = 50_000;
// Appearance cadence (ms). Randomised within each range.
// The repeat window was [110s, 210s], which put a pulsing orb over the middle
// of whatever the player was reading 6-8 times in a 15-minute session - the
// single most frequent interruption in the app. Widened to 6-10 minutes: the
// offer is still there for anyone who wants it, at roughly a third the rate.
const FIRST_DELAY: [number, number] = [45000, 75000];
const REPEAT_DELAY: [number, number] = [360000, 600000];
const VISIBLE_MS = 22000; // orb auto-hides if ignored
/** How long the orb shows its label before folding down to the icon (VIS-7). */
const ORB_COLLAPSE_MS = 3000;
// While only a real ad may pay the orb, how often to look for a loaded one.
const AD_NOT_READY_RECHECK_MS = 30000;
// Before the reward orb unlocks in this life (MON-7), how often to look again.
const ORB_LOCKED_RECHECK_MS = 60000;

function rand([lo, hi]: [number, number]) {
  return lo + Math.random() * (hi - lo);
}

function pickKind(): RewardKind {
  return Math.random() < 0.5 ? 'cash' : 'vitality';
}

// The three stats a vitality reward refills, with their icon + accent.
const VITALITY_ROWS = [
  { key: 'health', label: 'Health', icon: Heart, color: '#FB7185' },
  { key: 'happiness', label: 'Happiness', icon: Smile, color: '#FBBF24' },
  { key: 'energy', label: 'Energy', icon: Zap, color: '#38BDF8' },
] as const;

function computeReward(state: GameState): number {
  let base = 0;
  try {
    base = calculateNetWorth(state);
  } catch {
    base = 0;
  }
  // Net worth alone, like the bank's sponsored bonus (BankingActions
  // getAdCashBonusAmount): a cash term only ever beat it with borrowed cash.
  base = Math.max(base || 0, 0);
  const raw = base * REWARD_PCT;
  const clamped = Math.max(REWARD_MIN, Math.min(REWARD_MAX, raw));
  // Round to a clean number ($10 steps).
  return Math.max(REWARD_MIN, Math.round(clamped / 10) * 10);
}

/**
 * Has the CASH orb already been claimed for the game week `state` is in?
 *
 * Pure, and exported, for two reasons. It is the OUTER guard that mirrors the
 * inner `return prev` in `applyAdCashGrant` - the C-9 pattern
 * (`__tests__/actions/innerOnlyRejections.test.ts`), which replaces the
 * `let allowed` capture this function used to read across the updater boundary.
 * And it lets the SPAWNER refuse to offer a cash orb that cannot be redeemed,
 * so the "$0 with a success sheet" case never reaches the player at all.
 */
export function cashGrantClaimed(
  state: Pick<GameState, 'settings' | 'weeksLived'> | null | undefined
): boolean {
  const week =
    typeof state?.weeksLived === 'number' && Number.isFinite(state.weeksLived)
      ? state.weeksLived
      : 0;
  return state?.settings?.lastAdCashGrantWeek === week;
}

/**
 * Stamp the week marker AND credit the reward in ONE updater (§4.4).
 *
 * Previously the stamp and the credit were two separate `setGameState` calls
 * with a captured `allowed` flag between them, which had two failure modes: a
 * DEFERRED updater read `allowed === false` and dropped a legitimate reward
 * while the stamp still committed, and a second cash orb in the same
 * `weeksLived` (the spawner never consulted the marker) stamped nothing,
 * granted nothing, and still played the success sheet.
 *
 * Returns `prev` unchanged when the week is already claimed, so a double tap
 * inside one React batch cannot pay twice.
 */
export function applyAdCashGrant(prev: GameState, reward: number): GameState {
  const week =
    typeof prev.weeksLived === 'number' && Number.isFinite(prev.weeksLived) ? prev.weeksLived : 0;
  if (prev.settings?.lastAdCashGrantWeek === week) return prev;
  const credited = applyMoneyDelta(prev, reward, 'Rewarded ad bonus');
  if (!credited) return prev;
  return {
    ...prev,
    ...credited,
    settings: { ...prev.settings, lastAdCashGrantWeek: week },
  };
}

/**
 * Has the VITALITY orb already been claimed for the game week `state` is in?
 * (MON-4, v57.) The cash twin above, for the same two jobs: the outer guard in
 * `grant`, and the spawner's refusal to offer an orb that cannot be redeemed.
 */
export function vitalityGrantClaimed(
  state: Pick<GameState, 'settings' | 'weeksLived'> | null | undefined
): boolean {
  const week =
    typeof state?.weeksLived === 'number' && Number.isFinite(state.weeksLived)
      ? state.weeksLived
      : 0;
  return state?.settings?.lastAdVitalityGrantWeek === week;
}

/**
 * Refill Health / Happiness / Energy AND stamp the week marker in ONE updater
 * (§4.4, MON-4).
 *
 * The vitality orb was ungated on the theory that it "cannot be banked or
 * compounded". It did not need to be: orbs respawn every 6-10 real minutes, so
 * a player sitting on one game week could refill all three vitals as often as
 * they liked - the whole decay, burnout and happiness economy switched off by
 * watching ads. Now one refill per game week, like the cash orb (v35).
 *
 * The refill goes through `applyStatsDelta`, which applies `scaledHappinessGain`
 * - the orb's +100 happiness is worth what any other gain is at that level.
 * Returns `prev` unchanged when the week is already claimed.
 */
export function applyAdVitalityGrant(prev: GameState): GameState {
  const week =
    typeof prev.weeksLived === 'number' && Number.isFinite(prev.weeksLived) ? prev.weeksLived : 0;
  if (prev.settings?.lastAdVitalityGrantWeek === week) return prev;
  return {
    ...prev,
    ...applyStatsDelta(prev, {
      health: VITALITY_BOOST,
      happiness: VITALITY_BOOST,
      energy: VITALITY_BOOST,
    }),
    settings: { ...prev.settings, lastAdVitalityGrantWeek: week },
  };
}

function AdRewardOrb() {
  /**
   * PERF-7: this component is mounted in the tab-tree root for the entire
   * session, and it used `useGame()` - a full-state subscription - so every
   * mutation anywhere in the game re-rendered it AND rebuilt the merged
   * 9-context object inside `useGame`'s memo.
   *
   * It renders off two booleans. The only reason it needed the whole object was
   * the `gsRef` mirror, which has to stay fresh for timers that fire minutes
   * later - and that is what `useGameStateGetter` is for: a read with no
   * subscription. CLAUDE.md §4.1.
   */
  const setGameState = useSetGameState();
  const getGameState = useGameStateGetter();
  const { saveGame } = useGameActions();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  // 'watching' = the sheet has been dismissed and a fullscreen ad is (about to
  // be) on screen. The component stays mounted so the Modal can animate out and
  // report its native dismissal, but nothing of ours is visible or tappable.
  const [phase, setPhase] = useState<'hidden' | 'orb' | 'ad' | 'watching'>('hidden');
  // Lowest priority in the shared queue. While only the floating ORB shows it
  // is preemptible - it is not a Modal, so anything the player must act on may
  // take the slot and the orb just hides. Once the player taps through, the
  // reward SHEET is a presented Modal, so the orb keeps the slot (no longer
  // preemptible) until the sheet closes. It used to release the slot here,
  // which let Home's reward popups present a second Modal over the open sheet
  // - the stacked-presentation shape that strands a touch-swallowing layer on
  // iOS (see HANDOFF_SETTLE_MS in InterruptionContext).
  const orbSlot = useInterruptionSlot(
    'orb:ad-reward',
    INTERRUPTION_PRIORITY.AD_ORB,
    phase === 'orb' || phase === 'ad',
    { preemptible: phase === 'orb' }
  );
  const [kind, setKind] = useState<RewardKind>('cash');
  const [reward, setReward] = useState(0); // cash amount (unused for vitality)
  const [granted, setGranted] = useState(false);
  // The week's cash orb was already taken - the sheet says so instead of
  // claiming a reward that was not paid.
  const [claimBlocked, setClaimBlocked] = useState(false);

  // MON-5: a player who paid to remove ads keeps the orb as an ad-free perk -
  // same cadence, same caps, granted directly with no ad. This only changes
  // the copy. Selected as a BOOLEAN, so buying Remove Ads still re-renders
  // immediately while ordinary play does not.
  const adsRemoved = useGameSelector((s) => areAdsRemoved(s));

  const slideX = useRef(new Animated.Value(-160)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pulseLoop = useRef<Animated.CompositeAnimation | null>(null);
  // The visible-orb pulse is ambient: it runs only while the orb is up AND the
  // screen is focused, the app foregrounded and Reduce Motion off. Its own
  // effect, so the orb's lifecycle effect (which owns its timers) does not
  // re-run when any of those toggle.
  const ambient = useAmbientActive();
  // Re-entrancy guard: blocks a rapid second tap from granting twice before the
  // sheet flips to the "granted" state (the direct-grant path is synchronous).
  const busyRef = useRef(false);
  // Resolves once the sheet Modal has finished its NATIVE dismissal (iOS fires
  // Modal.onDismiss; Android has no such callback), with a timer fallback so a
  // missed callback can never strand the flow mid-watch.
  const sheetDismissResolver = useRef<(() => void) | null>(null);
  // Latest game state, so a timer that fires later computes the reward off the
  // player's CURRENT wealth (not the value captured when it was scheduled).
  // `getGameState()` reads the provider's live snapshot directly - the old
  // `useRef` + effect mirror needed a re-render on every mutation to stay
  // fresh, which is precisely the subscription this component should not have.

  // Don't intrude during blocking moments - death/wedding/jail popups, or an
  // auto-mounted LifeMomentModal (a real RN Modal raised whenever the weekly tick
  // sets lifeMoments.pendingMoment). The orb must not slide in over any of them.
  // Also a single boolean: the orb only cares THAT something is blocking.
  const blocked = useGameSelector((s) => !!(
    s?.showDeathPopup ||
    s?.showWeddingPopup ||
    (s?.jailWeeks ?? 0) > 0 ||
    s?.lifeMoments?.pendingMoment
  ));

  // Bumped by every clearTimers, so an async readiness check that resolves
  // after the orb was cancelled (unmount, Remove Ads, a reschedule) is dropped.
  const scheduleGen = useRef(0);
  const clearTimers = () => {
    scheduleGen.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const addTimer = (fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
  };

  const hideOrb = useCallback(() => {
    Animated.timing(slideX, { toValue: -160, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
      setPhase('hidden');
    });
    pulseLoop.current?.stop();
  }, [slideX]);

  // Schedule the next appearance. Stable identity - `getGameState` is the
  // provider's own `getSnapshot`, created once, so this stays referentially
  // stable while still reading the player's CURRENT wealth when the timer fires.
  // Picks a fresh reward kind each time so cash and vitality alternate randomly.
  const scheduleNext = useCallback((delay: number) => {
    clearTimers();
    const offer = () => {
      const snapshot = getGameState();
      // Never OFFER an orb the player cannot redeem. Both rewards are gated to
      // one per game week (cash v35, vitality v57), and the spawner used to
      // ignore that: orbs respawn every 6-10 minutes, so the second cash orb of
      // a week showed "Reward added!" for a $0 grant. Offer whichever kind is
      // still open; with both taken, stay quiet and look again later - the
      // player has to live a week before either comes back.
      const cashTaken = cashGrantClaimed(snapshot);
      const vitalityTaken = vitalityGrantClaimed(snapshot);
      if (cashTaken && vitalityTaken) {
        addTimer(spawn, rand(REPEAT_DELAY));
        return;
      }
      const nextKind: RewardKind = cashTaken ? 'vitality' : vitalityTaken ? 'cash' : pickKind();
      setKind(nextKind);
      setReward(nextKind === 'cash' ? computeReward(snapshot) : 0);
      setGranted(false);
      setClaimBlocked(false);
      setPhase('orb');
    };
    const spawn = () => {
      // Courtesy no-fill limit: once an ads-on player has taken their no-ad
      // courtesy grant, only a REAL ad may pay an orb - otherwise the capped
      // reward could be farmed with no ad ever shown. Ads-removed players are
      // exempt: their direct grant is a paid perk, not a no-fill fallback.
      //
      // This used to `return` without rescheduling. With no orb on screen
      // nothing could fill an ad and clear the cooldown, so the orb went quiet
      // for the rest of the session - and on every launch until the 52-week
      // cooldown ran out. Now it waits for a loaded ad and looks again.
      const snapshot = getGameState();
      // MON-7: no orb until REWARD_ORB_MIN_PLAYED_WEEKS of THIS life are
      // played. Look again later rather than going quiet for the session.
      if (!rewardOrbUnlocked(snapshot)) {
        addTimer(spawn, ORB_LOCKED_RECHECK_MS);
        return;
      }
      if (noFillOnCooldown(snapshot) && adsAvailable(areAdsRemoved(snapshot))) {
        const gen = scheduleGen.current;
        void rewardedAdReady().then((ready) => {
          if (gen !== scheduleGen.current) return;
          if (ready) offer();
          else addTimer(spawn, AD_NOT_READY_RECHECK_MS);
        });
        return;
      }
      offer();
    };
    addTimer(spawn, delay);
  }, [getGameState]);

  // The orb floats over gameplay (Home coach text, the Apps grid, Stocks'
  // sort chip), so after a short look it folds down to its icon: still one tap
  // to open, but ~a third of the footprint over the content (VIS-7). WHEN it
  // appears is the monetization cadence and is not changed here.
  const visibleOrb = phase === 'orb' && !!orbSlot;
  const [orbCollapsed, setOrbCollapsed] = useState(false);
  useEffect(() => {
    if (!visibleOrb) {
      setOrbCollapsed(false);
      return undefined;
    }
    const t = setTimeout(() => setOrbCollapsed(true), ORB_COLLAPSE_MS);
    return () => clearTimeout(t);
  }, [visibleOrb]);

  // First appearance after mount. The week gate (MON-7) is checked when the
  // timer fires, in `spawn`. Ads-removed players keep the orb (MON-5); if the
  // entitlement lands mid-watch, `handleWatch` re-reads it after the sheet's
  // dismissal and grants directly, so nothing here needs to retract.
  useEffect(() => {
    scheduleNext(rand(FIRST_DELAY));
    return clearTimers;
  }, [scheduleNext]);

  // When the orb becomes visible, animate it in + start the auto-hide timer.
  useEffect(() => {
    if (phase !== 'orb') return;
    if (blocked) {
      // Try again a little later without burning the slot.
      setPhase('hidden');
      scheduleNext(30000);
      return;
    }
    // No haptic on APPEARANCE. An unprompted offer buzzing the phone teaches
    // the player that a vibration means nothing actionable. The tap itself
    // still gives feedback (see openAd) - that one is player-initiated.
    slideX.setValue(-160);
    Animated.spring(slideX, { toValue: 0, useNativeDriver: true, damping: 14, stiffness: 140 }).start();
    addTimer(() => {
      // Auto-hide if ignored, then schedule the next one.
      hideOrb();
      scheduleNext(rand(REPEAT_DELAY));
    }, VISIBLE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const pulsing = phase === 'orb' && !blocked && ambient;
  useEffect(() => {
    if (!pulsing) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    pulseLoop.current = loop;
    loop.start();
    return () => {
      loop.stop();
      if (pulseLoop.current === loop) pulseLoop.current = null;
      pulse.setValue(1);
    };
  }, [pulsing, pulse]);

  // Continuously guard: if a blocking popup/jail starts while the orb is
  // already visible, retract it instead of leaving it tappable on top.
  useEffect(() => {
    if (phase === 'orb' && blocked) {
      hideOrb();
      scheduleNext(30000);
    }
  }, [phase, blocked, hideOrb, scheduleNext]);

  const openAd = useCallback(() => {
    if (blocked) return; // never open the ad sheet over a blocking moment
    clearTimers();
    pulseLoop.current?.stop();
    haptic.medium();
    setPhase('ad');
  }, [blocked]);

  const dismissOrb = useCallback(() => {
    hideOrb();
    scheduleNext(rand(REPEAT_DELAY));
  }, [hideOrb, scheduleNext]);

  const finishAfterClaim = useCallback(() => {
    saveGame?.();
    addTimer(() => {
      setPhase('hidden');
      slideX.setValue(-160);
      scheduleNext(rand(REPEAT_DELAY));
    }, 1400);
  }, [saveGame, scheduleNext, slideX]);

  const grant = useCallback(() => {
    if (kind === 'cash') {
      // GAME-WEEK gate. The orb's reward was 1.5% of net worth and its only
      // limiter was a wall-clock respawn timer - decoupled from `weeksLived`,
      // so tapping every orb compounded net worth ~1.5% each time and doubled
      // it roughly every 2.2 hours of REAL time, invisible to the tax brackets
      // and the net-worth soft cap. One cash grant per game week turns it from
      // a faucet into a top-up. Vitality has the same gate since v57 (MON-4).
      //
      // OUTER guard, mirroring the inner `return prev` inside
      // `applyAdCashGrant` - read from the provider's LIVE snapshot, so no
      // value crosses the updater boundary. The captured `allowed` flag this
      // replaced was wrong in both directions: on a DEFERRED updater it read
      // its `false` default and silently dropped a legitimate reward while the
      // week stamp committed, and on a refusal it played the success sheet for
      // a $0 grant.
      if (cashGrantClaimed(getGameState())) {
        setGranted(false);
        setClaimBlocked(true);
        haptic.error();
        return;
      }
      // Net worth BEFORE the grant: the base of the `moneyIn` threshold.
      const before = getGameState();
      let netWorthBefore = 0;
      try { netWorthBefore = calculateNetWorth(before); } catch { netWorthBefore = 0; }
      // Stamp + credit in ONE updater, re-checking the gate against `prev`
      // (§4.4), so two taps in one React batch cannot pay twice.
      setGameState(prev => applyAdCashGrant(prev, reward));
      setClaimBlocked(false);
      setGranted(true);
      // Presentation only, outside the updater (SYSTEM §3.7): the money cue
      // carries the success haptic (always: the player tapped) and plays the
      // money sound at >= 1% of net worth. One cash orb a game week, so the
      // week keys the de-dupe.
      cue('moneyIn', { amount: reward, netWorth: netWorthBefore, initiated: 'player', key: `orb:${before.weeksLived}` });
      return;
    } else {
      // Same outer guard / inner `return prev` pair as cash (MON-4).
      if (vitalityGrantClaimed(getGameState())) {
        setGranted(false);
        setClaimBlocked(true);
        haptic.error();
        return;
      }
      // +100 to each caps Health/Happiness/Energy at 100 - a full vitality refill.
      setGameState(prev => applyAdVitalityGrant(prev));
    }
    setClaimBlocked(false);
    setGranted(true);
    haptic.success();
  }, [kind, reward, setGameState, getGameState]);

  // (sheetDismissResolver is declared above, near the other refs.)
  const handleSheetDismissed = useCallback(() => {
    sheetDismissResolver.current?.();
    sheetDismissResolver.current = null;
  }, []);
  const waitForSheetDismissal = useCallback(() => {
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        sheetDismissResolver.current = null;
        resolve();
      };
      sheetDismissResolver.current = finish;
      // Tracked (not raw) timer: clearTimers on unmount cancels it, so a
      // dismissal fallback can never continue into runRewardedAd after the
      // component is gone. 600ms covers the slide-down animation with margin.
      addTimer(finish, 600);
    });
  }, []);

  const handleWatch = useCallback(async () => {
    if (busyRef.current) return; // ignore rapid re-taps while a grant is in flight
    busyRef.current = true;
    try {
      if (adsAvailable(adsRemoved)) {
        // A real fullscreen ad is about to present. Presenting it over our open
        // RN Modal is unsupported by the ad SDK: on iOS the ad's view controller
        // fights the Modal's - when the ad closes, the sheet vanishes natively
        // while an invisible modal window keeps eating every touch (app reads as
        // frozen) and the reward callback is lost. Dismiss the sheet FIRST and
        // let the native dismissal finish before showing the ad.
        setPhase('watching');
        await waitForSheetDismissal();
      }
      // Re-read the entitlement: Remove-Ads may have completed during the
      // dismissal wait. Using the fresh value guarantees a player who just paid
      // to remove ads gets a direct grant here, never a surprise ad.
      const adsRemovedNow = areAdsRemoved(getGameState());
      // grantOnNoFill: the orb is rate-limited (appears at most every few
      // minutes), so if there's no ad inventory to serve we still honour the
      // promised reward instead of leaving the player with nothing after tapping
      // "Watch ad". Real ads still play + earn when they fill.
      // The courtesy is once per NO_FILL_COOLDOWN_WEEKS: on cooldown this orb
      // was offered only because an ad was loaded, and if that ad is gone by
      // now the reward is not paid.
      const outcome = await runRewardedAd(grant, {
        adsRemoved: adsRemovedNow,
        grantOnNoFill: !noFillOnCooldown(getGameState()),
        placement: 'reward_orb',
      });
      // Courtesy no-fill limit: remember a no-ad courtesy grant so the spawn
      // scheduler stops offering more this session; a real-ad grant means
      // inventory returned, so lift the limit again.
      if (isNoFillGrant(outcome)) {
        // Stamp the game week INSIDE the updater so the mark and the grant land
        // together - a trailing write could be lost to a concurrent update, and
        // a lost mark is an uncapped faucet.
        setGameState((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...stampNoFillGrant(prev.weeksLived) },
        }));
      } else if (outcome === 'granted-ad') {
        setGameState((prev) => {
          if (prev.settings?.lastNoFillGrantWeek === undefined) return prev;
          const { lastNoFillGrantWeek: _cleared, ...rest } = prev.settings;
          return { ...prev, settings: rest };
        });
      }
      if (isGranted(outcome)) {
        // Reopen the sheet in its "Reward added!" state - a fresh present is
        // safe now that the ad's view controller is gone; the short beat lets
        // its window teardown settle before we animate back in. Tracked timer:
        // unmount clears it, so no post-unmount UI work can be scheduled.
        await new Promise<void>((resolve) => { addTimer(resolve, 350); });
        setPhase('ad');
        finishAfterClaim();
      } else {
        // no-fill / error - reward NOT granted. The sheet is already gone;
        // retract fully and let the orb reschedule.
        haptic.error();
        setPhase('hidden');
        slideX.setValue(-160);
        scheduleNext(rand(REPEAT_DELAY));
      }
    } finally {
      busyRef.current = false;
    }
  }, [grant, finishAfterClaim, adsRemoved, waitForSheetDismissal, scheduleNext, slideX]);

  const dismissAd = useCallback(() => {
    setPhase('hidden');
    slideX.setValue(-160);
    scheduleNext(rand(REPEAT_DELAY));
  }, [scheduleNext, slideX]);

  if (phase === 'hidden') return null;

  // ── Per-kind presentation ──────────────────────────────────────────────────
  const isCash = kind === 'cash';
  const gradient = (isCash ? MONEY_GRADIENT : VITALITY_GRADIENT) as unknown as string[];
  const OrbIcon = isCash ? Gift : Sparkles;
  const orbAmount = isCash ? `+${formatMoney(reward)}` : 'Full refill';
  // MON-5: an ad-free player claims directly, so no copy may mention an ad.
  const orbSubLabel = adsRemoved ? AD_FREE_PERK_LABEL : 'Watch ad';
  const ctaLabel = adsRemoved ? 'Claim' : 'Watch ad';
  const orbA11y = adsRemoved
    ? isCash
      ? `${AD_FREE_PERK_LABEL}: collect ${formatMoney(reward)}`
      : `${AD_FREE_PERK_LABEL}: refill health, happiness and energy`
    : isCash
      ? `Watch an ad to earn ${formatMoney(reward)}`
      : 'Watch an ad to refill health, happiness and energy';
  // `claimBlocked` wins over `granted`: the copy must never announce money that
  // was not paid.
  const sheetTitle = claimBlocked
    ? 'Already collected this week'
    : granted
      ? 'Reward added!'
      : adsRemoved
        ? `${AD_FREE_PERK_LABEL} → ${isCash ? 'cash' : 'vitality'}`
        : isCash ? 'Watch ad → cash' : 'Watch ad → vitality';
  const sheetSubtitle = claimBlocked
    ? isCash
      ? "You've already taken a cash orb this game week - nothing was charged. Live another week and it's back."
      : "You've already had a refill this game week - nothing was charged. Live another week and it's back."
    : granted
      ? isCash
        ? `${formatMoney(reward)} was added to your wallet.`
        : 'Health, Happiness and Energy topped up to full.'
      : adsRemoved
        ? isCash
          ? 'You removed ads, so this one is on us: collect a cash bonus, no video.'
          : 'You removed ads, so this one is on us: refill Health, Happiness and Energy, no video. One refill per game week.'
        : isCash
          ? 'Watch a short video ad to collect a cash bonus.'
          : 'Watch a short video ad to refill Health, Happiness and Energy. One refill per game week.';
  const GrantedIcon = isCash ? DollarSign : Sparkles;

  return (
    <>
      {/* ── The left-edge orb ─────────────────────────────────── */}
      {phase === 'orb' && orbSlot ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.orbWrap, { top: '42%', transform: [{ translateX: slideX }] }]}
        >
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Pressable
              onPress={openAd}
              accessibilityRole="button"
              accessibilityLabel={orbA11y}
              // Dismiss is drawn inside the orb, which hides it from VoiceOver;
              // expose it as a custom action on the orb itself.
              accessibilityActions={[{ name: 'dismiss', label: 'Dismiss' }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'dismiss') dismissOrb();
              }}
              style={[styles.orb, isCash ? styles.orbCash : styles.orbVitality, orbCollapsed && styles.orbCollapsed]}
            >
              <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orbCircle}>
                <OrbIcon size={scale(20)} color={uiPalette.white} strokeWidth={2.3} />
              </LinearGradient>
              {orbCollapsed ? null : (
                <View style={styles.orbLabel}>
                  <Text style={styles.orbAmount} numberOfLines={1}>{orbAmount}</Text>
                  <Text style={styles.orbSub} numberOfLines={1}>{orbSubLabel}</Text>
                </View>
              )}
              <Pressable onPress={dismissOrb} hitSlop={hitSlopToMinTarget(scale(18))} accessibilityRole="button" accessibilityLabel="Dismiss" style={styles.orbClose}>
                <X size={scale(12)} color="rgba(255,255,255,0.85)" />
              </Pressable>
            </Pressable>
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* ── The rewarded-ad sheet (cash / vitality variants) ── */}
      <Modal
        visible={phase === 'ad'}
        transparent
        animationType="slide"
        onRequestClose={dismissAd}
        onDismiss={handleSheetDismissed}
      >
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: responsiveSpacing.xl + insets.bottom }]}>
            <View style={styles.sheetHeader}>
              <Pressable onPress={dismissAd} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.closeBtn}>
                <X size={fontScale(22)} color={theme.text} />
              </Pressable>
            </View>

            <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroBadge}>
              {claimBlocked
                ? <Gift size={scale(34)} color={uiPalette.white} strokeWidth={2.4} />
                : granted
                  ? <GrantedIcon size={scale(34)} color={uiPalette.white} strokeWidth={2.6} />
                  : <Play size={scale(34)} color={uiPalette.white} strokeWidth={2.4} fill={uiPalette.white} />}
            </LinearGradient>

            <Text style={[styles.title, { color: theme.text }]}>{sheetTitle}</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{sheetSubtitle}</Text>

            {/* The reward card is a PROMISE of a payout. Suppress it when the
                week's cash orb was already taken - showing "+$X cash" above a
                refusal is the same lie the success sheet used to tell. */}
            {claimBlocked ? null : (
            <View style={[styles.rewardCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              {isCash ? (
                <>
                  <View style={styles.rewardRow}>
                    <DollarSign size={fontScale(20)} color={MONEY_GRADIENT[0]} />
                    <Text style={[styles.rewardValue, { color: theme.text }]}>+{formatMoney(reward)}</Text>
                    <Text style={[styles.rewardLabel, { color: theme.textSecondary }]}>cash</Text>
                  </View>
                  <Text style={[styles.note, { color: theme.textSecondary }]}>
                    Scaled to your wealth · appears now and then.
                  </Text>
                </>
              ) : (
                <>
                  <View style={styles.vitalityRows}>
                    {VITALITY_ROWS.map(({ key, label, icon: RowIcon, color }) => (
                      <View key={key} style={styles.vitalityRow}>
                        <RowIcon size={fontScale(18)} color={color} />
                        <Text style={[styles.vitalityLabel, { color: theme.text }]}>{label}</Text>
                        <Text style={[styles.vitalityValue, { color: theme.text }]}>+{VITALITY_BOOST}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={[styles.note, { color: theme.textSecondary }]}>
                    Tops each stat up to full · appears now and then.
                  </Text>
                </>
              )}
            </View>
            )}

            {!granted && !claimBlocked ? (
              <Pressable onPress={handleWatch} accessibilityRole="button" accessibilityLabel={ctaLabel} style={styles.cta}>
                <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaFill}>
                  <Text style={styles.ctaText}>{`${ctaLabel} ▶`}</Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <Pressable onPress={dismissAd} accessibilityRole="button" accessibilityLabel="Done" style={styles.cta}>
                <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaFill}>
                  <Text style={styles.ctaText}>{claimBlocked ? 'Got it' : 'Nice!'}</Text>
                </LinearGradient>
              </Pressable>
            )}

            {/* Ad-watchers are the prime audience for going ad-free - upsell
                DeepLife+ right here. Self-hides for members, and not shown to
                a player who already removed ads (an ad-free pitch on their
                ad-free perk would be noise). */}
            {adsRemoved ? null : <DeepLifePlusUpsell variant="inline" surface="ad_boost" />}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  orbWrap: {
    position: 'absolute',
    left: scale(10),
    // DROPDOWN, not TOAST. At TOAST (400) the orb sat ABOVE the MODAL layer
    // (300), so it floated over the weekly result sheet, the death screen and
    // every other dialog. An optional ad offer must never cover a dialog the
    // player has to act on.
    zIndex: Z_INDEX.DROPDOWN,
  },
  orb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    paddingRight: scale(12),
    paddingLeft: scale(4),
    paddingVertical: scale(4),
    borderRadius: scale(26),
    borderWidth: 1,
    ...getPlatformShadows(8, 0.4, 6, 14),
    elevation: 8,
  },
  orbCash: {
    backgroundColor: 'rgba(6, 78, 59, 0.92)',
    borderColor: 'rgba(52, 211, 153, 0.5)',
  },
  orbVitality: {
    backgroundColor: 'rgba(76, 5, 25, 0.92)',
    borderColor: 'rgba(251, 113, 133, 0.5)',
  },
  orbCollapsed: {
    gap: scale(2),
    paddingRight: scale(4),
  },
  orbCircle: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbLabel: {
    justifyContent: 'center',
  },
  orbAmount: {
    color: uiPalette.white,
    fontSize: fontScale(15),
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  orbSub: {
    color: 'rgba(209, 250, 229, 0.85)',
    fontSize: fontScale(10),
    fontWeight: '700',
    letterSpacing: 0.3,
    marginTop: 1,
  },
  orbClose: {
    width: scale(18),
    height: scale(18),
    borderRadius: scale(9),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    marginLeft: scale(2),
  },
  // ── sheet ──
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
    zIndex: Z_INDEX.MODAL,
  },
  sheet: {
    borderTopLeftRadius: scale(24),
    borderTopRightRadius: scale(24),
    padding: responsiveSpacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  closeBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    alignSelf: 'center',
    width: scale(72),
    height: scale(72),
    borderRadius: scale(36),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: responsiveSpacing.md,
  },
  title: {
    textAlign: 'center',
    fontSize: fontScale(22),
    fontWeight: '800',
  },
  subtitle: {
    textAlign: 'center',
    fontSize: fontScale(13),
    marginTop: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.lg,
  },
  rewardCard: {
    borderRadius: scale(14),
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    alignItems: 'center',
    marginBottom: responsiveSpacing.lg,
    gap: 4,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  rewardValue: {
    fontSize: fontScale(28),
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rewardLabel: {
    fontSize: fontScale(13),
  },
  vitalityRows: {
    alignSelf: 'stretch',
    gap: responsiveSpacing.xs,
  },
  vitalityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
  },
  vitalityLabel: {
    flex: 1,
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  vitalityValue: {
    fontSize: fontScale(17),
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontSize: fontScale(11),
    marginTop: 4,
    textAlign: 'center',
  },
  cta: {
    borderRadius: scale(14),
    overflow: 'hidden',
  },
  ctaFill: {
    paddingVertical: responsiveSpacing.md,
    alignItems: 'center',
  },
  ctaText: {
    color: uiPalette.white,
    fontSize: fontScale(15),
    fontWeight: '800',
  },
});

/**
 * `React.memo` is load-bearing here, not decoration.
 *
 * This is rendered INLINE in a layout root (app/(tabs)/_layout.tsx), which itself
 * subscribes to game state. A selector inside a component cannot stop a
 * re-render driven by its parent - so narrowing this component's own
 * subscription achieved nothing on its own. Taking no props, `React.memo` is a
 * total barrier against that cascade, which is what makes the narrowing pay.
 */
export default React.memo(AdRewardOrb);
