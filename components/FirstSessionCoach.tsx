import { uiPalette , getThemeColors, accent, actionColors } from '@/lib/config/theme';
/**
 * First-session coach - one action at a time, driven by what the life IS.
 *
 * ── What a new player used to meet ────────────────────────────────────────
 * Driven end to end against the shipped web build, a brand-new player's first
 * screen was a profile card (avatar, name, "Unemployed") and their first three
 * taps produced: health 100 → 93 → 86 → 80, happiness 100 → 90 → 79 → 69, and
 * money unchanged at $1,500. Nothing else. No income, no event, no reward, no
 * recap - the weekly summary sheet is gated on something "meaningful" having
 * happened, and for an unemployed week nothing does.
 *
 * So the core loop, as first presented, was "tap to watch numbers fall". The
 * one hint that would have fixed it - "You don't have a job! Visit Work tab" -
 * sat below the fold, and `FirstWeekGuide` never rendered at all.
 *
 * ── What this does instead ────────────────────────────────────────────────
 * Standard FTUE guidance is show-don't-tell: put the player in the core loop
 * and let them feel the fantasy before asking them to learn anything. So this
 * is not a tips list. It shows exactly ONE next action, derived from live game
 * state, and it walks the player through the first real loop:
 *
 *     no job  →  "Find your first job"      (opens the Work tab)
 *     pending →  "Application under review" (opens Work to review it)
 *     hired   →  "Live a week and get paid" (points at the advance button)
 *     paid    →  "Your first paid week"  (the payoff, then it retires)
 *
 * Deriving each step from state rather than from a step counter matters: the
 * coach can never ask for something already done, can never get out of sync
 * with the save, and needs no progress of its own to persist. A player who
 * finds the Work tab unaided simply sees the next step instead.
 *
 * ── Animation ─────────────────────────────────────────────────────────────
 * There is no Reanimated, Moti or Lottie in this project (there is a MotiStub,
 * so it was removed on purpose), and adding a native animation dependency
 * before a launch is not a trade worth making. Everything here is RN `Animated`
 * on opacity and transform ONLY, so `useNativeDriver` holds and the card cannot
 * stutter behind the JS work a week tick does on the same frame.
 *
 * Reduced motion is a hard branch to the end state - not a shorter duration.
 * A vestibular trigger is not fixed by making it faster.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Briefcase, ArrowRight, PartyPopper, CalendarCheck, Home } from 'lucide-react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientActive } from '@/hooks/useAmbientActive';

import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import { lazyAsyncStorage as AsyncStorage } from '@/utils/storageWrapper';
import { haptic } from '@/utils/haptics';
import { formatMoney } from '@/utils/moneyFormatting';
import { logger } from '@/utils/logger';
import { resolveCoachStep, type CoachStep } from '@/src/features/onboarding/coachStep';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { cheapestRoomLine } from '@/lib/goals/vitalAlerts';

/**
 * Where the coach sends a homeless player (D6, 2026-12-09). Same route the
 * Home `no_home` tip uses: Life → Market, where Housing lists the rooms.
 */
export const COACH_HOUSING_ROUTE = '/(tabs)/life?segment=shop';

const COACH_DONE_KEY = '@deep_life_first_session_coach_done';
const COACH_BASELINE_KEY = '@deep_life_first_session_coach_baseline';

const log = logger.scope('FirstSessionCoach');

interface FirstSessionCoachProps {
  embedded?: boolean;
  children?: (coach: React.ReactNode, step: CoachStep) => React.ReactNode;
}

