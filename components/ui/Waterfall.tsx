/**
 * Waterfall - "why it moved" as a picture (Immersive 2 IM4-01).
 *
 * Draws a `WaterfallModel` (lib/economy/vitalWaterfall): a neutral bar for the
 * value now, one step per cause (up in success, down in danger), and the
 * projected value in the accent. Hairline connectors run from each step's top
 * to the next step's base, so the eye can follow the running total.
 *
 * Chrome rules: one accent (the end bar), sign colours for sign only, no
 * glow, no loop. The bars grow from the left edge over `duration.reveal`
 * (one native-driver scaleX on the plot), instantly under Reduce Motion.
 *
 * Under the plot sits a left-aligned legend: each bar's label and its value,
 * in tick order. Numbers never truncate (labels wrap, values do not shrink).
 * The whole block reads to a screen reader as one sentence
 * (`waterfallSummary`).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { accent, duration } from '@/lib/config/theme';
import { useTheme } from '@/hooks/useTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { waterfallSummary, type WaterfallBar, type WaterfallModel } from '@/lib/economy/vitalWaterfall';

export interface WaterfallProps {
  model: WaterfallModel;
  /** Formats a magnitude (no sign). Default: whole numbers. */
  format?: (n: number) => string;
  /** Plot height in points before scaling. Default 112. */
  height?: number;
  testID?: string;
}

const DEFAULT_WIDTH = 300;

const roundFormat = (n: number) => `${Math.round(n)}`;

/** Colour for a bar: neutral start, sign colours for steps, the accent for the end. */
export function waterfallBarColor(kind: WaterfallBar['kind'], neutral: string): string {
  if (kind === 'gain') return accent.success;
  if (kind === 'loss') return accent.danger;
  if (kind === 'end') return accent.brand;
  return neutral;
}

function valueText(bar: WaterfallBar, format: (n: number) => string): string {
  if (bar.kind === 'start' || bar.kind === 'end') {
    return bar.value < 0 ? `-${format(Math.abs(bar.value))}` : format(bar.value);
  }
  return bar.value > 0 ? `+${format(bar.value)}` : `-${format(Math.abs(bar.value))}`;
}

export default function Waterfall({ model, format = roundFormat, height = 112, testID }: WaterfallProps) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const grow = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  // Grow once per distinct picture, not on every parent render (the sheets
  // rebuild the model object each render).
  const signature = model.bars.map((b) => `${b.id}:${Math.round(b.from)}:${Math.round(b.to)}`).join('|');
  useEffect(() => {
    if (reduced) {
      grow.setValue(1);
      return;
    }
    grow.setValue(0);
    const anim = Animated.timing(grow, { toValue: 1, duration: duration.reveal, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [grow, reduced, signature]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  };

  const plotH = scale(height);
  const bars = model.bars;
  const n = Math.max(1, bars.length);
  const gap = scale(6);
  const barW = Math.max(scale(4), (width - gap * (n - 1)) / n);
  const span = model.max - model.min || 1;
  const y = (v: number) => plotH - ((v - model.min) / span) * plotH;
  const neutral = theme.textMuted;

  // Grow from the left edge: scaleX about the centre, shifted so the left
  // edge stays put. Both values come from the one native-driver value.
  const translateX = grow.interpolate({ inputRange: [0, 1], outputRange: [-width / 2, 0] });

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={waterfallSummary(model, format)}
      style={styles.root}
    >
      <View onLayout={onLayout} style={{ height: plotH }}>
        <Animated.View style={{ transform: [{ translateX }, { scaleX: grow }] }}>
          <Svg width={width} height={plotH}>
            {/* The zero line, a hairline, only when the axis crosses it. */}
            {model.min < 0 ? (
              <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={theme.border} strokeWidth={1} />
            ) : null}
            {bars.map((bar, i) => {
              const x = i * (barW + gap);
              const top = Math.min(y(bar.from), y(bar.to));
              const h = Math.max(1, Math.abs(y(bar.from) - y(bar.to)));
              const next = bars[i + 1];
              return (
                <React.Fragment key={bar.id}>
                  <Rect
                    testID={testID ? `${testID}-bar-${bar.id}` : undefined}
                    x={x}
                    y={top}
                    width={barW}
                    height={h}
                    rx={scale(2)}
                    fill={waterfallBarColor(bar.kind, neutral)}
                  />
                  {next ? (
                    <Line
                      x1={x + barW}
                      x2={x + barW + gap}
                      y1={y(bar.to)}
                      y2={y(bar.to)}
                      stroke={theme.border}
                      strokeWidth={1}
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </Svg>
        </Animated.View>
      </View>

      <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {bars.map((bar) => (
          <View key={bar.id} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: waterfallBarColor(bar.kind, neutral) }]} />
            <Text style={[styles.legendLabel, { color: theme.textSecondary }]}>{bar.label}</Text>
            <Text
              style={[
                styles.legendValue,
                {
                  color:
                    bar.kind === 'gain' ? accent.success : bar.kind === 'loss' ? accent.dangerText : theme.text,
                },
              ]}
            >
              {valueText(bar, format)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: responsiveSpacing.sm,
  },
  legend: {
    gap: responsiveSpacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  swatch: {
    width: scale(8),
    height: scale(8),
    borderRadius: scale(2),
  },
  legendLabel: {
    flex: 1,
    fontSize: fontScale(12),
  },
  legendValue: {
    fontSize: fontScale(12),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
});
