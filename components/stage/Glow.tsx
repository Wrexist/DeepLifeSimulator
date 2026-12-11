/**
 * Glow - a pool of coloured light with no object on it (SYSTEM §4.1 `Glow`,
 * §3.3 `glow.*`).
 *
 * The building block under `HeroStage` and the few places that need a pool
 * without an asset (the HUD critical vital, the tier-1 card on Home, an
 * `AppStage` with no hero object). It is decoration that carries a state, so:
 *
 *   - ONE SVG node with a radial gradient. Not `boxShadow` (unverified on
 *     device, SYSTEM §1.5) and not a coloured `shadowColor` (Android draws it
 *     black, SYSTEM §5.1 rule 5). `react-native-svg` renders the same pool on
 *     iOS, Android and web.
 *   - Colour and strength come from the depth tokens: `ambient` is
 *     `glow.ambient` (0.22 at the centre), `quiet` is `glow.ambientQuiet`
 *     (0.12), `active` is the alpha of `glow.active`'s outer glow (0.45) and
 *     `critical` is `glow.critical` (danger red, 0.35). Nothing here restates
 *     an alpha; `tokenAlpha` reads it out of the token string.
 *   - `animated="breath"` is SYSTEM §3.8's quiet -> ambient -> quiet breath:
 *     a native-driver opacity loop on the container, gated by
 *     `useAmbientActive` (unfocused, backgrounded or Reduce Motion = no loop,
 *     opacity at rest). The gradient is never re-rendered by the loop.
 *   - Reduce Transparency: `ambient` drops to `quiet` (SYSTEM §5.5 rule 5).
 *     `active` / `critical` stay: they are a state, not a wash.
 *   - Hidden from screen readers and never a touch target. The state it shows
 *     must also be said in words by the caller (SYSTEM §5.5 rule 2).
 *
 * Light mode: the primitives are dark-designed like the rest of
 * `components/ui`; a light-mode caller passes `glow="none"` to `HeroStage` or
 * does not mount a `Glow` (the tokens' "glows are off in light mode").
 */
import React, { useEffect, useId, useRef } from 'react';
import { Animated, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { accent, glow } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';

export type GlowShape = 'radial' | 'ring';
export type GlowIntensity = 'ambient' | 'quiet' | 'active' | 'critical';
export type GlowAnimation = 'breath' | 'none';

export interface GlowProps {
  /** Diameter in points. `HeroStage` passes `glow.ambient().diameter` x its width. */
  size: number;
  /** Glow colour (a hex). Default `accent.brand`. Ignored by `critical` (always danger). */
  hue?: string;
  /** `radial` = a pool filling the disc; `ring` = a halo with a dark centre. Default `radial`. */
  shape?: GlowShape;
  /** Which `glow.*` token sets the strength. Default `ambient`. */
  intensity?: GlowIntensity;
  /** `breath` = the §3.8 ambient loop. Default `none`. */
  animated?: GlowAnimation;
  /** Position only (absolute placement by the parent); size comes from `size`. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The trailing alpha of a colour-with-alpha token string (as `withAlpha` writes it), or 0. */
export function tokenAlpha(token: string): number {
  const m = /,\s*([0-9.]+)\s*\)\s*$/.exec(token);
  return m ? Number(m[1]) : 0;
}

/** Centre alpha and colour for an intensity, read from the `glow.*` tokens. */
export function glowStop(
  intensity: GlowIntensity,
  hue: string,
): { color: string; alpha: number } {
  switch (intensity) {
    case 'quiet':
      return { color: hue, alpha: tokenAlpha(glow.ambientQuiet(hue).center) };
    case 'active':
      return { color: hue, alpha: tokenAlpha(glow.active(hue).outer) };
    case 'critical':
      return { color: accent.danger, alpha: tokenAlpha(glow.critical().outer) };
    case 'ambient':
    default:
      return { color: hue, alpha: tokenAlpha(glow.ambient(hue).center) };
  }
}

/**
 * The low point of the breath, as a multiple of the resting opacity:
 * quiet / ambient (0.12 / 0.22), so an `ambient` glow breathes between the two
 * tokens exactly as SYSTEM §3.8 step 5 specifies.
 */
export const BREATH_LOW =
  tokenAlpha(glow.ambientQuiet().center) / tokenAlpha(glow.ambient().center);

/** Gradient stops as [offset, share of the centre alpha]. */
const STOPS: Record<GlowShape, readonly (readonly [number, number])[]> = {
  // A soft pool: full at the centre, half by 45%, gone at the rim.
  radial: [
    [0, 1],
    [0.45, 0.5],
    [1, 0],
  ],
  // A halo: dark inside, brightest at ~78% of the radius, gone at the rim.
  ring: [
    [0, 0],
    [0.55, 0],
    [0.78, 1],
    [1, 0],
  ],
};

export default function Glow({
  size,
  hue = accent.brand,
  shape = 'radial',
  intensity = 'ambient',
  animated = 'none',
  style,
  testID,
}: GlowProps) {
  const reduceTransparency = useReduceTransparency();
  const ambient = useAmbientActive(animated === 'breath');
  const level = useRef(new Animated.Value(1)).current;
  const rawId = useId();
  const gid = `glow-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    level.setValue(1);
    if (!ambient) return undefined;
    const breath = Animated.loop(
      Animated.sequence([
        Animated.timing(level, {
          toValue: BREATH_LOW,
          duration: duration.ambientCycle,
          easing: easing.ambient,
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(level, {
          toValue: 1,
          duration: duration.ambientCycle,
          easing: easing.ambient,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    breath.start();
    return () => {
      breath.stop();
      level.setValue(1);
    };
  }, [ambient, level]);

  const effective: GlowIntensity =
    reduceTransparency && intensity === 'ambient' ? 'quiet' : intensity;
  const stop = glowStop(effective, hue);
  if (size <= 0 || stop.alpha <= 0) return null;

  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size }, style, styles.layer, { opacity: level }]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={gid} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            {STOPS[shape].map(([offset, share]) => (
              <Stop
                key={offset}
                offset={String(offset)}
                stopColor={stop.color}
                stopOpacity={stop.alpha * share}
              />
            ))}
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${gid})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Never above the content it sits behind; never a hit target.
  layer: { overflow: 'visible' },
});
