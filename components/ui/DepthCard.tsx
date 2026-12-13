/**
 * DepthCard - `Card` with elevation levels (SYSTEM §4.2, §3.1, §5.1).
 *
 * One elevation unit per level: fill + four-sided border + top highlight +
 * shadow, all read from `elevation[level]` / `elevationStyle(level)` in
 * `lib/config/depth.ts`. Never set one without the others.
 *
 *   e0      the canvas: no border, no shadow (rarely what you want on a card)
 *   e1      feed cards, list groups (default)
 *   e2      the ONE tier-1 card per screen, selected rows, popovers
 *   e3      floating surfaces (its fill is `glass.sheet`; prefer `Sheet`)
 *   e4      celebration sheets only
 *   inset   wells, inputs, segmented track
 *
 * The top highlight: on web it is part of the `boxShadow` string; on native
 * (Phase A, SYSTEM §5.2) it is a full-width 1 px hairline View at the top edge,
 * a structural highlight, not a side stripe (Hard Rule #7).
 *
 * `selected` lifts to e2 with the `accent.tint` border. `state` paints the full
 * four-sided border in a semantic colour (the caller still owes a non-colour
 * signal, SYSTEM §5.5 rule 2). `glow` is the `glow.active` state for the
 * tier-1 card only (§5.1 rule 4): outer glow + a tinted inner fill.
 * `inList` drops the shadow (one shadow per list row; none on Android rows).
 *
 * `onPress` makes it a 44 pt button with the `press` cue (no haptic: routine
 * taps are silent). Reduce Motion: no press scale.
 *
 * Dark only, like `Card`: the feed cards use fixed navy styling and dark is
 * the designed theme (light mode is the flat legacy path).
 */
import React from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  accent,
  elevation,
  elevationStyle,
  glow as glowTokens,
  radius,
  withAlpha,
  type ElevationLevel,
} from '@/lib/config/theme';
import { responsiveSpacing } from '@/utils/scaling';
import { MIN_TARGET, usePressMotion } from '@/components/ui/primitiveFeedback';

export type DepthCardPadding = 'none' | 'compact' | 'md';
export type DepthCardState = 'success' | 'warning' | 'danger';

export interface DepthCardProps {
  /** Elevation tier. Default `e1`. */
  level?: ElevationLevel;
  /** Makes the card a pressable (44 pt min height, `press` cue). */
  onPress?: () => void;
  /** e2 + `accent.tint` border. Announced as selected. */
  selected?: boolean;
  /** Full four-sided border in the semantic colour. Pair it with a word or icon. */
  state?: DepthCardState;
  /** `glow.active` in this hue (tier-1 card only). Default none. */
  glow?: string;
  /** Inside a list row: drop the shadow (SYSTEM §5.4). */
  inList?: boolean;
  /** `none` 0, `compact` 12, `md` 16 (default). */
  padding?: DepthCardPadding;
  disabled?: boolean;
  /** Required when `onPress` is set: what the card does. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}

const PADDING: Record<DepthCardPadding, number> = {
  none: 0,
  compact: responsiveSpacing.compact,
  md: responsiveSpacing.md,
};

const STATE_BORDER: Record<DepthCardState, string> = {
  success: accent.success,
  warning: accent.warning,
  danger: accent.danger,
};

/** Mean alpha of `glow.active`'s 0.28 -> 0.10 inner fill, drawn flat (no gradient element). */
const GLOW_INNER_ALPHA = 0.19;

/** The resolved surface for a card, exported for tests and for `Card`'s eventual re-export. */
export function depthCardSurface({
  level = 'e1',
  selected = false,
  state,
  glow,
  inList = false,
  platform = Platform.OS,
}: Pick<DepthCardProps, 'level' | 'selected' | 'state' | 'glow' | 'inList'> & {
  platform?: typeof Platform.OS;
}): { level: ElevationLevel; style: ViewStyle; highlight: string | null } {
  const resolved: ElevationLevel = selected && (level === 'e0' || level === 'e1' || level === 'inset') ? 'e2' : level;
  const token = elevation[resolved];
  const shadow = inList ? {} : elevationStyle(resolved, platform);
  const border = state ? STATE_BORDER[state] : selected ? accent.tintBorder : token.border;
  const style: ViewStyle = {
    backgroundColor: token.fill,
    borderRadius: radius.card,
    ...(border ? { borderWidth: 1, borderColor: border } : null),
    ...shadow,
  };
  if (glow) {
    // RN 0.81 renders `boxShadow` strings; older arch ignores the key harmlessly.
    (style as ViewStyle & { boxShadow?: string }).boxShadow = glowTokens.active(glow).outer;
  }
  const highlight = platform === 'web' || inList ? null : token.highlight?.color ?? null;
  return { level: resolved, style, highlight };
}

export default function DepthCard({
  level = 'e1',
  onPress,
  selected = false,
  state,
  glow,
  inList = false,
  padding = 'md',
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
  children,
}: DepthCardProps) {
  const { scale, shake, onPressIn, onPressOut, armedPress } = usePressMotion(disabled || !onPress);
  const surface = depthCardSurface({ level, selected, state, glow, inList });

  const body = (
    <>
      {glow ? (
        <View
          pointerEvents="none"
          style={[styles.fill, { backgroundColor: withAlpha(glow, GLOW_INNER_ALPHA) }]}
        />
      ) : null}
      {surface.highlight ? (
        <View pointerEvents="none" style={[styles.highlight, { backgroundColor: surface.highlight }]} />
      ) : null}
      {children}
    </>
  );

  if (!onPress) {
    return (
      <View testID={testID} style={[surface.style, { padding: PADDING[padding] }, style]}>
        {body}
      </View>
    );
  }

  return (
    <Animated.View style={{ transform: [{ translateX: shake }, { scale }] }}>
      <Pressable
        testID={testID}
        onPress={disabled ? undefined : () => armedPress(onPress)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled, selected }}
        style={({ pressed }) => [
          surface.style,
          { padding: PADDING[padding], minHeight: MIN_TARGET, opacity: disabled ? 0.5 : pressed ? 0.92 : 1 },
          style,
        ]}
      >
        {body}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // No overflow clipping on the card itself: iOS drops the shadow of a view
  // that clips. The overlays carry the radius instead.
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.card },
  // Inset by the corner radius so the hairline never pokes past a rounded corner.
  highlight: { position: 'absolute', top: 0, left: radius.card, right: radius.card, height: 1 },
});
