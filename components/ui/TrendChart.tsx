/**
 * TrendChart - the one chart primitive (Immersive 2, IM4-04 presentation half
 * and IM1-07 scrub).
 *
 * Rules it holds so every caller does not have to:
 *   - Real points only, and at least two. Under two it draws nothing at all
 *     and shows `emptyText` (or nothing, when `emptyText` is null). A flat
 *     line from one point is a picture of data that does not exist.
 *   - Axis-free: one line in the one accent, a dot on the latest point.
 *   - The current value is labelled in text, and numbers wrap rather than
 *     truncate.
 *   - Scrub (opt-in): a horizontal pan along the line shows the week and value
 *     at the finger; release returns to now. The claim is horizontal-only, so a
 *     vertical drag still scrolls the page (the AmountSlider rule). A tap shows
 *     the low / high / latest summary. Screen readers get the same thing as an
 *     `adjustable` element: increment / decrement step one week, and the value
 *     text names the point (or the summary).
 *   - Reduce Motion: no draw-in. Otherwise the line fades in once, on the
 *     native driver; nothing loops.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  Animated,
  type LayoutChangeEvent,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { accent, getThemeColors } from '@/lib/config/theme';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';

export interface TrendPoint {
  week: number;
  value: number;
}

export interface TrendChartProps {
  points: readonly TrendPoint[];
  /** What the series is, for the accessibility label ("Net worth"). */
  label: string;
  height: number;
  /** Fixed width; measured from layout when omitted. */
  width?: number;
  color?: string;
  strokeWidth?: number;
  darkMode?: boolean;
  formatValue?: (value: number) => string;
  /** `weeksLived` the life began at, so weeks read "Week N" of this life. */
  lifeStartWeek?: number;
  /** Enable the drag scrub, the tap summary and the adjustable action. */
  scrub?: boolean;
  /** Show the "Latest" readout row under the line. Off for row-size charts. */
  showReadout?: boolean;
  /** Text shown with fewer than two points. `null` renders nothing. */
  emptyText?: string | null;
  /** Called with the scrubbed point, or null on release. */
  onScrub?: (point: TrendPoint | null) => void;
  testID?: string;
}

export const TREND_CHART_EMPTY_TEXT = 'Chart after 2 weeks of data';

/** Weeks between selection ticks while scrubbing. */
const SCRUB_TICK_WEEKS = 4;
const DRAW_IN_MS = 240;
/** Horizontal travel (pt) before a touch counts as a scrub rather than a tap. */
const SCRUB_SLOP = 4;

/** Only finite points, oldest first. */
export function cleanTrendPoints(points: readonly TrendPoint[] | undefined): TrendPoint[] {
  return (points ?? [])
    .filter((p) => p && Number.isFinite(p.week) && Number.isFinite(p.value))
    .slice()
    .sort((a, b) => a.week - b.week);
}

/** The index of the point nearest to `x` across a chart `width` wide with `pad`. */
export function nearestIndex(x: number, width: number, pad: number, count: number): number {
  if (count <= 1) return 0;
  const span = Math.max(1, width - pad * 2);
  const t = (x - pad) / span;
  return Math.max(0, Math.min(count - 1, Math.round(t * (count - 1))));
}

