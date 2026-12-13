import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameSelector, useGameStateGetter, shallowEqual } from '@/contexts/game/useGameSelector';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';
import { colors, duration, easing, elevation, financeColors, glass, glassOpaque, nextWeek, radius } from '@/lib/config/theme';
import { isHomeStageVisible } from '@/utils/weekPulse';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { formatMoney } from '@/utils/moneyFormatting';
import { announceTransient } from '@/utils/accessibility';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { cue } from '@/utils/cue';
import { netWorth } from '@/lib/progress/achievements';
import { fontScale, scale, eventPillPlacement, EVENT_PILL_MIN_HEIGHT } from '@/utils/scaling';
import { modalEventCount } from '@/lib/events/routing';

/** A whole-number change with its sign ("+3", "-10", "0"). */
function signed(n: number): string {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : `${r}`;
}

/**
 * The spoken week summary. Vitals are CHANGES, so they carry a sign like the
 * cash does: "Health 3" read as a level (A11Y-8). Exported for tests.
 */
export function weekChangeLabel(change: { money: number; health: number; happiness: number; energy: number }): string {
  const money = `${change.money >= 0 ? '+' : '-'}${formatMoney(Math.abs(change.money))}`;
  return `Week advanced. Cash ${money}. Health ${signed(change.health)}, happiness ${signed(change.happiness)}, energy ${signed(change.energy)}.`;
}

/** The gap between the toast and whatever sits under it. */
const TOAST_GAP = scale(8);

/**
 * The toast's bottom offset. Off Home with decisions waiting, the Decisions
 * pill docks on the tab bar (`eventPillPlacement`), is opaque and draws after
 * the toast, so a toast at the old fixed `inset + 76` sat 18-38 pt under it and
 * hid its stat row (HOME-5). With the pill up, the toast sits above the pill.
 * Exported for tests.
 */
export function weekToastBottom(bottomInset: number, pillShowing: boolean): number {
  const inset = Math.max(0, bottomInset || 0);
  if (!pillShowing) return inset + scale(76);
  return Math.max(inset + scale(76), eventPillPlacement(inset).bottom + EVENT_PILL_MIN_HEIGHT + TOAST_GAP);
}

