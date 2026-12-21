/**
 * HeroStage - the lit object on its ambient pool (SYSTEM §4.1 `HeroStage`).
 *
 * The scene container the immersive screens are built on: Home's room, an
 * app's hero object, a celebration's prize. Composition, back to front:
 *
 *   1. the ambient pool: one `Glow` (`glow.ambient` / `ambientQuiet`),
 *      diameter `glow.ambient().diameter` x the stage width, centred
 *      `centerY` down the stage, clipped to the stage box;
 *   2. `scrimEdges`: `scrim.stageTop` / `stageBottom` through `ImageScrim`,
 *      so the clipped pool melts into the canvas instead of ending in a box;
 *   3. `header`: the overlay number / title slot ABOVE the art, in flow
 *      (Home's "NET WORTH $1,500 / name, age, job" in the concept frame:
 *      a `NumberHero` or a `SceneHeader`). It is NOT hidden from screen
 *      readers: it is the content;
 *   4. the art box (height by `size`): an optional `glow.active` ring, then
 *      the baked art - a plain `Image`, or a `GlowMask` when `masks` are
 *      given (Home: window / screen / lamp lit by game state) - under the
 *      drift and parallax transforms;
 *   5. `children`: an overlay over the art box (the avatar on its plinth, a
 *      badge), absolutely filled, `box-none` so it can hold a button;
 *   6. a contact-shadow gutter under the art, so the bake's contact shadow is
 *      never cropped and a card can overlap the stage's bottom edge (the
 *      concept's lead `DepthCard e2`) without covering the object.
 *
 * Motion: `idle="drift"` is SceneCard's 2 pt / 1% drift on the native driver,
 * gated by `useAmbientActive` (one ambient loop per stage; the pool itself is
 * static so the stage costs at most ONE loop, SYSTEM §5.1 rule 6).
 * `parallax` takes a ScrollView `scrollY`: the object moves at 0.15x, the
 * pool at 0.05x. Reduce Motion: no drift, no parallax, static pool.
 * Reduce Transparency: the pool drops to `quiet` (inside `Glow`).
 *
 * Decorative by default: the pool and the art are hidden from screen
 * readers; pass `accessibilityLabel` when the object is content.
 *
 * Android: the art `Image` uses `resizeMethod="resize"` so a 720-1080 px scene is
 * decoded at the stage's size, and `fadeDuration={0}`.
 *
 * Light mode: dark-designed like `components/ui`; a light-mode caller passes
 * `glow="none"`.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent, glow as glowTokens, scrim } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing, scale } from '@/utils/scaling';
import ImageScrim from '@/components/ui/ImageScrim';
import Glow from './Glow';
import GlowMask, { type GlowMaskPart } from './GlowMask';

export type HeroStageSize = 'hero' | 'card' | 'thumb';
export type HeroStageGlow = 'ambient' | 'quiet' | 'none';

/** Art-box heights per size (SYSTEM §4.1). */
export const STAGE_HEIGHT: Record<HeroStageSize, number> = {
  hero: scale(220),
  card: scale(120),
  thumb: scale(56),
};

/** Room under the art for the bake's contact shadow (and an overlapping card's lip). */
export const CONTACT_SHADOW_SPACE: Record<HeroStageSize, number> = {
  hero: responsiveSpacing.md,
  card: responsiveSpacing.sm,
  thumb: 0,
};

/** SceneCard's idle drift: 2 pt up, 1% larger, over one ambient half-cycle. */
export const DRIFT_RISE = 2;
export const DRIFT_SCALE = 1.01;
/** Scroll-linked depth: object and pool move at these fractions of scrollY. */
export const PARALLAX_OBJECT = 0.15;
export const PARALLAX_GLOW = 0.05;

export interface HeroStageProps {
  /**
   * The baked 3x transparent WebP. `null` draws no object: the stage is only
   * the light and the overlay (a bust or a pet standing on its own shadow,
   * owner screenshots 2026-12-20: no plinth under people or pets).
   */
  source: ImageSourcePropType | null;
  /** Maskable parts of `source` (`<id>.mask.<part>.webp`); renders a `GlowMask`. */
  masks?: readonly GlowMaskPart[];
  /** Pool and mask colour. Default `accent.brand`; a scene may pass its identity hue. */
  hue?: string;
  /** Art-box height preset. Default `hero`. */
  size?: HeroStageSize;
  /** Pool strength. Default `ambient` for `hero`, `quiet` otherwise. */
  glow?: HeroStageGlow;
  /** Adds the `glow.active` ring behind the object. */
  active?: boolean;
  /** Default `drift` for `hero`, `none` otherwise. */
  idle?: 'drift' | 'none';
  /** A ScrollView `scrollY` (native-driven `Animated.event`). */
  parallax?: Animated.Value;
  /** Fade the stage's top and bottom into the canvas. Default `true`. */
  scrimEdges?: boolean;
  /** Overlay number / title slot above the art (NumberHero, SceneHeader). */
  header?: React.ReactNode;
  /** Set only when the object is content; decorative (hidden) otherwise. */
  accessibilityLabel?: string;
  /** Overlay slot over the art box (avatar, badge). */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function scrollFactor(value: Animated.Value, factor: number) {
  return value.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-factor, 0, factor],
    extrapolate: 'extend',
  });
}