export default function FirstSessionCoach({ embedded = false, children }: FirstSessionCoachProps = {}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const ambient = useAmbientActive();

  const currentJob = useGameSelector((s) => s?.currentJob, shallowEqual);
  const weeksLived = useGameSelector((s) => s?.weeksLived ?? 0);
  const incomeEarned = useGameSelector((s) => s?.weekResult?.incomeEarned ?? 0);
  const hasPendingApplication = useGameSelector((s) => (s?.careers ?? []).some((career) => career?.applied && !career.accepted));
  const darkMode = useGameSelector((s) => s?.settings?.darkMode !== false);
  const weeksWorked = useGameSelector((s) => s?.lifetimeStatistics?.totalWeeksWorked ?? 0);
  // v43: `weeksLived` when THIS life began. The stored baseline below is one
  // device-wide key, so a second life anchored its window on the FIRST life's
  // clock - an age-25 restart after an age-20 life read 364 - 104 = 260 weeks
  // "elapsed" and never showed the coach. The life's own start is the right
  // anchor wherever the save carries it; the stored key remains the fallback
  // for saves written before v43.
  const lifeStartWeek = useGameSelector((s) => s?.lifeStartWeek);
  // D6: a life with no home loses ~10 happiness a week (rough sleeping plus
  // decay), and the default Quick Play life died of it in week ~15 WITH a job.
  // The numbers stay; the coach names the $45 room so a new player learns it
  // exists during the window it is shown, instead of from the obituary.
  const homeless = useGameSelector((s) => computeHousingWellbeing(s).homeless);

  /**
   * Was this life already established when the coach first mounted?
   *
   * An existing save carries NEITHER coach key, so without this gate every
   * established player who simply updates the app is handed first-session
   * guidance - "Find your first job" to someone with a career, for eight weeks.
   *
   * Snapshotted at mount via a lazy initializer rather than read live, because
   * `totalWeeksWorked` flips from 0 the instant a new player receives their
   * first wage - and that is precisely the moment the `paid` payoff has to
   * render. Reading it live would delete the reward for reaching the goal.
   */
  const [establishedLife] = useState(() => weeksWorked > 0);

  /**
   * Starts VISIBLE and is only ever hidden by an explicit stored 'true'.
   *
   * The first version started at `null` ("unknown") and rendered nothing until
   * storage answered. That is backwards, and it shipped broken: the coach was
   * invisible in the running app because any hitch in resolving the storage
   * promise left the state at `null` forever - and `null` meant hide. A gate
   * whose failure mode is "the new-player guidance never appears" is the wrong
   * way round, whatever the comment above it claims.
   *
   * Optimistic is safe here because the step logic below ALSO requires
   * `weeksLived <= MAX_COACH_WEEKS`, so a long-running save can never show this
   * regardless of what storage says. The only exposure is a brief card on a
   * save under eight weeks old whose flag has not loaded yet - a far better
   * failure than never guiding anyone.
   */
  const [dismissed, setDismissed] = useState(false);
  /** `weeksLived` when this coach first appeared. Null until read/written. */
  const [baseline, setBaseline] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(COACH_DONE_KEY)
      .then((v) => { if (alive && v === 'true') setDismissed(true); })
      // A storage failure must not hide the one thing telling a new player what
      // to do, so this deliberately does NOT hide on error - but it is logged
      // rather than swallowed, because a coach that silently reappears every
      // launch is otherwise indistinguishable from one that was never dismissed.
      .catch((error) => log.warn('Could not read the dismissal flag; showing the coach', { error }));
    return () => { alive = false; };
  }, []);

  // Anchor the window on first sight rather than on the absolute clock.
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(COACH_BASELINE_KEY)
      .then((v) => {
        if (!alive) return;
        const stored = v === null ? NaN : Number(v);
        if (Number.isFinite(stored)) { setBaseline(stored); return; }
        setBaseline(weeksLived);
        AsyncStorage.setItem(COACH_BASELINE_KEY, String(weeksLived)).catch((error) =>
          // Worth a line: an unwritten baseline re-anchors next launch, which
          // silently extends the eight-week window.
          log.warn('Could not persist the coach baseline; the window will re-anchor', { error })
        );
      })
      // Unreadable baseline → treat now as the start. Erring toward showing.
      .catch((error) => {
        log.warn('Could not read the coach baseline; anchoring on this week', { error });
        if (alive) setBaseline(weeksLived);
      });
    return () => { alive = false; };
    // Intentionally mount-only: the baseline is a one-time anchor, and
    // depending on `weeksLived` would re-anchor it every single week.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step: CoachStep = useMemo(
    () =>
      resolveCoachStep({
        dismissed,
        establishedLife,
        baseline: typeof lifeStartWeek === 'number' ? lifeStartWeek : baseline,
        weeksLived,
        hasWorkedForPay: weeksWorked > 0,
        paidWeeks: weeksWorked,
        hasPendingApplication,
        hasJob: Boolean(currentJob),
      }),
    [dismissed, establishedLife, baseline, lifeStartWeek, weeksLived, weeksWorked, hasPendingApplication, currentJob]
  );

  const retire = useCallback(() => {
    setDismissed(true);
    AsyncStorage.setItem(COACH_DONE_KEY, 'true').catch((error) =>
      // Non-critical: it reappears next launch, which is far better than a
      // storage error blocking the UI. Logged so "the coach came back" is
      // diagnosable rather than a mystery.
      log.warn('Could not persist the dismissal; the coach may reappear', { error })
    );
  }, []);

  // ── Entrance: slide up + fade, once per step ────────────────────────────
  const enter = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (!step) return;
    if (reduced) { enter.setValue(1); return; }
    enter.setValue(0);
    const a = Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [step, reduced, enter]);

  // ── Attention pulse on the call to action ───────────────────────────────
  // A slow 1.0 → 1.04 breath, not a bounce. The point is to be findable in
  // peripheral vision, not to demand a tap - a card that jumps reads as an ad.
  const pulse = useRef(new Animated.Value(0)).current;
  // The pulse is a one-shot per step (2 breaths). `ambient` is a dep so a
  // blur or background stops it mid-breath, but returning must not replay it:
  // a pulse that restarts on every visit to Home is the jumping card this
  // comment warns about (Stage 1 review). So each step pulses at most once.
  const pulsedStepRef = useRef<string | null>(null);
  useEffect(() => {
    if (!step || step === 'paid' || !ambient) { pulse.setValue(0); return; }
    if (pulsedStepRef.current === step) return;
    pulsedStepRef.current = step;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      { iterations: 2 }
    );
    loop.start();
    // A blur, background or Reduce Motion re-runs this effect, whose first
    // line parks the pulse at rest.
    return () => loop.stop();
  }, [step, ambient, pulse]);

  // 'advance' acknowledged for THIS mount only. It used to call `retire()`,
  // which persisted the done flag - so every player who tapped "Got it" (the
  // one big button on screen) never saw the 'paid' step, and the sentence the
  // whole card exists to deliver ("That's the loop") was shown only to players
  // who ignored the button. Measured in the Program 6 walkthrough: the coach
  // vanished on tap and the first wage landed with no teaching at all.
  const [advanceAcked, setAdvanceAcked] = useState(false);

  const onAction = useCallback(() => {
    haptic.light();
    if (step === 'find-work' || step === 'pending') {
      router.push('/(tabs)/work');
      return;
    }
    // Hired but homeless: the room is the next action, not the week. The card
    // stays up and flips to the plain 'advance' copy once a room is rented.
    if (step === 'advance' && homeless) {
      router.push(COACH_HOUSING_ROUTE);
      return;
    }
    if (step === 'paid') {
      haptic.success();
      retire();
      if (homeless) router.push(COACH_HOUSING_ROUTE);
    }
    // 'advance' has no action of its own - the advance button is the action,
    // and pointing at it is the whole job. Tapping the card just folds it
    // until the wage lands and the 'paid' step takes over.
    if (step === 'advance') setAdvanceAcked(true);
  }, [step, router, retire, homeless]);

  if (!step || (step === 'advance' && advanceAcked)) return children ? children(null, null) : null;

  const c = getThemeColors(darkMode);
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [26, 0] });
  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });

  const copy = {
    'find-work': {
      Icon: Briefcase,
      tone: accent.info,
      title: 'Choose your first job',
      body: 'Compare pay and requirements in Work, then apply.',
      cta: 'Find a job',
    },
    pending: {
      Icon: Briefcase,
      tone: accent.info,
      title: 'Application under review',
      // No promise of an instant retry: an entry-tier opening can rotate off the
      // job board the week it rejects you (lib/careers/applicationOdds.ts).
      body: 'Advance a week to hear back. If they say no, you can try again or pick another job.',
      cta: 'View application',
    },
    advance: {
      Icon: CalendarCheck,
      tone: accent.success,
      title: 'Hired. Now live a week',
      body: 'Tap Next week up top. Your wage lands at the end of the week.',
      cta: 'Got it',
    },
    paid: {
      Icon: PartyPopper,
      tone: accent.gold,
      title: 'Your first paid week',
      // The week total includes passive income and bonuses as well as wages.
      body: `Total income this week: ${formatMoney(incomeEarned)}. Check your health and happiness before choosing what to do next.`,
      cta: 'Start playing',
    },
  }[step];

  // D6: when homeless, every step names the room, and the two steps whose CTA
  // has no action of its own ('advance', 'paid') send the player to it.
  const roomLine = homeless ? ` ${cheapestRoomLine('happiness')}` : '';
  if (homeless && step === 'advance') {
    Object.assign(copy, {
      Icon: Home,
      tone: accent.warning,
      title: 'Hired. Now find a place to live',
      body: 'Then tap Next week up top; your wage lands at the end of the week.',
      cta: 'Find a room',
    });
  } else if (homeless && step === 'paid') {
    copy.cta = 'Find a room';
  }

  const { Icon, tone, title, cta } = copy;
  const body = homeless && step === 'advance' ? `${roomLine.trim()} ${copy.body}` : `${copy.body}${roomLine}`;

  const content = (
    <Animated.View style={[!embedded && styles.wrap, { opacity: enter, transform: [{ translateY }] }]}>
      {/* VIS-6: `tone` colours the small badge only. The card rim and the CTA are
          the same on every step - one accent, the brand primary, which is also
          the HUD's Next week fill - instead of blue, then green, then gold. */}
      <View style={[styles.card, { backgroundColor: c.surfaceElevated, borderColor: c.borderStrong }, embedded && styles.embedded]}>
        <View style={styles.row}>
          <View style={[styles.badge, { backgroundColor: tone + '22', borderColor: tone + '55' }]}>
            <Icon size={scale(18)} color={tone} />
          </View>
          <View style={styles.textCol}>
            <Text style={[styles.title, { color: c.text }]}>{title}</Text>
            <Text style={[styles.body, { color: c.textSecondary }]}>{body}</Text>
          </View>
        </View>

        <Animated.View style={{ transform: [{ scale: pulseScale }] }}>
          <TouchableOpacity
            onPress={onAction}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={cta}
            style={[styles.cta, { backgroundColor: actionColors.primary }]}
          >
            <Text style={[styles.ctaText, { color: uiPalette.white }]}>{cta}</Text>
            <ArrowRight size={scale(16)} color={uiPalette.white} />
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Animated.View>
  );
  return children ? children(content, step) : content;
}

const styles = StyleSheet.create({
  // In-flow, not absolute. Pinned to `bottom: 0` it rendered behind the tab
  // bar and was invisible to the player it exists for - found by screenshot,
  // not by reasoning about the layout.
  wrap: {
    marginBottom: responsiveSpacing.md,
  },
  card: {
    borderRadius: scale(16),
    borderWidth: 1,
    padding: responsiveSpacing.md,
    gap: scale(12),
    // Lifts it off the screen behind without a coloured stripe (Hard Rule #7).
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: scale(18),
    shadowOffset: { width: 0, height: scale(8) },
    elevation: 8,
  },
  embedded: { padding: 0, borderWidth: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: scale(12) },
  badge: {
    width: scale(38),
    height: scale(38),
    borderRadius: scale(19),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1, gap: scale(3) },
  title: { fontSize: fontScale(15), fontWeight: '700' },
  body: { fontSize: fontScale(13), lineHeight: fontScale(18) },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(8),
    minHeight: 44,
    paddingVertical: scale(11),
    borderRadius: scale(12),
  },
  ctaText: { color: uiPalette.white, fontSize: fontScale(15), fontWeight: '700' },
});