/** Feedback from committed state, never a second weekly simulator or modal. */
export default function WeekChangeToast() {
  // Net worth is NOT in the selector: it ran `netWorth(s)` on every state
  // mutation for a number read once a week (HOME-16). It is read through the
  // getter when the week turns instead.
  const current = useGameSelector(s => ({ week: s.weeksLived, life: `${s.lineageId}:${s.generationNumber}`,
    money: s.stats.money, health: s.stats.health, happiness: s.stats.happiness, energy: s.stats.energy,
    enabled: s.settings.notificationsEnabled !== false, dead: s.showDeathPopup }), shallowEqual);
  const pillShowing = useGameSelector(s => modalEventCount(s) > 0);
  const getState = useGameStateGetter();
  const previous = useRef(current);
  // Net worth as of the last week boundary (or mount): the "last week's net
  // worth" the payday cue scales its sound against.
  const lastNetWorth = useRef<number | null>(null);
  if (lastNetWorth.current === null) {
    try { lastNetWorth.current = netWorth(getState()); } catch { lastNetWorth.current = 0; }
  }
  const [change, setChange] = useState<{ money: number; health: number; happiness: number; energy: number } | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const before = previous.current;
    previous.current = current;
    const beforeNetWorth = lastNetWorth.current ?? 0;
    if (current.week !== before.week || current.life !== before.life) {
      try { lastNetWorth.current = netWorth(getState()); } catch { /* keep the last value */ }
    }
    if (current.life !== before.life || current.dead) { setChange(null); return; }
    const advanced = current.week === before.week + 1;
    // Payday (SYSTEM §3.7 `moneyIn`): observed on COMMITTED state, never in the
    // tick. Fires regardless of the toast switch - sound and haptics have their
    // own settings. `recurring` holds the money SOUND to a week that moved the
    // needle (RECURRING_MONEY_SOUND_SHARE of last week's net worth); the haptic
    // keeps the table's 1%. Keyed on the week so a re-render cannot repeat it.
    const cashIn = current.money - before.money;
    if (advanced && cashIn > 0) cue('moneyIn', { amount: cashIn, netWorth: beforeNetWorth, recurring: true, key: `week:${current.life}:${current.week}` });
    if (!current.enabled) { setChange(null); return; }
    if (!advanced) return;
    // On Home the stage and the recap row already say it (S1 Next Week
    // target), so the summary stays quiet there. The cue above has already
    // fired: it is feedback, the toast is only a summary.
    const next = { money: current.money - before.money, health: current.health - before.health, happiness: current.happiness - before.happiness, energy: current.energy - before.energy };
    // Hidden is not silent: the stage and recap row say it visually, but a
    // VoiceOver/TalkBack user on Home still hears the week land (Stage 5
    // review S1). The visible toast below speaks for itself off Home.
    if (isHomeStageVisible()) {
      setChange(null);
      // Both platforms: Android normally hears the toast's live region, and
      // there is no toast here.
      try { AccessibilityInfo.announceForAccessibility?.(weekChangeLabel(next)); } catch { /* best effort */ }
      return;
    }
    setChange(next);
  }, [current, getState]);
  useEffect(() => {
    if (!change) return;
    // iOS ignores accessibilityLiveRegion, so speak the summary there.
    announceTransient(weekChangeLabel(change));
    fade.setValue(reduced ? 1 : 0);
    // SYSTEM 3.8 step 4: enters over `duration.fast` on `easing.standard`.
    const enter = Animated.timing(fade, {
      toValue: 1,
      duration: reduced ? duration.instant : nextWeek.toast.duration,
      easing: easing[nextWeek.toast.easing],
      useNativeDriver: true,
    });
    enter.start();
    const timeout = setTimeout(() => setChange(null), 2600);
    return () => { clearTimeout(timeout); enter.stop(); };
  }, [change, fade, reduced]);
  if (!change) return null;
  const money = `${change.money >= 0 ? '+' : '-'}${formatMoney(Math.abs(change.money))}`;
  return <Animated.View pointerEvents="none" style={[styles.toast, { backgroundColor: reduceTransparency ? glassOpaque.toast : glass.toast, bottom: weekToastBottom(insets.bottom, pillShowing), opacity: fade, transform: [{ translateY: reduced ? 0 : fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
    accessibilityLiveRegion="polite" accessible accessibilityLabel={weekChangeLabel(change)}>
    <View style={styles.row}><Text style={styles.title}>Week advanced</Text><Text style={[styles.money, { color: change.money >= 0 ? financeColors.cash : financeColors.debt }]}>{money} cash</Text></View>
    <View style={styles.row}>{(['health', 'happiness', 'energy'] as const).map(key => {
      const { Icon, color, label } = STAT_IDENTITY[key];
      const delta = Math.round(change[key]);
      return <View key={key} style={styles.stat}><Icon size={14} color={color} /><Text style={styles.value}>{label} {delta > 0 ? '+' : ''}{delta}</Text></View>;
    })}</View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  toast: { position: 'absolute', left: scale(16), right: scale(16), maxWidth: 560, alignSelf: 'center', borderRadius: radius.sheet, backgroundColor: glass.toast, borderWidth: 1, borderColor: elevation.e3.border ?? colors.dark.borderStrong, padding: scale(12), gap: scale(8), zIndex: Z_INDEX.CONTENT },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: scale(8) },
  title: { color: colors.dark.text, fontSize: fontScale(14), fontWeight: '600' },
  money: { fontSize: fontScale(14), fontWeight: '600', fontVariant: ['tabular-nums'] },
  stat: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  value: { color: colors.dark.textSecondary, fontSize: fontScale(12), fontVariant: ['tabular-nums'] },
});
