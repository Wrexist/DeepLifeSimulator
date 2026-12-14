import { accent, colors, uiPalette, duration } from '@/lib/config/theme';
/**
 * SwipeScreen - main browse surface for Spark.
 *
 * Card stack of dating profiles. Player swipes left to pass, right to like,
 * up to super-like. The next profile peeks behind the top card (SPARK_DECK).
 * The action row mirrors those THREE gestures and nothing else - Like is the
 * one filled, branded primary; rewind and boost are a small `plain` row under
 * it, because they are occasional purchases rather than swipe moves.
 *
 * Uses React Native's PanResponder rather than a 3rd-party gesture handler
 * to stay dep-free and consistent with the rest of this codebase.
 */
import { cue } from '@/utils/cue';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Heart, Rewind, Star, X, Zap } from 'lucide-react-native';
import Button from '@/components/ui/Button';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useToast } from '@/contexts/ToastContext';

import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import {
  swipeOnProfile,
  rewindLastSwipe,
  dismissCatfishSuspicion,
  REWIND_GEM_COST,
} from '@/contexts/game/actions/SparkActions';
import { swipesRemaining, superLikesRemaining, isCatfish, sparkDeckGenderFilter, sparkLifeSeed } from '@/lib/dating/sparkLogic';
import { DATING_PROFILES, type DatingProfile } from '@/lib/dating/datingProfiles';
import ProfileCard from '../components/ProfileCard';
import EmptyState from '../components/EmptyState';
import { SPARK_ACTION, SPARK_COLORS, SPARK_DECK, SPARK_MOTION } from '../styles/sparkTheme';
import { sparkHaptics } from '../utils/sparkHaptics';
import { useTimerManager } from '@/hooks/useTimerManager';
import { gameAlert } from '@/utils/gameAlert';
import { PRESSED_OPACITY } from '@/lib/config/motion';


const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const SUPER_THRESHOLD = -SCREEN_HEIGHT * 0.15;

/** Where a drag would land if released now (the like / pass / super lines). */
export type SwipeZone = 'none' | 'like' | 'pass' | 'super';

/** The zone for a drag of (dx, dy). Super only while a super-like is left. Exported for tests. */
export function swipeZone(dx: number, dy: number, superAvailable: boolean): SwipeZone {
  if (superAvailable && dy < SUPER_THRESHOLD) return 'super';
  if (dx > SWIPE_THRESHOLD) return 'like';
  if (dx < -SWIPE_THRESHOLD) return 'pass';
  return 'none';
}

/**
 * react-native-gesture-handler, loaded lazily (a native module: CLAUDE.md
 * §4.6, never at module top level). Its legacy `PanGestureHandler` feeds an
 * `Animated.event` on the native driver, so the card follows the finger off
 * the JS thread (IM1-09b). When the module cannot load (jest, a broken
 * build), the deck falls back to the old PanResponder drag, which works the
 * same, only on the JS thread.
 */
interface PanHandlerEvent {
  nativeEvent: {
    state: number;
    translationX: number;
    translationY: number;
    velocityX: number;
    velocityY: number;
  };
}
interface GestureHandlerModule {
  PanGestureHandler: React.ComponentType<{
    onGestureEvent: unknown;
    onHandlerStateChange: (event: PanHandlerEvent) => void;
    activeOffsetX?: number[];
    activeOffsetY?: number[];
    children: React.ReactNode;
  }>;
  State: { ACTIVE: number; END: number; CANCELLED: number; FAILED: number };
}
let gestureHandlerCache: GestureHandlerModule | null | undefined;
function gestureHandler(): GestureHandlerModule | null {
  if (gestureHandlerCache !== undefined) return gestureHandlerCache;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-gesture-handler') as Partial<GestureHandlerModule> | undefined;
    gestureHandlerCache = mod?.PanGestureHandler && mod?.State ? (mod as GestureHandlerModule) : null;
  } catch {
    gestureHandlerCache = null;
  }
  return gestureHandlerCache;
}
/** Test seam: forget the cached module. */
export function __resetSwipeGestureHandlerForTests(): void {
  gestureHandlerCache = undefined;
}

