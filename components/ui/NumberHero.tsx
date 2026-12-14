/**
 * NumberHero - the big tabular number, with an optional count-up and a signed
 * delta chip (SYSTEM §4.1 `NumberHero`, §3.5 `number.*`).
 *
 *   size     `hero` 40/46 (the ONE hero number on a screen), `large` 28/34,
 *            `medium` 20/26 (HUD cash, stat tiles). `numberStyles` in
 *            `lib/config/hierarchy.ts`; tabular figures, so a counting number
 *            does not jitter.
 *   format   default by size: `medium` uses `formatHudMoney` (the HUD chip,
 *            at most 7 characters, never an ellipsis), `hero` / `large` use
 *            `formatMoney`. Pass any `(n) => string` for non-money numbers.
 *   delta    "+$30 next week": signed, coloured by sign (success / dangerText),
 *            NEUTRAL (muted, no sign) at 0. The sign character is the
 *            non-colour signal (SYSTEM §5.5 rule 2).
 *   countUp  counts from `from` (default: the previously rendered value) to
 *            `value` over `countDuration` (default `duration.reveal`) on
 *            `easing.emphasized`. Moments pass `duration.celebrate` (S2's
 *            700 ms count); the HUD and stage numbers keep the default.
 *
 * The count-up is the one JS-driven animation the system allows (SYSTEM §5.4):
 * one `Animated.Value`, a listener that sets text at most every 32 ms (30 fps).
 * Reduce Motion: no count, the final value at once.
 *
 * Accessibility: the whole block is one element whose label is always the
 * FINAL value (never an intermediate count), with `accessibilityLiveRegion
 * "polite"` so a change is announced once. Layout: the final string is
 * rendered invisibly underneath to reserve the width, so a count from "$9"
 * to "$9,999" does not push its neighbours.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { accent, colors } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { kicker, numberStyles, textCaps } from '@/lib/config/hierarchy';
import { formatHudMoney, formatMoney } from '@/utils/moneyFormatting';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing } from '@/utils/scaling';

export type NumberHeroSize = 'hero' | 'large' | 'medium';

export interface NumberHeroDelta {
  value: number;
  /** "next week", "this week" ... appended after the signed amount. */
  caption?: string;
}

