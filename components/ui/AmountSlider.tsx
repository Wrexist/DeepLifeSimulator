import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Platform, PanResponder, StyleSheet, TextInputProps, Pressable, Animated } from 'react-native';
import { getThemeColors, accent } from '@/lib/config/theme';
import { responsiveSpacing, responsiveFontSize, responsiveBorderRadius, scale, touchTargets } from '@/utils/scaling';
import { tier1Value } from '@/lib/config/hierarchy';
import { parseAmount } from '@/utils/parseAmount';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useSliderFeel } from '@/hooks/useSliderFeel';
import { useHoldRepeat } from '@/hooks/useHoldRepeat';

interface Props extends Pick<TextInputProps, 'value' | 'onChangeText' | 'accessibilityLabel'> {
  maxAmount?: number;
  initialRange?: number;
  darkMode?: boolean;
  unit?: string;
  precision?: number;
}

/** Thumb diameter; every offset below derives from it. */
const THUMB = scale(22);
/** Movement (px) before a touch on the track counts as a drag rather than a tap. */
const DRAG_SLOP = 4;

/**
 * Plain decimal text for a number, never exponent notation: `String(1e-7)` is
 * "1e-7", which `parseAmount` rejects, so a tiny BTC amount disabled Confirm.
 * Expands the exponent rather than re-rounding, so the value round-trips
 * exactly (Max must stay the exact available balance).
 */
export function plainAmountText(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const text = String(n);
  const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign, intPart, fracPart = '', expText] = match;
  const exp = Number(expText);
  const digits = intPart + fracPart;
  const point = intPart.length + exp;
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return `${sign}${digits}${'0'.repeat(point - digits.length)}`;
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/**
 * Local presentation control. The owning action still validates the transaction.
 *
 * The amount is also TYPEABLE (APP-7, 2026-10-21): a drag slider alone made an
 * exact deposit or a limit price 1% under market a pixel hunt, and screen
 * readers could only step in 1% increments.
 */