interface SwipeScreenProps {
  onMatch: (matchId: string, profile: DatingProfile) => void;
  onOpenBoost: () => void;
  onOpenPremium: () => void;
}

export default function SwipeScreen({ onMatch, onOpenBoost, onOpenPremium }: SwipeScreenProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { theme, isDark } = useTheme();
  const { showInfo } = useToast();
  // Auto-cleaned timers so the post-match callback can't fire after unmount.
  const timers = useTimerManager();
  const reduced = useReducedMotion();

  // Catfish suspicion - the seed MUST match the one `swipeOnProfile` uses
  // (contexts/game/actions/SparkActions.ts), otherwise the warning chip would
  // contradict the swipe result. A profile the player has deliberately proceeded
  // on (recorded in `dismissedCatfishIds`) no longer shows the chip.
  const catfishSeed = sparkLifeSeed(gameState, 'initial');
  const dismissedCatfish = useMemo(
    () => new Set(gameState.sparkApp?.dismissedCatfishIds ?? []),
    [gameState.sparkApp?.dismissedCatfishIds],
  );
  const showCatfishWarning = (p: DatingProfile): boolean =>
    isCatfish(p, catfishSeed) && !dismissedCatfish.has(p.id);

  // The gender the player is seeking, or null for everyone (bisexual, or a
  // save from before the field existed) - see sparkDeckGenderFilter.
  const genderFilter = sparkDeckGenderFilter(gameState.userProfile);

  // Filter out already-swiped, reported, or promoted profiles, and profiles
  // whose gender doesn't match the player's orientation.
  const queue: DatingProfile[] = useMemo(() => {
    const sp = gameState.sparkApp;
    const byGender = (p: DatingProfile) => genderFilter == null || p.gender === genderFilter;
    if (!sp) return DATING_PROFILES.filter(byGender);
    // Legacy saves can have sparkApp without these arrays - guard each one.
    const swipedIds = new Set((sp.swipes ?? []).map((s: any) => s.profileId));
    const matchedIds = new Set((sp.matches ?? []).map((m: any) => m.profileId));
    const reportedIds = new Set(sp.reportedIds ?? []);
    return DATING_PROFILES.filter(
      (p) => byGender(p) && !swipedIds.has(p.id) && !matchedIds.has(p.id) && !reportedIds.has(p.id),
    );
  }, [gameState.sparkApp, genderFilter]);

  const [cursor, setCursor] = useState(0);
  const top = queue[cursor];
  const next = queue[cursor + 1];

  const remaining = swipesRemaining(gameState);
  const remainingSuper = superLikesRemaining(gameState);
  const hasBoost = !!gameState.sparkApp?.boost?.active;

  // Pan state for the top card.
  const pan = useRef(new Animated.ValueXY()).current;
  // Behind-card promotion (0 = rest behind, 1 = full front). Driven in parallel
  // with the top card's fly-off so the next card rises into place instead of
  // teleporting when the deck advances.
  const promote = useRef(new Animated.Value(0)).current;
  // Rotation follows the drag to at most SPARK_DECK.maxRotateDeg; Reduce
  // Motion drops it (the card still translates with the finger).
  const cardRotate = pan.x.interpolate({
    inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
    outputRange: [`-${SPARK_DECK.maxRotateDeg}deg`, '0deg', `${SPARK_DECK.maxRotateDeg}deg`],
    extrapolate: 'clamp',
  });
  const likeOpacity = pan.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const nopeOpacity = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const superOpacity = pan.y.interpolate({ inputRange: [SUPER_THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  // Behind card's transform interpolates from its peek pose (0) to full front (1).
  const promoteScale = promote.interpolate({ inputRange: [0, 1], outputRange: [SPARK_DECK.peekScale, 1] });
  const promoteTranslateY = promote.interpolate({ inputRange: [0, 1], outputRange: [scale(SPARK_DECK.peekOffset), 0] });

  const finishSwipe = useCallback(
    (direction: 'left' | 'right' | 'super', profile: DatingProfile) => {
      const result = swipeOnProfile(setGameState, gameState, profile.id, direction);
      if (result.success) {
        sparkHaptics.swipe();
        // 1d: liking / super-liking a suspected catfish means the player chose to
        // proceed despite the warning. Record that choice so the chip won't
        // re-surface for this profile (e.g. if a rewind brings it back).
        if (result.catfishSuspected && direction !== 'left') {
          dismissCatfishSuspicion(setGameState, profile.id);
        }
        if (result.matched) {
          cue('match'); // success haptic + sound (S3 A1)
          // 1b: the swipe result carries the catfish signal - surface it so the
          // player learns of the risk at the moment they match.
          if (result.catfishSuspected) {
            showInfo('This match seems suspicious - be cautious about sending money or sharing personal details.');
          }
          // P1-5: open the exact match the action just created (its id is returned),
          // instead of guessing the last entry from stale closure state.
          const matchId = result.matchId;
          if (matchId) {
            timers.setTimeout(() => onMatch(matchId, profile), 200);
          }
        }
        saveGame?.();
      } else {
        sparkHaptics.error();
      }
      // Do NOT advance the cursor: the `queue` memo already drops swiped ids, so
      // a successful swipe removes this profile and queue[cursor] becomes the
      // next one. Incrementing here as well skipped every other profile. On a
      // rejected swipe (out of swipes), nothing changes and the card snaps back.
      pan.setValue({ x: 0, y: 0 });
      // Re-seat the now-revealed behind card at its rest pose instantly (the old
      // top card's promotion has already played out during the fly-off).
      promote.setValue(0);
    },
    [setGameState, gameState, onMatch, saveGame, pan, promote, showInfo],
  );

  const animateOff = useCallback(
    (
      direction: 'left' | 'right' | 'super',
      profile: DatingProfile,
      velocity?: { vx: number; vy: number },
    ) => {
      const target =
        direction === 'left'
          ? { x: -SCREEN_WIDTH * 1.5, y: 0 }
          : direction === 'right'
            ? { x: SCREEN_WIDTH * 1.5, y: 0 }
            : { x: 0, y: -SCREEN_HEIGHT * 1.5 };
      if (reduced) {
        // Reduced motion: no fling, no promote tween - commit instantly.
        promote.setValue(1);
        finishSwipe(direction, profile);
        return;
      }
      // Promote the behind card in parallel with the fly-off - a separate node
      // from pan, so it can run on the native driver. Never gates finishSwipe.
      Animated.timing(promote, {
        toValue: 1,
        duration: SPARK_MOTION.cardSnap,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      // Fling carries the release velocity so fast throws fly faster. PanResponder
      // velocity is px/ms; Animated.spring integrates in seconds, so convert to px/s.
      Animated.spring(pan, {
        toValue: target,
        velocity: velocity
          ? { x: velocity.vx * 1000, y: velocity.vy * 1000 }
          : { x: 0, y: 0 },
        overshootClamping: true,
        restDisplacementThreshold: 10,
        restSpeedThreshold: 10,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) finishSwipe(direction, profile);
      });
    },
    [pan, promote, finishSwipe, reduced],
  );

  // IM1-09a: a tick when the drag crosses the like / pass / super line, once
  // per crossing (and again on crossing back), so the finger knows "release
  // now and it counts". Read from the gesture, never from the card.
  const zoneRef = useRef<SwipeZone>('none');
  const trackZone = useCallback(
    (dx: number, dy: number) => {
      const zone = swipeZone(dx, dy, remainingSuper > 0);
      if (zone === zoneRef.current) return;
      zoneRef.current = zone;
      cue('select', { key: `spark-line:${zone}` });
    },
    [remainingSuper],
  );

  const release = useCallback(
    (gesture: { dx: number; dy: number; vx: number; vy: number }) => {
      zoneRef.current = 'none';
      if (!top) return;
      const throwVelocity = { vx: gesture.vx, vy: gesture.vy };
      if (gesture.dy < SUPER_THRESHOLD && remainingSuper > 0) {
        animateOff('super', top, throwVelocity);
      } else if (gesture.dx > SWIPE_THRESHOLD) {
        animateOff('right', top, throwVelocity);
      } else if (gesture.dx < -SWIPE_THRESHOLD) {
        animateOff('left', top, throwVelocity);
      } else {
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 6 }).start();
        // If this gesture interrupted an in-flight fling, the behind card may
        // be mid-promotion - retarget it back to its rest pose alongside the
        // snap-back (starting a new timing supersedes any running one).
        Animated.timing(promote, {
          toValue: 0,
          duration: reduced ? 0 : duration.fast,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    },
    [pan, promote, top, animateOff, remainingSuper, reduced],
  );

  const gh = gestureHandler();

  // Native path (IM1-09b): translation drives the card on the native driver;
  // the listener only reads the numbers for the line tick.
  const onGestureEvent = useMemo(
    () =>
      Animated.event([{ nativeEvent: { translationX: pan.x, translationY: pan.y } }], {
        useNativeDriver: true,
        listener: (event: { nativeEvent?: { translationX?: number; translationY?: number } }) => {
          trackZone(event.nativeEvent?.translationX ?? 0, event.nativeEvent?.translationY ?? 0);
        },
      }),
    [pan, trackZone],
  );
  // Only a gesture that went ACTIVE (moved past the offsets) may release. A
  // plain touch goes BEGAN -> FAILED; treating that as a release sprang the
  // card back to 0 and cancelled an in-flight fling, so a like or pass that
  // was already thrown was silently never committed. END is only ever reached
  // from ACTIVE; CANCELLED can come from BEGAN, so it snaps back only after
  // an ACTIVE was seen.
  const panActiveRef = useRef(false);
  const onHandlerStateChange = useCallback(
    (event: PanHandlerEvent) => {
      if (!gh) return;
      const { state, translationX, translationY, velocityX, velocityY } = event.nativeEvent;
      if (state === gh.State.ACTIVE) {
        panActiveRef.current = true;
        return;
      }
      if (state === gh.State.END) {
        panActiveRef.current = false;
        // RNGH velocity is px/s; `release` takes PanResponder's px/ms.
        release({ dx: translationX, dy: translationY, vx: velocityX / 1000, vy: velocityY / 1000 });
      } else if (state === gh.State.CANCELLED) {
        const wasActive = panActiveRef.current;
        panActiveRef.current = false;
        if (wasActive) release({ dx: 0, dy: 0, vx: 0, vy: 0 });
      } else if (state === gh.State.FAILED) {
        panActiveRef.current = false; // a touch that never moved: nothing to undo.
      }
    },
    [gh, release],
  );

  // Fallback path: the same drag on the JS thread.
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6,
        // PanResponder events never reach the native driver; this is the
        // fallback when gesture-handler is unavailable.
        onPanResponderMove: (_evt, gesture) => {
          pan.setValue({ x: gesture.dx, y: gesture.dy });
          trackZone(gesture.dx, gesture.dy);
        },
        onPanResponderRelease: (_evt, gesture) => release(gesture),
        onPanResponderTerminate: () => release({ dx: 0, dy: 0, vx: 0, vy: 0 }),
      }),
    [pan, trackZone, release],
  );

  const handleButton = useCallback(
    (direction: 'left' | 'right' | 'super') => {
      if (!top) return;
      if (direction === 'super' && remainingSuper <= 0) {
        sparkHaptics.error();
        return;
      }
      // Pass/Like also cost a daily swipe - block them (not just Super-like)
      // when the player is out, instead of animating the card away for nothing.
      if (direction !== 'super' && remaining <= 0) {
        sparkHaptics.error();
        return;
      }
      sparkHaptics.tap();
      animateOff(direction, top);
    },
    [top, remaining, remainingSuper, animateOff],
  );

  const doRewind = useCallback(() => {
    const r = rewindLastSwipe(setGameState, gameState);
    if (r.success) {
      sparkHaptics.tap();
      setCursor((c) => Math.max(0, c - 1));
      saveGame?.();
    } else {
      sparkHaptics.error();
      showInfo(r.message);
    }
  }, [setGameState, gameState, saveGame, showInfo]);

  const handleRewind = useCallback(() => {
    // Free tier pays 20 gems - confirm before charging (Boost gets a whole
    // confirming modal; a one-tap silent gem drain here was the outlier).
    const isPremium = gameState.sparkApp?.premium?.perks?.rewindLastSwipe ?? false;
    if (isPremium) {
      doRewind();
      return;
    }
    gameAlert('Rewind last swipe', `Undo your last swipe for ${REWIND_GEM_COST} gems?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: `Rewind (${REWIND_GEM_COST} gems)`, onPress: doRewind },
    ]);
  }, [gameState, doRewind]);

  if (!top) {
    return (
      <View style={styles.empty}>
        <EmptyState
          observation={remaining <= 0 ? 'Out of swipes this week.' : 'No more profiles right now.'}
          nudge={remaining <= 0 ? 'Upgrade to Plus for unlimited swipes.' : 'Check back after the week advances.'}
        >
          {remaining <= 0 ? (
            <Pressable style={({ pressed }) => [pressed && { opacity: PRESSED_OPACITY }]} onPress={onOpenPremium} accessibilityRole="button" accessibilityLabel="Open Premium">
              <Text style={[styles.cta, { color: SPARK_COLORS.accent }]}>Get Spark Plus →</Text>
            </Pressable>
          ) : null}
        </EmptyState>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Card stack - next card sits behind, top card receives gestures */}
      <View style={styles.deck}>
        {next ? (
          <Animated.View
            testID="spark-deck-peek"
            pointerEvents="none"
            style={[
              styles.cardSlot,
              { transform: [{ scale: promoteScale }, { translateY: promoteTranslateY }] },
            ]}
          >
            <ProfileCard key={next.id} profile={next} catfishSuspected={showCatfishWarning(next)} />
          </Animated.View>
        ) : null}

        {gh ? (
          <gh.PanGestureHandler
            onGestureEvent={onGestureEvent}
            onHandlerStateChange={onHandlerStateChange}
            activeOffsetX={[-6, 6]}
            activeOffsetY={[-6, 6]}
          >
            <Animated.View
              testID="spark-deck-top"
              style={[
                styles.cardSlot,
                {
                  transform: reduced
                    ? [{ translateX: pan.x }, { translateY: pan.y }]
                    : [{ translateX: pan.x }, { translateY: pan.y }, { rotate: cardRotate }],
                },
              ]}
            >
              <ProfileCard
                key={top.id}
                profile={top}
                catfishSuspected={showCatfishWarning(top)}
                likeOpacity={likeOpacity}
                nopeOpacity={nopeOpacity}
                superOpacity={superOpacity}
              />
            </Animated.View>
          </gh.PanGestureHandler>
        ) : (
          <Animated.View
            testID="spark-deck-top"
            style={[
              styles.cardSlot,
              {
                transform: reduced
                  ? [{ translateX: pan.x }, { translateY: pan.y }]
                  : [{ translateX: pan.x }, { translateY: pan.y }, { rotate: cardRotate }],
              },
            ]}
            {...responder.panHandlers}
          >
            <ProfileCard
              key={top.id}
              profile={top}
              catfishSuspected={showCatfishWarning(top)}
              likeOpacity={likeOpacity}
              nopeOpacity={nopeOpacity}
              superOpacity={superOpacity}
            />
          </Animated.View>
        )}
      </View>

      {/* Status row: the week's allowance, nothing to press. */}
      <View style={styles.statusRow}>
        <Text style={[styles.statusText, { color: theme.textSecondary }]}>
          {remaining === Number.POSITIVE_INFINITY ? '∞ swipes' : `${remaining} ${remaining === 1 ? 'swipe' : 'swipes'} left`}
          {' · '}
          {remainingSuper} super
        </Text>
      </View>

      {/* Action buttons - the three swipe gestures, nothing else. Like is the
          one filled, branded primary. */}
      <View style={styles.actionRow}>
        <ActionBtn
          icon={X}
          color={SPARK_ACTION.pass}
          size={touchTargets.large}
          onPress={() => handleButton('left')}
          label="Pass"
          darkMode={isDark}
        />
        <ActionBtn
          icon={Heart}
          color={SPARK_COLORS.accent}
          size={touchTargets.large}
          onPress={() => handleButton('right')}
          label="Like"
          gradient
          darkMode={isDark}
        />
        <ActionBtn
          icon={Star}
          color={SPARK_ACTION.superLike}
          size={touchTargets.medium}
          onPress={() => handleButton('super')}
          label="Super-like"
          disabled={remainingSuper <= 0}
          darkMode={isDark}
        />
      </View>

      {/* The two occasional spends, quiet, under the action row. Same
          handlers, same gating, same costs as before. */}
      <View style={styles.extrasRow}>
        <Button
          testID="spark-rewind"
          emphasis="plain"
          label="Rewind"
          icon={<Rewind size={fontScale(14)} color={accent.brandText} />}
          onPress={handleRewind}
          accessibilityLabel="Rewind last swipe"
        />
        <Button
          testID="spark-boost"
          emphasis="plain"
          label={hasBoost ? 'Boost active' : 'Boost'}
          icon={<Zap size={fontScale(14)} color={accent.brandText} />}
          onPress={onOpenBoost}
          accessibilityLabel={hasBoost ? 'Boost active. Open boost' : 'Boost your profile'}
        />
      </View>
    </View>
  );
}

function ActionBtn({
  icon: Icon, color, size, onPress, label, disabled, gradient, darkMode,
}: {
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number; fill?: string }>;
  color: string;
  size: number;
  onPress: () => void;
  label: string;
  disabled?: boolean;
  gradient?: boolean;
  darkMode?: boolean;
}) {
  // Primary (Like) is the one flat rose fill - the one branded action. Pass
  // and Super-like are neutral bubbles with a coloured glyph.
  const themeColors = darkMode ? colors.dark : colors.light;
  const body = gradient ? (
    <View
      testID="spark-like-primary"
      style={[styles.btnFill, getPlatformShadows(5, 0.3, 2, 8), { width: size, height: size, borderRadius: size / 2, backgroundColor: SPARK_COLORS.accent }]}
    >
      <Icon size={fontScale(size * 0.4)} color={uiPalette.white} strokeWidth={2.4} fill={uiPalette.white} />
    </View>
  ) : (
    <View
      style={[
        styles.btnFill,
        getPlatformShadows(4, 0.15, 2, 8),
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: themeColors.border,
          backgroundColor: themeColors.surface,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Icon size={fontScale(size * 0.4)} color={disabled ? themeColors.textMuted : color} strokeWidth={2.4} />
    </View>
  );
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      style={({ pressed }) => [pressed && { transform: [{ scale: 0.94 }] }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.md,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
  },
  cta: {
    fontSize: fontScale(14),
    fontWeight: '600',
  },
  deck: {
    flex: 1,
    position: 'relative',
  },
  cardSlot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
  },
  statusText: {
    fontSize: fontScale(12),
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.xl,
    paddingTop: responsiveSpacing.sm,
  },
  extrasRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.lg,
    paddingTop: responsiveSpacing.xs,
  },
  btnFill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
