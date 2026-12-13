import { colors, duration, elevationStyle, typography, uiPalette, withAlpha } from '@/lib/config/theme';
import { playStreakBonusPercent } from '@/lib/economy/playStreak';
import React, { useEffect, useRef } from 'react';
import { Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Animated,
  Dimensions } from 'react-native';
import { MS_PER_DAY } from '@/lib/config/gameConstants';
import {
  Home,
  TrendingUp,
  Clock,
  ChevronRight,
  Heart,
  DollarSign,
  Mail,
  BookOpen,
  CalendarClock,
} from 'lucide-react-native';
import Button from '@/components/ui/Button';
import type { RecommendedGoal } from '@/lib/goals/types';
import { useGameState } from '@/contexts/GameContext';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { safeSettings } from "@/utils/safeGameState";
import { scale, responsivePadding, responsiveBorderRadius, responsiveFontSize, responsiveSpacing } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { computeWelcomeBackBonus } from '@/utils/welcomeBackBonus';
import { primaryGoal } from '@/lib/goals';
import { upcomingEvents } from '@/lib/anticipation';
import { modalEventCount } from '@/lib/events/routing';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { track } from '@/lib/analytics';
import { useRouter } from 'expo-router';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const { width: _screenWidth } = Dimensions.get('window');

/**
 * The goal row's second line. A goal whose measure is already at or past its
 * target ("$13M / $10M" on a ladder that has not moved on yet) reads as
 * reached rather than as a fraction over one. Presentation only: the goal
 * engine decides which goal this is and nothing here is stored.
 */
export function goalProgressText(goal: Pick<RecommendedGoal, 'current' | 'target' | 'progress' | 'progressLabel'>): string {
  const reached = goal.progress >= 1 || (Number.isFinite(goal.current) && goal.target > 0 && goal.current >= goal.target);
  return reached ? 'Target reached' : goal.progressLabel;
}

interface WelcomeBackPopupProps {
  visible: boolean;
  onClose: () => void;
}