export default function HeroStage({
  source,
  masks,
  hue = accent.brand,
  size = 'hero',
  glow,
  active = false,
  idle,
  parallax,
  scrimEdges = true,
  header,
  accessibilityLabel,
  children,
  style,
  testID,
}: HeroStageProps) {
  const screen = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const pool: HeroStageGlow = glow ?? (size === 'hero' ? 'ambient' : 'quiet');
  const idleMode = idle ?? (size === 'hero' ? 'drift' : 'none');
  const reducedMotion = useReducedMotion();
  const ambient = useAmbientActive(idleMode === 'drift');
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    drift.setValue(0);
    if (!ambient) return undefined;
    const motion = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: duration.ambientCycle,
          easing: easing.ambient,
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: duration.ambientCycle,
          easing: easing.ambient,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    motion.start();
    return () => {
      motion.stop();
      drift.setValue(0);
    };
  }, [ambient, drift]);

  const artHeight = STAGE_HEIGHT[size];
  const gutter = CONTACT_SHADOW_SPACE[size];
  const width = box?.width ?? screen.width;
  const height = box?.height ?? artHeight + gutter;
  const token = glowTokens.ambient(hue);
  const poolSize = width * token.diameter;
  const useParallax = !!parallax && !reducedMotion;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (!box || box.width !== w || box.height !== h) setBox({ width: w, height: h });
  };

  const objectTransform = [
    ...(idleMode === 'drift'
      ? [
          { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -DRIFT_RISE] }) },
          { scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1, DRIFT_SCALE] }) },
        ]
      : []),
    ...(useParallax && parallax
      ? [{ translateY: scrollFactor(parallax, PARALLAX_OBJECT) }]
      : []),
  ];

  const labelled = !!accessibilityLabel;
  const art = !source ? null : masks && masks.length > 0 ? (
    <GlowMask
      base={source}
      parts={masks}
      hue={hue}
      style={styles.fill}
      testID={testID ? `${testID}-mask` : undefined}
    />
  ) : (
    <Image
      testID={testID ? `${testID}-art` : undefined}
      source={source}
      resizeMode="contain"
      resizeMethod="resize"
      fadeDuration={0}
      style={styles.fill}
    />
  );

  return (
    <View testID={testID} style={[styles.stage, style]} onLayout={onLayout}>
      {pool !== 'none' ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.poolClip,
            useParallax && parallax
              ? { transform: [{ translateY: scrollFactor(parallax, PARALLAX_GLOW) }] }
              : null,
          ]}
        >
          <Glow
            testID={testID ? `${testID}-pool` : undefined}
            size={poolSize}
            hue={hue}
            intensity={pool}
            style={{
              position: 'absolute',
              left: (width - poolSize) / 2,
              top: height * token.centerY - poolSize / 2,
            }}
          />
        </Animated.View>
      ) : null}
      {scrimEdges && pool !== 'none' ? (
        // Decorative, like the pool: hidden from screen readers. The wrapper
        // fills the stage box, so the bottom scrim anchors exactly as before.
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.absolute}
          testID={testID ? `${testID}-scrims` : undefined}
        >
          <View pointerEvents="none" style={[styles.absolute, styles.flip]}>
            <ImageScrim
              height={scrim.stageTop.extent}
              strength={scrim.stageTop.toAlpha}
              color={scrim.stageTop.color}
            />
          </View>
          <ImageScrim
            height={scrim.stageBottom.extent}
            strength={scrim.stageBottom.toAlpha}
            color={scrim.stageBottom.color}
          />
        </View>
      ) : null}
      {header ? <View style={styles.header}>{header}</View> : null}
      <View style={{ height: artHeight }}>
        {active ? (
          <View pointerEvents="none" style={[styles.absolute, styles.center]}>
            <Glow
              testID={testID ? `${testID}-active` : undefined}
              size={artHeight}
              hue={hue}
              shape="ring"
              intensity="active"
            />
          </View>
        ) : null}
        {art ? (
        <Animated.View
          pointerEvents="none"
          accessible={labelled}
          accessibilityRole={labelled ? 'image' : undefined}
          accessibilityLabel={accessibilityLabel}
          accessibilityElementsHidden={!labelled}
          importantForAccessibility={labelled ? 'yes' : 'no-hide-descendants'}
          style={[styles.fill, objectTransform.length ? { transform: objectTransform } : null]}
        >
          {art}
        </Animated.View>
        ) : labelled ? (
          <View
            pointerEvents="none"
            accessible
            accessibilityRole="image"
            accessibilityLabel={accessibilityLabel}
            style={styles.fill}
          />
        ) : null}
        {children ? (
          <View pointerEvents="box-none" style={styles.absolute}>
            {children}
          </View>
        ) : null}
      </View>
      {gutter > 0 ? <View style={{ height: gutter }} /> : null}
    </View>
  );
}

const ABSOLUTE = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  absolute: ABSOLUTE,
  stage: { position: 'relative', width: '100%' },
  // The pool is wider than the stage (1.4x); clip it to the stage box and let
  // the edge scrims hide the cut. Children are NOT inside this clip.
  poolClip: { ...ABSOLUTE, overflow: 'hidden' },
  flip: { transform: [{ scaleY: -1 }] },
  header: { paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.sm },
  center: { alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
});
