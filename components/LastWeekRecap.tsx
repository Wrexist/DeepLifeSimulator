import { colors, financeColors, uiPalette, accent, actionColors, withAlpha, typography } from '@/lib/config/theme';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Pressable } from 'react-native';
import { TrendingUp, TrendingDown, Sparkles, Flame, Briefcase, Mail, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { kicker, tier3 } from '@/lib/config/hierarchy';
import { useRouter } from 'expo-router';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { driftDrainLabels, projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';
import { modalEventCount } from '@/lib/events/routing';
import { useTheme } from '@/hooks/useTheme';
import { cue } from '@/utils/cue';
import { scale, fontScale } from '@/utils/scaling';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { currentCareerOf, recapPromotionBadge, type RecapPromotionBadge } from '@/lib/careers/promotionState';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { RECAP_CASH_LABEL, RECAP_NET_WORTH_NOTE } from '@/components/homeMoneyLabels';
import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/**
 * Compact, NON-BLOCKING weekly recap shown on the home dashboard.
 *
 * Weekly event pop-ups were intentionally removed (they interrupted the Next
 * Week flow). This strip restores the sense of progress/reward WITHOUT a modal:
 * after each week it quietly shows the net cash change plus any income, lucky
 * bonus, and streak bonus the tick already computed (gameState.weekResult). It
 * never pops up, never needs a tap, and simply updates in place.
 */
/** A vital drifting this much or more per week is worth a line of its own. */
const DRIFT_WORTH_NAMING = 3;

export type LastWeekRecapVariant = 'full' | 'compact';

/**
 * The compact variant's one line: "+$30 · -5 happiness · -3 health". Money
 * when the wallet moved, then each vital drifting enough to be named on the
 * full card (the same `DRIFT_WORTH_NAMING` bar), so the line never names a
 * number the card under its chevron would not.
 */
export function recapSummaryLine(input: {
  moneyMoved: boolean;
  net: number;
  happinessDrift: number;
  healthDrift: number;
}): string {
  // Two different facts, labelled as such (Stage 5 review S2): the money is
  // what LAST week did to cash; the vitals are the forward drift the full card
  // calls "Each week". Money goes through formatMoney like every other figure.
  const parts: string[] = [];
  if (input.moneyMoved) {
    parts.push(`${input.net >= 0 ? '+' : '-'}${formatMoney(Math.abs(input.net))} cash`);
  }
  const drift: string[] = [];
  if (input.happinessDrift <= -DRIFT_WORTH_NAMING) drift.push(`${input.happinessDrift} happiness`);
  if (input.healthDrift <= -DRIFT_WORTH_NAMING) drift.push(`${input.healthDrift} health`);
  if (drift.length > 0) parts.push(`each week ${drift.join(', ')}`);
  return parts.length > 0 ? parts.join(' · ') : 'A quiet week for your wallet';
}

interface LastWeekRecapProps {
  /**
   * `full` (default): the card. `compact`: Home's zone-3 row - one line and a
   * chevron that expands to the full card underneath (S1 §2, Home target).
   */
  variant?: LastWeekRecapVariant;
}

function LastWeekRecap({ variant = 'full' }: LastWeekRecapProps) {
  const [expanded, setExpanded] = useState(false);
  const { isDark } = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  // The projection is derived inside the selector and flattened to primitives,
  // so the card re-renders only when the ANSWER changes, not on every state
  // mutation (CLAUDE.md §4.1).
  const drift = useGameSelector(
    (s) => {
      const d = projectWeeklyVitalDrift(s);
      return { health: d.health, happiness: d.happiness, causes: driftDrainLabels(d).join(' · ') };
    },
    shallowEqual,
  ) as { health: number; happiness: number; causes: string };
  const data = useGameSelector(
    (s) => ({
      weekResult: s?.weekResult,
      playStreak: s?.playStreak,
      weeksLived: s?.weeksLived,
      // The same count the tab bar's inbox pill uses. Counting ALL pending
      // events included mail-routed letters, so the recap announced a
      // decision the pill (and the modal) would not open.
      pendingEventCount: modalEventCount(s),
      weekSummaryEnabled: s?.settings?.weeklySummaryEnabled !== false,
      // PLAY-2: progress stays at 100 on the top rung, so the badge reads the
      // ladder too - a Fleet Manager (Lv 6/6) was told "Promotion ready" every
      // week while the Work tab said "Top of the ladder".
      promotionBadge: recapPromotionBadge(s?.weekResult?.careerProgressPercent ?? 0, currentCareerOf(s)),
      // Stage 0 task B: the headline here is WALLET cash. When net worth is
      // made of more than wallet cash (savings, holdings, loans), it can move
      // the opposite way in the same week, and the card says so.
      netWorthIsNotJustCash: s ? Math.abs(canonicalNetWorth(s) - (s.stats?.money ?? 0)) >= 1 : false,
    }),
    shallowEqual,
  ) as {
    promotionBadge?: RecapPromotionBadge;
    weekResult?: import('@/contexts/game/types').GameState['weekResult'];
    playStreak?: import('@/contexts/game/types').GameState['playStreak'];
    weeksLived?: number;
    pendingEventCount?: number;
    weekSummaryEnabled?: boolean;
    netWorthIsNotJustCash?: boolean;
  };

  const wr = data?.weekResult;
  const weeksLived = data?.weeksLived ?? 0;
  const lucky = wr?.luckyBonus ?? 0;

  // Juice: a quick pop each new week, plus a celebratory haptic when a Lucky
  // bonus lands. Hooks must run unconditionally, so this sits above the early
  // returns and keys off weeksLived so it only fires once per advanced week.
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const lastWeekRef = useRef<number | null>(null);
  useEffect(() => {
    if (reduced) { scaleAnim.stopAnimation(); scaleAnim.setValue(1); }
    if (!wr || weeksLived < 1 || lastWeekRef.current === weeksLived) return;
    lastWeekRef.current = weeksLived;
    if (reduced) { scaleAnim.setValue(1); return; }
    scaleAnim.setValue(0.96);
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
    if (lucky > 0) cue('success', { key: `lucky:${weeksLived}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeksLived, reduced]);

  // Nothing to show until the player has actually advanced a week with a result.
  // The Settings "Week Summary" switch used to gate the (removed) blocking
  // WeeklyResultSheet; this card is that feature's surviving surface, so the
  // switch now gates it.
  if (!data?.weekSummaryEnabled) return null;
  if (!wr || weeksLived < 1) return null;

  const net = wr.netChange ?? 0;
  const income = wr.incomeEarned ?? 0;
  const expenses = wr.expensesPaid ?? 0;
  const streakBonus = wr.streakBonus ?? 0;
  const streakCount = data?.playStreak?.count ?? 0;
  // `careerProgressPercent` is the career's CUMULATIVE progress toward the
  // next level (the tick stores `activeCareer.progress`), not last week's gain.
  // It used to render as "Career +48%", which reads as a weekly jump; week 8's
  // "+100%" then sat beside a promotion nobody had been told to collect.
  const promotionBadge = data?.promotionBadge ?? 'none';
  const careerProgress = promotionBadge === 'none' ? 0 : Math.round(wr.careerProgressPercent ?? 0);
  const pendingEvents = data?.pendingEventCount ?? 0;

  // Only go silent when there is truly NOTHING to say. Previously any
  // money-flat week returned null - which also swallowed career progress and
  // even the "decisions waiting" badge, making those weeks feel dead.
  // A cliffhanger teaser counts as something to say: it is the "tune in next
  // week" hook, and a money-flat week is exactly when it matters most.
  const moneyMoved = income !== 0 || expenses !== 0 || net !== 0 || lucky !== 0;
  if (!moneyMoved && careerProgress === 0 && pendingEvents === 0 && !wr.cliffhangerTeaser) return null;

  const positive = net >= 0;

  const renderFull = () => {
  // VIS-7: one card, two semantic colours. Money is the standard money green
  // used everywhere else (it was teal here); chips are neutral text, and only
  // a signed number carries green or red.
  const netColor = positive ? (isDark ? financeColors.cash : actionColors.success) : (isDark ? '#FCA5A5' : actionColors.danger);
  const gainColor = isDark ? financeColors.cash : actionColors.success;
  const lossColor = isDark ? '#FCA5A5' : actionColors.danger;
  const chipText = isDark ? uiPalette.secondary : uiPalette.slate;
  const chipIcon = isDark ? uiPalette.muted : uiPalette.lightSecondary;
  const fmt = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
  const subColor = isDark ? withAlpha(uiPalette.line, 0.6) : withAlpha(uiPalette.ink, 0.55);

  return (
    <Animated.View
      style={[
        styles.card,
        isDark ? styles.cardDark : styles.cardLight,
        { transform: [{ scale: scaleAnim }] },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.label, { color: subColor }]}>Last week</Text>
        {moneyMoved ? (
          <View
            style={styles.netCluster}
            accessible
            accessibilityLabel={`${RECAP_CASH_LABEL}: ${positive ? 'up' : 'down'} ${fmt(net)}`}
          >
            <Text style={[styles.netLabel, { color: subColor }]}>{RECAP_CASH_LABEL}</Text>
            {positive ? (
              <TrendingUp size={scale(15)} color={netColor} />
            ) : (
              <TrendingDown size={scale(15)} color={netColor} />
            )}
            <Text style={[styles.netValue, { color: netColor }]}>
              {positive ? '+' : '-'}
              {fmt(net)}
            </Text>
          </View>
        ) : (
          <Text style={[styles.chip, { color: subColor }]}>A quiet week for your wallet</Text>
        )}
      </View>

      {moneyMoved && (
        <Text style={[styles.story, { color: isDark ? uiPalette.line : '#253A3D' }]}>
          {income > 0 ? `${fmt(income)} came in.` : 'No income this week.'}
          {expenses > 0 ? ` ${fmt(expenses)} went to expenses.` : ''}
          {' '}{net === 0 ? 'Your cash held steady.' : `Your cash ${net > 0 ? 'grew' : 'fell'} by ${fmt(net)}.`}
        </Text>
      )}
      {moneyMoved && data?.netWorthIsNotJustCash && (
        <Text style={[styles.scopeNote, { color: subColor }]}>{RECAP_NET_WORTH_NOTE}</Text>
      )}
      <View style={styles.chipRow}>
        {lucky > 0 && (
          <View style={styles.badge}>
            <Sparkles size={scale(11)} color={chipIcon} />
            <Text style={[styles.badgeText, { color: chipText }]}>
              Lucky <Text style={[styles.badgeNumber, { color: gainColor }]}>+{fmt(lucky)}</Text>
            </Text>
          </View>
        )}
        {streakBonus > 0 && streakCount > 1 && (
          <View style={styles.badge}>
            <Flame size={scale(11)} color={chipIcon} />
            <Text style={[styles.badgeText, { color: chipText }]}>
              Play streak: {streakCount} days <Text style={[styles.badgeNumber, { color: gainColor }]}>+{fmt(streakBonus)}</Text>
            </Text>
          </View>
        )}
        {careerProgress > 0 && (
          <Pressable
            style={({ pressed }) => [styles.badge, pressed && { opacity: 0.85 }]}
            onPress={() => router.push('/(tabs)/work')}
            accessibilityRole="button"
            accessibilityLabel={
              promotionBadge === 'ready'
                ? 'Promotion ready, open Work'
                : `Promotion ${careerProgress} percent, open Work`
            }
          >
            <Briefcase size={scale(11)} color={chipIcon} />
            <Text style={[styles.badgeText, { color: chipText }]}>
              {promotionBadge === 'ready' ? 'Promotion ready' : `Promotion ${careerProgress}%`}
            </Text>
          </Pressable>
        )}
        {pendingEvents > 0 && (
          <View style={styles.badge}>
            <Mail size={scale(11)} color={chipIcon} />
            <Text style={[styles.badgeText, { color: chipText }]}>
              {pendingEvents === 1 ? 'A decision is waiting' : `${pendingEvents} decisions waiting`}
            </Text>
          </View>
        )}
      </View>

      {/* Where the vitals are going and why. Measured on a fresh life, the
          three causes below cost ~9 happiness and ~6 health a week and nothing
          named them until the ≤20 tip - by which point the character was four
          weeks from dying with $4,000 in the bank. One line, the causes, and
          the destination where the free offsets live. Program 6. */}
      {(drift.happiness <= -DRIFT_WORTH_NAMING || drift.health <= -DRIFT_WORTH_NAMING) && (
        <Pressable
          style={({ pressed }) => [styles.driftRow, pressed && { opacity: 0.85 }]}
          onPress={() => router.push(`/(tabs)/life?segment=health&ts=${Date.now()}` as never)}
          accessibilityRole="button"
          accessibilityLabel={`Each week: ${drift.happiness} happiness, ${drift.health} health. ${drift.causes}. Opens Health.`}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.driftLine, { color: subColor }]} numberOfLines={1}>
              Each week{' '}
              {drift.happiness <= -DRIFT_WORTH_NAMING && (
                <Text style={[styles.driftValue, { color: lossColor }]}>
                  {drift.happiness} happiness
                </Text>
              )}
              {drift.happiness <= -DRIFT_WORTH_NAMING && drift.health <= -DRIFT_WORTH_NAMING ? ' · ' : ''}
              {drift.health <= -DRIFT_WORTH_NAMING && (
                <Text style={[styles.driftValue, { color: lossColor }]}>
                  {drift.health} health
                </Text>
              )}
            </Text>
            {!!drift.causes && (
              <Text style={[styles.driftCauses, { color: subColor }]} numberOfLines={1}>
                {drift.causes} · free fixes in Health
              </Text>
            )}
          </View>
          <ChevronRight size={scale(14)} color={uiPalette.lightMuted} />
        </Pressable>
      )}

      {/* The cliffhanger teaser - the game's one "tune in next week" beat.
          It used to render only inside WeeklyResultSheet, which is gated
          three ways (meaningful-week check, the weeklySummaryEnabled setting,
          lowest modal priority), so the hook that exists to pull the player
          into the next tap was usually invisible. This strip is the surface
          that is ALWAYS seen after a tick. */}
      {!!wr.cliffhangerTeaser && (
        <Text style={[styles.teaser, { color: subColor }]} numberOfLines={2}>
          {wr.cliffhangerTeaser}
        </Text>
      )}
    </Animated.View>
  );
  };

  if (variant === 'compact') {
    const line = recapSummaryLine({
      moneyMoved,
      net,
      happinessDrift: drift.happiness,
      healthDrift: drift.health,
    });
    return (
      <View>
        <DepthCard padding="none" testID="last-week-recap-compact">
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={({ pressed }) => [styles.compactRow, pressed && { opacity: PRESSED_OPACITY }]}
            accessibilityRole="button"
            accessibilityLabel={`Your week: ${line}`}
            accessibilityHint={expanded ? 'Hides the full week' : 'Shows the full week'}
            accessibilityState={{ expanded }}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.compactKicker}>Your week</Text>
              <Text style={styles.compactLine} numberOfLines={2}>{line}</Text>
            </View>
            {expanded
              ? <ChevronUp size={scale(16)} color={colors.dark.textMuted} />
              : <ChevronDown size={scale(16)} color={colors.dark.textMuted} />}
          </Pressable>
        </DepthCard>
        {expanded ? renderFull() : null}
      </View>
    );
  }
  return renderFull();
}

const styles = StyleSheet.create({
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    minHeight: MIN_TARGET,
    paddingVertical: scale(10),
    paddingHorizontal: scale(14),
  },
  compactKicker: { ...kicker, color: colors.dark.textMuted },
  compactLine: { ...tier3, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  card: {
    marginVertical: scale(6),
    paddingVertical: scale(14),
    paddingHorizontal: scale(14),
    borderRadius: scale(18),
    borderWidth: StyleSheet.hairlineWidth,
    gap: scale(8),
  },
  cardDark: {
    backgroundColor: withAlpha(uiPalette.ink, 0.55),
    borderColor: withAlpha(uiPalette.white, 0.08),
  },
  cardLight: {
    backgroundColor: withAlpha(uiPalette.white, 0.65),
    borderColor: withAlpha(uiPalette.ink, 0.08),
  },
  story: { fontSize: fontScale(13), lineHeight: fontScale(20) },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: scale(8),
  },
  label: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
  },
  netCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(5),
  },
  netLabel: {
    fontSize: fontScale(11),
    fontWeight: '600',
  },
  scopeNote: {
    fontSize: fontScale(11),
    lineHeight: fontScale(16),
  },
  netValue: {
    fontSize: fontScale(17),
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: scale(10),
  },
  chip: {
    fontSize: fontScale(11),
    fontWeight: '500',
  },
  chipPos: {
    color: colors.palette.successLight,
    fontWeight: typography.weight.bold,
  },
  chipNeg: {
    color: accent.dangerText,
    fontWeight: typography.weight.bold,
  },
  driftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scale(10),
    paddingTop: scale(8),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(uiPalette.muted, 0.25),
  },
  driftLine: {
    fontSize: fontScale(12),
    fontWeight: '500',
  },
  driftValue: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  driftCauses: {
    fontSize: fontScale(11),
    marginTop: scale(2),
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
  },
  badgeText: {
    fontSize: fontScale(11),
    fontWeight: '600',
  },
  badgeNumber: {
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  teaser: {
    fontSize: fontScale(12),
    fontWeight: '500',
  },
});

export default React.memo(LastWeekRecap);