/** Close-animation fallback: comfortably longer than the 200ms exit. */
const CLOSE_FALLBACK_MS = 450;
export default function WelcomeBackPopup({ visible, onClose }: WelcomeBackPopupProps) {
  const { gameState } = useGameState();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const nextGoal = primaryGoal(gameState);
  const settings = safeSettings(gameState); // R3-D: defensive - see utils/safeGameState.ts
  const isDarkMode = settings.darkMode;

  // Calculate time away
  const lastLogin = gameState.lastLogin || Date.now();
  const daysAway = Math.floor((Date.now() - lastLogin) / MS_PER_DAY);
  const weeksAway = Math.floor(daysAway / 7);
  const hoursAway = Math.floor((Date.now() - lastLogin) / (1000 * 60 * 60));

  // Top of the return funnel: record that the summary actually PRESENTED (it
  // can lose the interruption slot and never show), carrying the absence
  // length. Once per popup appearance, not per render.
  const trackedRef = useRef(false);
  const closingRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      trackedRef.current = false;
      closingRef.current = false;
      return;
    }
    if (trackedRef.current) return;
    trackedRef.current = true;
    track('return_summary_viewed', { daysAway });
  }, [visible, daysAway]);

  // Animations
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        scaleAnim.setValue(1);
        fadeAnim.setValue(1);
        slideAnim.setValue(0);
        glowAnim.setValue(0);
        pulseAnim.setValue(1);
        return;
      }
      // Reset animations
      scaleAnim.setValue(0.9);
      fadeAnim.setValue(0);
      slideAnim.setValue(50);
      glowAnim.setValue(0);
      pulseAnim.setValue(1);

      // Entrance animations
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: duration.base,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, reducedMotion]);


  const close = (afterClose?: () => void) => {
    if (closingRef.current) return;
    closingRef.current = true;
    // Exactly once, whichever arrives first: the animation's end callback or
    // the fallback timer. The latch above swallows every later tap and the
    // Android back gesture, so if the native-driver callback were ever dropped
    // the only way out of this full-screen Modal would be gone.
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onClose();
      afterClose?.();
    };
    if (reducedMotion) { finish(); return; }
    setTimeout(finish, CLOSE_FALLBACK_MS);
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: duration.fast,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: duration.fast,
        useNativeDriver: true,
      }),
    ]).start(() => {
      finish();
    });
  };
  const handleClose = () => close();
  const continueGoal = () => close(() => {
    if (!nextGoal) return;
    track('goal_tapped', { goalId: nextGoal.id, surface: 'return_summary' });
    router.push((nextGoal.route.includes('segment=')
      ? `${nextGoal.route}&ts=${Date.now()}` : nextGoal.route) as never);
  });

  const getTimeAwayText = () => {
    if (daysAway === 0) {
      if (hoursAway < 1) return 'Just now';
      if (hoursAway === 1) return '1 hour ago';
      return `${hoursAway} hours ago`;
    }
    if (daysAway === 1) return 'Yesterday';
    if (daysAway < 7) return `${daysAway} days ago`;
    if (weeksAway === 1) return '1 week ago';
    if (weeksAway < 4) return `${weeksAway} weeks ago`;
    const monthsAway = Math.floor(weeksAway / 4);
    if (monthsAway === 1) return '1 month ago';
    return `${monthsAway} months ago`;
  };

  const getWelcomeMessage = () => 'Welcome back';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: fadeAnim,
              transform: [
                { scale: scaleAnim },
                { translateY: slideAnim }
              ],
            },
          ]}
        >
          <View style={[styles.content, { backgroundColor: isDarkMode ? uiPalette.surface : uiPalette.white }]}>
            {/* ── The scroll surface ───────────────────────────────────────
                Everything from the home crest down to the "what's waiting"
                rows scrolls; the Continue button stays pinned below it.

                The body here is VARIABLE height - the info block renders
                between one and six rows depending on streak, pending events,
                an unresolved cliffhanger and a neglected partner - on top of a
                fixed crest, title, and two stat cards. A returning player who
                triggers most of those pushes the column past the screen, and
                Continue is the ONLY way out of this popup: it has no close X
                and no backdrop tap, and `onRequestClose` is Android's hardware
                back button alone. Off the bottom of the screen means stuck.

                `flexShrink: 1`, not `flex: 1` - see the note in
                `WeddingPopup`/`ApplyCardModal`: grow-with-no-shrink lets a tall
                pinned footer collapse the scroller to zero height, which is the
                same bug wearing a different hat. */}
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={true}
              bounces={false}
            >
              {/* Header with animated home icon */}
              <View style={styles.header}>
                <Animated.View
                  style={[
                    styles.iconContainer,
                    {
                      transform: [{ scale: pulseAnim }],
                    },
                  ]}
                >
                  {/* A quiet neutral disc: the one accent fill on this sheet
                      is the Continue button. */}
                  <View style={styles.iconGradient}>
                    <Home size={scale(24)} color={isDarkMode ? uiPalette.white : uiPalette.surface} strokeWidth={2.5} />
                  </View>
                </Animated.View>
              </View>

              {/* Title */}
              <View style={styles.titleContainer}>
                <Text style={[styles.title, isDarkMode && styles.titleDark]}>
                  {getWelcomeMessage()}
                </Text>
                <View style={styles.timeAwayContainer}>
                  <Clock size={scale(16)} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
                  <Text style={[styles.timeAway, isDarkMode && styles.timeAwayDark]}>
                    Last played: {getTimeAwayText()}
                  </Text>
                </View>
              </View>

              {/* Stats Preview */}
              <View style={styles.statsContainer}>
                <View style={[styles.statCard, isDarkMode && styles.statCardDark]}>
                  <View style={styles.statIconContainer}>
                    <DollarSign size={scale(20)} color="#10B981" />
                  </View>
                  <View style={styles.statContent}>
                    <Text style={[styles.statLabel, isDarkMode && styles.statLabelDark]}>
                      Net worth
                    </Text>
                    <Text style={[styles.statValue, isDarkMode && styles.statValueDark]}>
                      {/* The canonical net-worth calculator, not cash+savings:
                          the popup used to understate for anyone holding
                          property, stocks, crypto or a company - on the one
                          screen summarising their life. Same source as the
                          home dashboard, so the two cannot disagree. */}
                      {formatMoney(calculateNetWorth(gameState))}
                    </Text>
                  </View>
                </View>

                <View style={[styles.statCard, isDarkMode && styles.statCardDark]}>
                  <View style={styles.statIconContainer}>
                    <Heart size={scale(20)} color="#EF4444" />
                  </View>
                  <View style={styles.statContent}>
                    <Text style={[styles.statLabel, isDarkMode && styles.statLabelDark]}>
                      Life progress
                    </Text>
                    <Text style={[styles.statValue, isDarkMode && styles.statValueDark]}>
                      {formatLifeWeek(gameState.weeksLived || 0, gameState.lifeStartWeek)} · Age {Math.floor(gameState.date?.age ?? 0)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* ENGAGEMENT: Scaled Welcome Back Bonus + "what's waiting" preview.
                  Surfacing pending events / cliffhanger / partner status creates a
                  forward narrative hook ("I want to see what happens") rather than
                  just a stats snapshot ("here's what you had"). */}
              <View style={styles.infoContainer}>
                {(() => {
                  // Calculate welcome bonus based on player income level. Uses the
                  // shared helper so the displayed amount is exactly what the
                  // caller grants on close.
                  const welcomeBonus = computeWelcomeBackBonus(gameState, daysAway);
                  const streakCount = gameState.playStreak?.count || 0;
                  // The same count as Home's Decisions row and the pill (HOME-4): letters
                  // routed to DeepMail are not decisions waiting here.
                  const pendingEventsCount = modalEventCount(gameState);
                  const hasCliffhanger = !!gameState.pendingCliffhanger;
                  // What's COMING, from the same anticipation engine as the
                  // home dashboard's Week Ahead card. The game does not
                  // simulate while closed, so the honest return summary is not
                  // a fabricated delta - it is where you stand plus what is
                  // already scheduled to land. Two rows: enough to create a
                  // reason to press Next Week, not enough to push the Continue
                  // button off-screen.
                  const coming = upcomingEvents(gameState, { limit: 2 });
                  // The same derived recommendation the home screen shows, so the
                  // return screen and the dashboard cannot tell the player two
                  // different things. Pure and cheap; nothing is stored or paid.
                  const neglectedPartner = (gameState.relationships || []).find(
                    (r: any) =>
                      (r?.type === 'partner' || r?.type === 'spouse') &&
                      typeof r?.relationshipScore === 'number' &&
                      r.relationshipScore <= 40
                  );
                  return (
                    <>
                      <View style={styles.infoRow}>
                        <View style={styles.infoIcon}>
                          <DollarSign size={scale(18)} color="#10B981" />
                        </View>
                        <Text style={[styles.infoText, isDarkMode && styles.infoTextDark]}>
                          Welcome back bonus: +{formatMoney(welcomeBonus)}
                        </Text>
                      </View>
                      {streakCount > 1 && (
                        <View style={styles.infoRow}>
                          <View style={styles.infoIcon}>
                            <TrendingUp size={scale(18)} color="#F59E0B" />
                          </View>
                          <Text style={[styles.infoText, isDarkMode && styles.infoTextDark]}>
                            {/* Consecutive DAYS played (lib/economy/playStreak.ts). */}
                            Play streak: {streakCount} days in a row (+{playStreakBonusPercent(streakCount)}% income)
                          </Text>
                        </View>
                      )}
                      {coming.map((u) => (
                        <View style={styles.infoRow} key={u.id}>
                          <View style={styles.infoIcon}>
                            <CalendarClock size={scale(18)} color="#0EA5E9" />
                          </View>
                          <Text
                            style={[styles.infoText, isDarkMode && styles.infoTextDark]}
                            numberOfLines={2}
                          >
                            {u.weeksAway <= 0
                              ? `This week: ${u.title}`
                              : u.weeksAway === 1
                                ? `Next week: ${u.title}`
                                : `In ${u.weeksAway} weeks: ${u.title}`}
                          </Text>
                        </View>
                      ))}
                      {pendingEventsCount > 0 && (
                        <View style={styles.infoRow}>
                          <View style={styles.infoIcon}>
                            <Mail size={scale(18)} color="#3B82F6" />
                          </View>
                          <Text style={[styles.infoText, isDarkMode && styles.infoTextDark]}>
                            {pendingEventsCount === 1
                              ? '1 event is waiting for your decision'
                              : `${pendingEventsCount} events are waiting for your decision`}
                          </Text>
                        </View>
                      )}
                      {hasCliffhanger && (
                        <View style={styles.infoRow}>
                          <View style={styles.infoIcon}>
                            <BookOpen size={scale(18)} color="#A855F7" />
                          </View>
                          <Text style={[styles.infoText, isDarkMode && styles.infoTextDark]} numberOfLines={2}>
                            Story unresolved: {gameState.pendingCliffhanger?.teaser || 'something happened while you were away.'}
                          </Text>
                        </View>
                      )}
                      {neglectedPartner && (
                        <View style={styles.infoRow}>
                          <View style={styles.infoIcon}>
                            <Heart size={scale(18)} color="#EF4444" />
                          </View>
                          <Text style={[styles.infoText, isDarkMode && styles.infoTextDark]}>
                            {neglectedPartner.name || 'Your partner'} has been missing you.
                          </Text>
                        </View>
                      )}
                    </>
                  );
                })()}
              </View>

              {/* The one FORWARD-looking line on a screen that is otherwise a
                  report of the past: the same derived recommendation the home
                  screen shows, so the two cannot disagree. A secondary row,
                  not the button: a returning player must be able to just
                  continue without being taken anywhere (Stage 10, P1-2). */}
              {nextGoal ? (
                <Pressable
                  onPress={continueGoal}
                  accessibilityRole="button"
                  accessibilityLabel={`Next goal: ${nextGoal.title}. ${goalProgressText(nextGoal)}`}
                  accessibilityHint="Closes the summary and opens this goal"
                  style={({ pressed }) => [
                    styles.goalRow,
                    isDarkMode && styles.goalRowDark,
                    pressed && { opacity: 0.86 },
                  ]}
                >
                  <View style={styles.goalCopy}>
                    <Text style={[styles.statLabel, isDarkMode && styles.statLabelDark]}>Next goal</Text>
                    <Text style={[styles.goalTitle, isDarkMode && styles.statValueDark]} numberOfLines={2}>
                      {nextGoal.title}
                    </Text>
                    <Text style={[styles.statLabel, isDarkMode && styles.statLabelDark]} numberOfLines={1}>
                      {goalProgressText(nextGoal)}
                    </Text>
                  </View>
                  <ChevronRight size={scale(18)} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
                </Pressable>
              ) : null}
            </ScrollView>

            {/* The one primary, pinned OUTSIDE the scroller: it is the
                plain way out of this popup and must never scroll away. */}
            <Button
              label="Continue"
              onPress={handleClose}
              size="lg"
              fullWidth
              accessibilityHint="Closes the summary"
              testID="welcome-back-continue"
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.7),
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsivePadding.horizontal,
  },
  container: {
    width: '100%',
    maxWidth: scale(420),
    position: 'relative',
    // The bound the scroll area shrinks within. Without something bounded
    // above it `flexShrink` is a no-op and the card just grows off-screen
    // again. '100%' is the overlay's height minus its padding.
    maxHeight: '100%',
  },
  content: {
    borderRadius: responsiveBorderRadius.xl,
    padding: responsiveSpacing.xl,
    // `stretch` rather than `center` so the ScrollView spans the card width;
    // the children that wanted centring get it from `scrollContent`.
    alignItems: 'stretch',
    flexShrink: 1,
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.1),
    ...elevationStyle('e3'),
  },
  scrollArea: {
    flexShrink: 1,
  },
  scrollContent: {
    alignItems: 'stretch',
  },
  header: {
    alignItems: 'flex-start',
    marginBottom: responsiveSpacing.lg,
  },
  iconContainer: {
    position: 'relative',
    width: scale(48),
    height: scale(48),
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconGradient: {
    width: scale(48),
    height: scale(48),
    borderRadius: scale(24),
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleContainer: {
    alignItems: 'flex-start',
    marginBottom: responsiveSpacing.xl,
  },
  title: {
    fontSize: responsiveFontSize['2xl'],
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
    textAlign: 'left',
    marginBottom: responsiveSpacing.sm,
  },
  titleDark: {
    color: uiPalette.white,
  },
  timeAwayContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  timeAway: {
    fontSize: responsiveFontSize.sm,
    color: uiPalette.lightMuted,
    textAlign: 'left',
    fontWeight: '500',
  },
  timeAwayDark: {
    color: uiPalette.muted,
  },
  statsContainer: {
    width: '100%',
    gap: responsiveSpacing.md,
    marginBottom: responsiveSpacing.lg,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    backgroundColor: withAlpha(colors.palette.info, 0.05),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.1),
  },
  statCardDark: {
    backgroundColor: withAlpha(colors.palette.info, 0.1),
    borderColor: withAlpha(colors.palette.white, 0.2),
  },
  statIconContainer: {
    width: scale(44),
    height: scale(44),
    borderRadius: scale(22),
    // Neutral slate chip - reads correctly behind any icon color (the previous
    // fixed green tint clashed with the red Heart in the Life Progress card).
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: responsiveSpacing.md,
  },
  statContent: {
    flex: 1,
  },
  // Body ladder size (14): the old 10 pt labels read at about 9 pt on a phone.
  statLabel: {
    fontSize: responsiveFontSize.base,
    color: uiPalette.lightMuted,
    fontWeight: '500',
    marginBottom: scale(2),
  },
  statLabelDark: {
    color: uiPalette.muted,
  },
  statValue: {
    fontSize: responsiveFontSize.lg,
    color: uiPalette.surface,
    fontWeight: typography.weight.bold,
  },
  statValueDark: {
    color: uiPalette.white,
  },
  infoContainer: {
    width: '100%',
    marginBottom: responsiveSpacing.xl,
    gap: responsiveSpacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.sm,
  },
  infoIcon: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    // Neutral slate chip - reads correctly behind every icon color used in the
    // info rows (green, amber, blue, purple, red) instead of a fixed purple.
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: responsiveSpacing.md,
  },
  infoText: {
    fontSize: responsiveFontSize.base,
    color: uiPalette.lightSecondary,
    flex: 1,
    fontWeight: '500',
  },
  infoTextDark: {
    color: uiPalette.secondary,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.md,
    minHeight: scale(44),
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.lg,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.black, 0.08),
  },
  goalRowDark: {
    borderColor: withAlpha(colors.palette.white, 0.12),
  },
  goalCopy: {
    flex: 1,
    minWidth: 0,
    gap: scale(2),
  },
  goalTitle: {
    fontSize: responsiveFontSize.base,
    color: uiPalette.surface,
    fontWeight: typography.weight.bold,
  },
});


