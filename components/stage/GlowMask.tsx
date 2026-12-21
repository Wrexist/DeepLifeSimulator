/**
 * GlowMask - a baked object whose named parts light up (SYSTEM §4.1
 * `GlowMask`, bake contract in `art/studio-night/README.md`).
 *
 * The studio-night bake ships, for an asset `<id>` with glow parts,
 * `<id>.webp` and one `<id>.mask.<part>.webp` per part: WHITE RGB everywhere,
 * alpha = that part's coverage, registered pixel for pixel with the image. So
 * no shader is needed: an `Image` of the mask with `tintColor` IS the lit
 * part (tint replaces the white, keeps the alpha), and a blurred copy of the
 * same mask is its outer glow. Home's room is the reference consumer: window =
 * the home is fine, screen = a job or study, lamp = a close bond, each toggled
 * by game state through `parts[].active`.
 *
 * Layers, bottom to top, all in the same frame with the same `resizeMode` so
 * they stay registered:
 *
 *   base image
 *   per part, in one native-driven opacity wrapper:
 *     halo  - the mask on a QUARTER-size `Image` with `blurRadius`, scaled 4x
 *     lit   - the mask at full size, `tintColor = hue`, opacity intensity x 0.85
 *
 * Why the quarter-size `blurRadius` copy and not an SVG blur: `blurRadius` is
 * core `Image` on iOS and Android with no new dependency, and a quarter-size
 * box makes Android (`resizeMethod="resize"`) decode and box-blur 1/16 of the
 * pixels, which is what makes the halo cheap on a mid-range device; the 4x
 * upscale adds softness for free. `react-native-svg` filters cannot tint a
 * raster with `tintColor`, are the newest and least-proven part of that
 * library, and would put an `<Image>` inside an SVG per part. The baked
 * pre-blurred `<id>.glow.<part>.webp` SYSTEM mentions is not produced by the
 * bake; if it ever is, it replaces the halo source and nothing else changes.
 *
 * Motion: a part turning on fades in over `duration.reveal` /
 * `easing.emphasized` (the "watch it light up" tier); off over
 * `duration.fast` / `easing.exit`. Native driver, opacity only. A part MOUNTS
 * at its final state: the reveal plays on a change, not on every screen
 * visit (a moment that wants the reveal mounts with `active: false` and flips
 * it). Reduce Motion or `transition="instant"`: no animation.
 * Reduce Transparency: no halo, the lit part only.
 *
 * Decorative by default (hidden from screen readers); with an
 * `accessibilityLabel` the frame becomes one `image` element. What a lit part
 * MEANS must also be said in words by the caller (SYSTEM §5.5 rule 2).
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  View,
  type ImageResizeMode,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';

/** Share of the part's intensity the lit (sharp) layer is drawn at (SYSTEM §4.1). */
export const LIT_SHARE = 0.85;
/** Share of the part's intensity the blurred halo is drawn at. */
export const HALO_SHARE = 0.7;
/** The halo is decoded and blurred at 1 / HALO_DOWNSAMPLE of the frame, then scaled back up. */
export const HALO_DOWNSAMPLE = 4;
/** `blurRadius` on the quarter-size halo (about 4x that on the full-size frame). */
export const HALO_BLUR_RADIUS = 4;

export interface GlowMaskPart {
  /** The bake's part name (`window`, `screen`, `lamp`, ...). Also the React key. */
  part: string;
  /** `<id>.mask.<part>.webp` (or `<id>.mask.webp` for "the whole object"). */
  source: ImageSourcePropType;
  /** Lit or not. The only prop game state should drive. */
  active: boolean;
  /** Part colour. Default: the `GlowMask` `hue`. */
  hue?: string;
  /** 0-1. Default 1, or the part kind's lower default (`PART_INTENSITY`). */
  intensity?: number;
}