export default function TrendChart({
  points,
  label,
  height,
  width: fixedWidth,
  color = accent.brand,
  strokeWidth = 2,
  darkMode = true,
  formatValue = formatMoney,
  lifeStartWeek,
  scrub = false,
  showReadout = true,
  emptyText = TREND_CHART_EMPTY_TEXT,
  onScrub,
  testID = 'trend-chart',
}: TrendChartProps) {
  const theme = getThemeColors(darkMode);
  const reduceMotion = useReducedMotion();
  const fire = useCue();
  const data = useMemo(() => cleanTrendPoints(points), [points]);
  const [measured, setMeasured] = useState(0);
  const width = fixedWidth ?? measured;
  const [active, setActive] = useState<number | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const hasChart = data.length >= 2;
  useEffect(() => {
    if (!hasChart) return;
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration: DRAW_IN_MS, useNativeDriver: true }).start();
  }, [hasChart, reduceMotion, opacity]);

  const pad = strokeWidth + scale(3);
  const geometry = useMemo(() => {
    if (!hasChart || width <= 0) return null;
    const values = data.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;
    const xAt = (i: number) => pad + (i / (data.length - 1)) * (width - pad * 2);
    // A series with no variation is still real: draw it level, mid-height.
    const yAt = (v: number) => (range === 0 ? height / 2 : pad + (1 - (v - min) / range) * (height - pad * 2));
    const xy = data.map((p, i) => ({ x: xAt(i), y: yAt(p.value) }));
    return { min, max, xy, line: xy.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ') };
  }, [data, hasChart, width, height, pad]);

  const weekText = useCallback((week: number) => formatLifeWeek(week, lifeStartWeek), [lifeStartWeek]);
  const summaryText = useMemo(() => {
    if (!hasChart) return '';
    const values = data.map((p) => p.value);
    const latest = data[data.length - 1];
    return `Latest ${formatValue(latest.value)}, low ${formatValue(Math.min(...values))}, high ${formatValue(Math.max(...values))}, over ${data.length} weeks`;
  }, [data, hasChart, formatValue]);

  const activeRef = useRef<number | null>(null);
  const select = useCallback(
    (index: number | null) => {
      const prev = activeRef.current;
      if (index !== null && prev !== null && index !== prev) {
        const a = data[prev]?.week ?? 0;
        const b = data[index]?.week ?? 0;
        // One selection tick per 4 weeks crossed, never one per point.
        if (Math.floor(a / SCRUB_TICK_WEEKS) !== Math.floor(b / SCRUB_TICK_WEEKS)) fire('select');
      }
      activeRef.current = index;
      setActive(index);
      onScrub?.(index === null ? null : data[index] ?? null);
    },
    [data, fire, onScrub],
  );

  // Latest geometry for the responder, which is created once.
  const live = useRef({ width, pad, count: data.length, select });
  live.current = { width, pad, count: data.length, select };
  const dragging = useRef(false);
  const startX = useRef(0);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: (e: GestureResponderEvent) => {
          dragging.current = false;
          startX.current = e.nativeEvent.locationX;
        },
        onPanResponderMove: (_e, g) => {
          if (!dragging.current) {
            if (Math.abs(g.dx) < SCRUB_SLOP || Math.abs(g.dx) < Math.abs(g.dy)) return;
            dragging.current = true;
          }
          const { width: w, pad: p, count, select: pick } = live.current;
          pick(nearestIndex(startX.current + g.dx, w, p, count));
        },
        onPanResponderRelease: () => {
          if (dragging.current) live.current.select(null);
          else setShowSummary((s) => !s);
          dragging.current = false;
        },
        onPanResponderTerminationRequest: () => !dragging.current,
        onPanResponderTerminate: () => {
          if (dragging.current) live.current.select(null);
          dragging.current = false;
        },
      }),
    [],
  );

  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const last = data.length - 1;
      const at = activeRef.current ?? last;
      if (e.nativeEvent.actionName === 'increment') select(Math.min(last, at + 1));
      else if (e.nativeEvent.actionName === 'decrement') select(Math.max(0, at - 1));
      else if (e.nativeEvent.actionName === 'activate') setShowSummary((s) => !s);
    },
    [data.length, select],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - measured) > 1) setMeasured(next);
  };

  if (!hasChart) {
    if (emptyText === null) return null;
    return (
      <Text testID={`${testID}-empty`} style={[styles.empty, { color: theme.textSecondary }]}>
        {emptyText}
      </Text>
    );
  }

  const latest = data[data.length - 1];
  const shown = active !== null ? data[active] : null;
  const marker = active !== null ? geometry?.xy[active] : undefined;
  const end = geometry?.xy[geometry.xy.length - 1];
  const a11yValue = shown ? `${weekText(shown.week)}, ${formatValue(shown.value)}` : summaryText;

  return (
    <View testID={testID}>
      <View
        onLayout={fixedWidth === undefined ? onLayout : undefined}
        style={{ width: fixedWidth ?? '100%', height }}
        {...(scrub ? responder.panHandlers : {})}
        pointerEvents={scrub ? 'auto' : 'none'}
        accessible
        accessibilityRole={scrub ? 'adjustable' : 'image'}
        accessibilityLabel={`${label} chart`}
        accessibilityValue={{ text: a11yValue }}
        accessibilityActions={
          scrub ? [{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: 'Show low and high' }] : undefined
        }
        onAccessibilityAction={scrub ? onAccessibilityAction : undefined}
        testID={`${testID}-plot`}
      >
        {geometry ? (
          <Animated.View style={{ opacity }}>
            <Svg width={width} height={height}>
              <Polyline
                points={geometry.line}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {marker ? (
                <>
                  <Line x1={marker.x} y1={0} x2={marker.x} y2={height} stroke={theme.textMuted} strokeWidth={1} />
                  <Circle cx={marker.x} cy={marker.y} r={strokeWidth + scale(2)} fill={color} />
                </>
              ) : end ? (
                <Circle cx={end.x} cy={end.y} r={strokeWidth + scale(1)} fill={color} />
              ) : null}
            </Svg>
          </Animated.View>
        ) : null}
      </View>
      {showReadout ? (
        <View style={styles.readout} testID={`${testID}-readout`}>
          <Text style={[styles.readoutLabel, { color: theme.textMuted }]}>
            {shown ? weekText(shown.week) : 'Latest'}
          </Text>
          <Text style={[styles.readoutValue, { color: theme.text }]} testID={`${testID}-value`}>
            {formatValue((shown ?? latest).value)}
          </Text>
        </View>
      ) : null}
      {showReadout && showSummary && !shown ? (
        <Text style={[styles.summary, { color: theme.textSecondary }]} testID={`${testID}-summary`}>
          {`Low ${formatValue(geometry?.min ?? latest.value)} · High ${formatValue(geometry?.max ?? latest.value)} · ${data.length} weeks`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
    marginTop: responsiveSpacing.xs,
  },
  readout: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.xs,
  },
  readoutLabel: {
    fontSize: fontScale(13),
  },
  readoutValue: {
    fontSize: fontScale(15),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  summary: {
    fontSize: fontScale(13),
    marginTop: responsiveSpacing.xs,
  },
});