export interface NumberHeroProps {
  value: number;
  /** Default: `formatHudMoney` for `medium`, `formatMoney` otherwise. */
  format?: (n: number) => string;
  /** Default `hero`. */
  size?: NumberHeroSize;
  /** Kicker above the number ("Net worth"). */
  label?: string;
  delta?: NumberHeroDelta;
  /** Default false; true only for moments and the Next Week land. */
  countUp?: boolean;
  /** Start of the count. Default: the previously rendered value. */
  from?: number;
  /**
   * Length of the count in ms. Default `duration.reveal`. Pass a `duration`
   * token (moments use `duration.celebrate`), never a literal.
   */
  countDuration?: number;
  /** Semantic colour for the number only. Default `text`. */
  tint?: string;
  /** Overrides the generated label (still the final value, never a count). */
  accessibilityLabel?: string;
  /**
   * Merged over the size's number style, for a count laid over an existing
   * figure that must keep that figure's type (the HUD gem chip). Default none.
   */
  numberStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Text updates per second cap: one set every 32 ms. */
export const COUNT_UP_FRAME_MS = 32;

export function defaultNumberFormat(size: NumberHeroSize): (n: number) => string {
  return size === 'medium' ? formatHudMoney : formatMoney;
}

/** "+$30" / "-$30" / "$0": the sign outside the formatted magnitude. */
export function formatSignedDelta(n: number, format: (n: number) => string): string {
  if (!Number.isFinite(n) || n === 0) return format(0);
  return `${n > 0 ? '+' : '-'}${format(Math.abs(n))}`;
}

export function deltaColor(n: number): string {
  if (!Number.isFinite(n) || n === 0) return colors.dark.textMuted;
  return n > 0 ? accent.success : accent.dangerText;
}

export default function NumberHero({
  value,
  format,
  size = 'hero',
  label,
  delta,
  countUp = false,
  from,
  countDuration = duration.reveal,
  tint,
  accessibilityLabel,
  numberStyle: numberStyleOverride,
  style,
  testID,
}: NumberHeroProps) {
  const fmt = format ?? defaultNumberFormat(size);
  const reduced = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;

  const animated = useRef(new Animated.Value(safeValue)).current;
  const lastRendered = useRef<number>(countUp && typeof from === 'number' ? from : safeValue);
  const [shown, setShown] = useState<number>(() =>
    countUp && typeof from === 'number' && Number.isFinite(from) ? from : safeValue,
  );

  useEffect(() => {
    const start = typeof from === 'number' && Number.isFinite(from) ? from : lastRendered.current;
    if (!countUp || reduced || start === safeValue) {
      animated.stopAnimation();
      setShown(safeValue);
      lastRendered.current = safeValue;
      return undefined;
    }

    let lastPaint = 0;
    animated.setValue(start);
    const id = animated.addListener(({ value: v }) => {
      const now = Date.now();
      if (now - lastPaint < COUNT_UP_FRAME_MS) return;
      lastPaint = now;
      lastRendered.current = v;
      setShown(v);
    });
    Animated.timing(animated, {
      toValue: safeValue,
      duration: countDuration,
      easing: easing.emphasized,
      // The sanctioned JS-driven animation (SYSTEM §5.4: "only NumberHero text
      // and the HUD vitals"): text is not a native-animatable prop. Written
      // plainly so the jsDrivenAnimations ratchet counts it.
      useNativeDriver: false,
    }).start(() => {
      lastRendered.current = safeValue;
      setShown(safeValue);
    });

    return () => {
      if (typeof id === 'string') animated.removeListener(id);
      animated.stopAnimation();
      // A cancelled count lands on its target; the next run starts from here.
      lastRendered.current = safeValue;
      setShown(safeValue);
    };
    // `from` is read on change of value only: it describes where THIS count starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeValue, countUp, reduced]);

  const finalText = fmt(safeValue);
  const shownText = shown === safeValue ? finalText : fmt(shown);
  const numberStyle = numberStyles[size];
  const deltaText = delta ? formatSignedDelta(delta.value, fmt) : null;
  const deltaLine = deltaText ? `${deltaText}${delta?.caption ? ` ${delta.caption}` : ''}` : null;
  const a11y =
    accessibilityLabel ?? [label, finalText, deltaLine].filter((part): part is string => !!part).join(', ');

  return (
    <View
      testID={testID}
      style={style}
      accessible
      accessibilityRole="text"
      accessibilityLabel={a11y}
      accessibilityLiveRegion="polite"
    >
      {label ? (
        <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      <View style={styles.row}>
        <View>
          {/* Width reservation: the final string, invisible. */}
          <Text
            style={[numberStyle, numberStyleOverride, styles.reserve]}
            maxFontSizeMultiplier={textCaps.number}
            numberOfLines={1}
            importantForAccessibility="no-hide-descendants"
          >
            {finalText}
          </Text>
          <Text
            style={[numberStyle, numberStyleOverride, styles.overlay, { color: tint ?? colors.dark.text }]}
            maxFontSizeMultiplier={textCaps.number}
            numberOfLines={1}
          >
            {shownText}
          </Text>
        </View>
        {deltaLine && delta ? (
          <Text
            style={[numberStyles.delta, { color: deltaColor(delta.value) }]}
            maxFontSizeMultiplier={textCaps.number}
            numberOfLines={1}
          >
            {deltaLine}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { ...kicker, color: colors.dark.textMuted, marginBottom: responsiveSpacing.xs },
  row: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: responsiveSpacing.sm },
  reserve: { opacity: 0 },
  overlay: { position: 'absolute', top: 0, left: 0 },
});