export interface GlowMaskProps {
  /** The baked object, `<id>.webp`. */
  base: ImageSourcePropType;
  /** Its maskable parts. An empty list renders the base alone. */
  parts: readonly GlowMaskPart[];
  /** Default hue for every part. Default `accent.brand`. */
  hue?: string;
  /** `reveal` (default) animates on/off; `instant` jumps. */
  transition?: 'reveal' | 'instant';
  /** Default `contain`; every layer uses the same mode so they stay registered. */
  resizeMode?: ImageResizeMode;
  /** Set only when the object is content, not decoration. */
  accessibilityLabel?: string;
  /** The frame. Every layer fills it. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * How strongly a part is tinted, by kind (owner screenshot 2026-12-20: the
 * clinic monitor drew as an opaque green rectangle). A mask is the part's
 * whole surface, so a full-strength tint paints over the bake's own detail:
 * a screen became a flat slab of colour and an interior window lost the city
 * behind it. Surfaces take a low wash, so the painted screen or view reads
 * through with a little light on it (the Apps phone's
 * `SCREEN_TINT_INTENSITY` 0.3 is the reference). `default` is what a part
 * gets when the caller names no intensity; `max` bounds an explicit one.
 * Point lights (lamp, led, candle, seal, gem...) are small and keep full strength.
 */
export const PART_INTENSITY: Readonly<Record<string, { default: number; max: number }>> = {
  screen: { default: 0.3, max: 0.4 },
  backdrop: { default: 0.3, max: 0.4 },
  window: { default: 0.45, max: 0.6 },
  vault: { default: 0.45, max: 0.6 },
};

/**
 * The memorial stone's `candle` part is the lilies laid at its foot (the
 * regenerated stone has no candle; `scripts/art/derive-masks.mjs`). A full
 * tint drew them as one flat pale blob, so it is lit as a faint wash.
 */
export const MEMORIAL_LILY_INTENSITY = 0.3;

function clamp01(n: number | undefined): number {
  if (n === undefined || Number.isNaN(n)) return 1;
  return Math.max(0, Math.min(1, n));
}

/** The intensity a part is drawn at: its caller's value, else its kind's default, within its kind's bound. */
export function partIntensity(part: Pick<GlowMaskPart, 'part' | 'intensity'>): number {
  const kind = PART_INTENSITY[part.part];
  if (!kind) return clamp01(part.intensity);
  const asked = part.intensity === undefined || Number.isNaN(part.intensity) ? kind.default : clamp01(part.intensity);
  return Math.min(asked, kind.max);
}

interface MaskLayerProps {
  part: GlowMaskPart;
  hue: string;
  instant: boolean;
  halo: boolean;
  resizeMode: ImageResizeMode;
  testID?: string;
}

function MaskLayer({ part, hue, instant, halo, resizeMode, testID }: MaskLayerProps) {
  const target = part.active ? 1 : 0;
  const level = useRef(new Animated.Value(target)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (instant) {
      level.setValue(target);
      return undefined;
    }
    const fade = Animated.timing(level, {
      toValue: target,
      duration: target === 1 ? duration.reveal : duration.fast,
      easing: target === 1 ? easing.emphasized : easing.exit,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [target, instant, level]);

  const tint = part.hue ?? hue;
  const intensity = partIntensity(part);
  const prefix = testID ? `${testID}-${part.part}` : undefined;

  return (
    <Animated.View
      testID={prefix}
      pointerEvents="none"
      style={[styles.absolute, { opacity: level }]}
    >
      {halo ? (
        <View style={[styles.absolute, styles.center]}>
          <Image
            testID={prefix ? `${prefix}-halo` : undefined}
            source={part.source}
            tintColor={tint}
            blurRadius={HALO_BLUR_RADIUS}
            resizeMode={resizeMode}
            resizeMethod="resize"
            fadeDuration={0}
            style={[styles.halo, { opacity: intensity * HALO_SHARE }]}
          />
        </View>
      ) : null}
      <Image
        testID={prefix ? `${prefix}-lit` : undefined}
        source={part.source}
        tintColor={tint}
        resizeMode={resizeMode}
        resizeMethod="resize"
        fadeDuration={0}
        style={[styles.fill, { opacity: intensity * LIT_SHARE }]}
      />
    </Animated.View>
  );
}

export default function GlowMask({
  base,
  parts,
  hue = accent.brand,
  transition = 'reveal',
  resizeMode = 'contain',
  accessibilityLabel,
  style,
  testID,
}: GlowMaskProps) {
  const reducedMotion = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const instant = reducedMotion || transition === 'instant';
  const labelled = !!accessibilityLabel;

  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={style}
      accessible={labelled}
      accessibilityRole={labelled ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!labelled}
      importantForAccessibility={labelled ? 'yes' : 'no-hide-descendants'}
    >
      <Image
        testID={testID ? `${testID}-base` : undefined}
        source={base}
        resizeMode={resizeMode}
        resizeMethod="resize"
        fadeDuration={0}
        style={styles.fill}
      />
      {parts.map((part) => (
        <MaskLayer
          key={part.part}
          part={part}
          hue={hue}
          instant={instant}
          halo={!reduceTransparency}
          resizeMode={resizeMode}
          testID={testID}
        />
      ))}
    </View>
  );
}

const QUARTER = `${100 / HALO_DOWNSAMPLE}%` as const;

const ABSOLUTE = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  absolute: ABSOLUTE,
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  halo: {
    width: QUARTER,
    height: QUARTER,
    transform: [{ scale: HALO_DOWNSAMPLE }],
  },
});
