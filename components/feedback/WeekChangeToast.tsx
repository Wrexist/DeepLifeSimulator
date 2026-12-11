import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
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
import { fontScale, scale } from '@/utils/scaling';

function weekChangeLabel(change: { money: number; health: number; happiness: number; energy: number }): string {
  const money = `${change.money >= 0 ? '+' : '-'}${formatMoney(Math.abs(change.money))}`;
  return `Week advanced. Cash ${money}. Health ${Math.round(change.health)}, happiness ${Math.round(change.happiness)}, energy ${Math.round(change.energy)}.`;
}

/** Feedback from committed state, never a second weekly simulator or modal. */
export default function WeekChangeToast() {
  const current = useGameSelector(s => ({ week: s.weeksLived, life: `${s.lineageId}:${s.generationNumber}`,
    money: s.stats.money, health: s.stats.health, happiness: s.stats.happiness, energy: s.stats.energy,
    enabled: s.settings.notificationsEnabled !== false, dead: s.showDeathPopup, netWorth: netWorth(s) }), shallowEqual);
  const previous = useRef(current);
  const [change, setChange] = useState<{ money: number; health: number; happiness: number; energy: number } | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const before = previous.current;
    previous.current = current;
    if (current.life !== before.life || current.dead) { setChange(null); return; }
    const advanced = current.week === before.week + 1;
    // Payday (SYSTEM §3.7 `moneyIn`): observed on COMMITTED state, never in the
    // tick. Fires regardless of the toast switch - sound and haptics have their
    // own settings. `recurring` holds the money SOUND to a week that moved the
    // needle (RECURRING_MONEY_SOUND_SHARE of last week's net worth); the haptic
    // keeps the table's 1%. Keyed on the week so a re-render cannot repeat it.
    const cashIn = current.money - before.money;
    if (advanced && cashIn > 0) cue('moneyIn', { amount: cashIn, netWorth: before.netWorth, recurring: true, key: `week:${current.life}:${current.week}` });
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
  }, [current]);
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
  return <Animated.View pointerEvents="none" style={[styles.toast, { backgroundColor: reduceTransparency ? glassOpaque.toast : glass.toast, bottom: insets.bottom + scale(76), opacity: fade, transform: [{ translateY: reduced ? 0 : fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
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