export default function AmountSlider({ value = '', onChangeText, accessibilityLabel = 'Amount', maxAmount, initialRange = 10000, darkMode = true, unit = '$', precision = 2 }: Props) {
  const theme = getThemeColors(darkMode);
  const amount = parseAmount(value) ?? 0;
  const bounded = maxAmount !== undefined;
  const [range, setRange] = useState(Math.max(initialRange, amount, 1));
  const max = bounded ? (Number.isFinite(maxAmount) ? Math.max(0, maxAmount!) : 0) : Math.max(range, amount);
  const [width, setWidth] = useState(0);
  const current = useRef({ max, width, amount, onChangeText, precision });
  useEffect(() => { current.current = { max, width, amount, onChangeText, precision }; }, [max, width, amount, onChangeText, precision]);
  const start = useRef(0);
  // IM1-06: the thumb grows while held, and a drag or a held stepper ticks
  // once per detent (0 / 25 / 50 / 75 / Max) it crosses.
  const feel = useSliderFeel('amount-slider');
  const choose = useCallback((ratio: number, tick = false) => {
    const c = current.current;
    const fraction = Math.max(0, Math.min(1, ratio));
    if (tick) feel.track(fraction); else feel.sync(fraction);
    // Preserve the exact endpoint, including fractional holdings and small balances.
    const n = fraction === 1 ? c.max : Math.min(c.max, Math.round(fraction * c.max * 10 ** c.precision) / 10 ** c.precision);
    c.onChangeText?.(plainAmountText(n));
  }, [feel]);
  const chooseX = useCallback((x: number, tick = false) => choose((x - THUMB / 2) / Math.max(1, current.current.width - THUMB), tick), [choose]);
  const dragging = useRef(false);
  // A touch that starts on the track only moves the value once it is clearly
  // HORIZONTAL (or on release, as a tap). Claiming on start and moving at once
  // meant scrolling a sheet over the slider also changed the amount; a
  // vertical scroll may now take the responder away untouched.
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy ?? 0),
    onPanResponderGrant: e => {
      start.current = e.nativeEvent.locationX;
      dragging.current = false;
      const c = current.current;
      feel.sync(c.max > 0 ? c.amount / c.max : 0);
    },
    onPanResponderMove: (_e, g) => {
      const dx = g.dx ?? 0;
      const dy = g.dy ?? 0;
      if (!dragging.current && Math.abs(dx) > DRAG_SLOP && Math.abs(dx) >= Math.abs(dy)) { dragging.current = true; feel.grab(); }
      if (dragging.current) chooseX(start.current + dx, true);
    },
    onPanResponderRelease: (_e, g) => {
      if (!dragging.current && Math.abs(g?.dx ?? 0) <= DRAG_SLOP && Math.abs(g?.dy ?? 0) <= DRAG_SLOP) chooseX(start.current);
      if (dragging.current) feel.release();
      dragging.current = false;
    },
    onPanResponderTerminationRequest: () => !dragging.current,
    onPanResponderTerminate: () => { if (dragging.current) feel.release(); dragging.current = false; },
  }), [chooseX, feel]);
  const format = (n: number) => `${unit}${n.toLocaleString('en-US', { maximumFractionDigits: precision })}`;
  const ratio = max > 0 ? Math.max(0, Math.min(1, amount / max)) : 0;
  // Reads the CURRENT amount from the ref, so a held stepper's repeats (fired
  // from timers, between renders) keep stepping from the latest value.
  const adjust = useCallback((direction: number, tick = false) => {
    const c = current.current;
    choose(c.max > 0 ? (c.amount + direction * Math.max(c.max / 100, 10 ** -c.precision)) / c.max : 0, tick);
  }, [choose]);
  const minus = useHoldRepeat(useCallback(() => adjust(-1, true), [adjust]), max <= 0);
  const plus = useHoldRepeat(useCallback(() => adjust(1, true), [adjust]), max <= 0);
  return <View style={styles.container}>
    <View style={styles.valueRow}>
      <Text style={[styles.value, { color: theme.textSecondary }]}>{unit}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="0"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel={`Type ${accessibilityLabel}`}
        style={[styles.value, styles.valueInput, { color: theme.text, borderColor: theme.border }]}
      />
    </View>
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}
      {...(Platform.OS === 'web' ? {
        'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': Math.min(amount, max), 'aria-valuetext': format(amount),
        onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            if (e.key === 'Home' || e.key === 'End') choose(e.key === 'Home' ? 0 : 1);
            else adjust(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1);
          }
        },
      } : {})}
      style={styles.trackTarget} accessibilityRole="adjustable" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: max <= 0 }} accessibilityValue={{ min: 0, max, now: Math.min(amount, max), text: format(amount) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => adjust(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
      <View pointerEvents="none" style={[styles.track, { backgroundColor: theme.border }]} />
      <View pointerEvents="none" style={[styles.track, { backgroundColor: accent.info, width: `${ratio * 100}%` }]} />
      <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: theme.text, left: ratio * Math.max(0, width - THUMB), transform: [{ scale: feel.thumbScale }] }]} />
    </View>
    <View style={styles.row}>
      {[.1, .25, .5, 1].map(p => <Pressable key={p} disabled={max <= 0} onPress={() => choose(p)} accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${p === 1 ? 'Max' : `${p * 100}%`}`} accessibilityState={{ disabled: max <= 0 }}
        style={({ pressed }) => [styles.choice, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}>
        <Text style={{ color: theme.text }}>{p === 1 ? 'Max' : `${p * 100}%`}</Text>
      </Pressable>)}
    </View>
    <View style={styles.row}>
      <Pressable style={({ pressed }) => [styles.fine, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel={`Decrease ${accessibilityLabel}`} accessibilityHint="Hold to keep decreasing" {...minus}><Text style={{ color: theme.textSecondary }}>-</Text></Pressable>
      <Text style={[styles.range, { color: theme.textSecondary }]}>0 to {format(max)}</Text>
      <Pressable style={({ pressed }) => [styles.fine, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel={`Increase ${accessibilityLabel}`} accessibilityHint="Hold to keep increasing" {...plus}><Text style={{ color: theme.textSecondary }}>+</Text></Pressable>
    </View>
    {!bounded && <View style={styles.row}>
      <Pressable style={({ pressed }) => [styles.choice, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel={`Smaller range for ${accessibilityLabel}`} onPress={() => setRange(Math.max(1, range / 10))}><Text style={{ color: accent.brandText }}>Smaller range</Text></Pressable>
      <Pressable style={({ pressed }) => [styles.choice, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel={`Larger range for ${accessibilityLabel}`} onPress={() => setRange(Math.min(1e15, range * 10))}><Text style={{ color: accent.brandText }}>Larger range</Text></Pressable>
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, paddingVertical: responsiveSpacing.sm },
  value: { ...tier1Value, fontSize: responsiveFontSize.lg },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  valueInput: { flex: 1, minWidth: 0, minHeight: touchTargets.minimum, paddingVertical: 0, paddingHorizontal: responsiveSpacing.sm, borderWidth: 1, borderRadius: responsiveBorderRadius.md },
  trackTarget: { height: touchTargets.minimum, justifyContent: 'center' },
  track: { position: 'absolute', height: scale(4), borderRadius: responsiveBorderRadius.full, width: '100%' },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  choice: { minHeight: touchTargets.minimum, flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', borderRadius: responsiveBorderRadius.md },
  fine: { minHeight: touchTargets.minimum, minWidth: touchTargets.minimum, alignItems: 'center', justifyContent: 'center' },
  range: { flex: 1, textAlign: 'center', fontSize: responsiveFontSize.xs },
});
