/**
 * StageHotspots - the lit parts of a baked scene as buttons (Immersive 2
 * IM1-01). Home's window, screen and lamp are the reference consumer.
 *
 * Drop it into `HeroStage`'s `children` slot: it fills the art box, and the
 * art inside that box is drawn `contain`, so hit boxes are placed from the
 * mask bounds through the same fit (`layoutHotspots`, 44 pt minimum, no two
 * parts answering to one point). Each hotspot is a transparent `Pressable`
 * with `accessibilityRole="button"` and a label naming what it opens.
 *
 * Press feedback: while a LIT part is held, its own mask is drawn once more
 * over it, tinted, so that light brightens (pressed is a state; it lasts the
 * hold and never loops). An unlit part does not brighten: light means state,
 * and a dark window is not made to glow by touching it; it gets the quiet
 * pressed fill instead. On activate,
 * `cue('select')` (a selection tick: something is about to open). Native
 * driver, opacity only. Reduce Motion: the brighten is instant, no fade.
 *
 * Accessibility: with `sceneLabel`, the scene itself is one `image` element
 * carrying that label and one `accessibilityActions` entry per hotspot, so a
 * screen reader user can open any part from the scene without hunting for a
 * small box. The hotspot buttons stay reachable too.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { duration, easing } from '@/lib/config/motion';
import { colors, withAlpha } from '@/lib/config/theme';
import { responsiveBorderRadius } from '@/utils/scaling';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import { layoutHotspots, paintOrder, SCENE_ASPECT, type MaskBounds } from '@/lib/home/sceneHotspots';

/** Opacity of the extra tinted mask drawn over a lit part while it is held. */
export const PRESS_GLOW = 0.3;

export interface StageHotspot {
  /** Stable id (also the accessibility action name and the testID suffix). */
  key: string;
  /** What a tap opens, as the button's name ("Open work"). */
  label: string;
  hint?: string;
  /** The part's mask bounds, 0-1 of the art canvas. */
  bounds: MaskBounds;
  /** The part's mask, for the press brighten. */
  mask?: ImageSourcePropType;
  /** The part is lit now; only a lit part brightens on press. */
  lit: boolean;
  /** The part's light colour. */
  hue: string;
  onActivate: () => void;
}

export interface StageHotspotsProps {
  hotspots: readonly StageHotspot[];
  /** Width / height of the art canvas. Default: the Home scenes' 4:3. */
  aspect?: number;
  /** The scene in words; when set, the scene element carries the actions. */
  sceneLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface HotspotButtonProps {
  spot: StageHotspot;
  rect: { left: number; top: number; width: number; height: number };
  level: Animated.Value;
  reduced: boolean;
  onActivate: (spot: StageHotspot) => void;
  testID: string;
}

function HotspotButton({ spot, rect, level, reduced, onActivate, testID }: HotspotButtonProps) {
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const to = (value: number) => {
    anim.current?.stop();
    if (reduced) {
      level.setValue(value);
      return;
    }
    anim.current = Animated.timing(level, {
      toValue: value,
      duration: value === 1 ? duration.press : duration.fast,
      easing: value === 1 ? easing.standard : easing.exit,
      useNativeDriver: true,
    });
    anim.current.start();
  };
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spot.label}
      accessibilityHint={spot.hint}
      onPressIn={spot.lit && spot.mask ? () => to(1) : undefined}
      onPressOut={spot.lit && spot.mask ? () => to(0) : undefined}
      onPress={() => onActivate(spot)}
      // A lit part answers the hold with its own light (above). An unlit part
      // is not lit by a touch (light means state): it gets the quiet press
      // fill every other control has, and nothing more.
      style={({ pressed }) => [styles.target, rect, pressed && !(spot.lit && spot.mask) ? styles.pressedQuiet : null]}
    />
  );
}

export default function StageHotspots({
  hotspots,
  aspect = SCENE_ASPECT,
  sceneLabel,
  style,
  testID = 'stage-hotspots',
}: StageHotspotsProps) {
  const reduced = useReducedMotion();
  const fire = useCue();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const levels = useRef(new Map<string, Animated.Value>()).current;
  const levelFor = (key: string) => {
    let v = levels.get(key);
    if (!v) {
      v = new Animated.Value(0);
      levels.set(key, v);
    }
    return v;
  };

  const rects = useMemo(
    () => (box ? layoutHotspots(hotspots.map((h) => h.bounds), box.width, box.height, aspect) : []),
    [hotspots, box, aspect],
  );
  const order = useMemo(() => paintOrder(rects), [rects]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || box.width !== width || box.height !== height) setBox({ width, height });
  };

  const activate = (spot: StageHotspot) => {
    // Navigation is a routine tap: silent (owner rule; jury B P2-3).
    fire('press', { key: `hotspot:${spot.key}` });
    spot.onActivate();
  };

  const onAction = (e: AccessibilityActionEvent) => {
    const spot = hotspots.find((h) => h.key === e.nativeEvent.actionName);
    if (spot) activate(spot);
  };

  return (
    <View testID={testID} pointerEvents="box-none" style={[styles.fill, style]} onLayout={onLayout}>
      {sceneLabel ? (
        <View
          testID={`${testID}-scene`}
          pointerEvents="none"
          style={styles.fill}
          accessible
          accessibilityRole="image"
          accessibilityLabel={sceneLabel}
          accessibilityActions={hotspots.map((h) => ({ name: h.key, label: h.label }))}
          onAccessibilityAction={onAction}
        />
      ) : null}
      {hotspots.map((spot) =>
        spot.lit && spot.mask ? (
          <Animated.View
            key={`glow-${spot.key}`}
            testID={`${testID}-${spot.key}-press`}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.fill, { opacity: levelFor(spot.key) }]}
          >
            <Image
              source={spot.mask}
              tintColor={spot.hue}
              resizeMode="contain"
              resizeMethod="resize"
              fadeDuration={0}
              accessible={false}
              style={[styles.image, { opacity: PRESS_GLOW }]}
            />
          </Animated.View>
        ) : null,
      )}
      {order.map((i) => {
        const spot = hotspots[i];
        const rect = rects[i];
        if (!spot || !rect || rect.width <= 0 || rect.height <= 0) return null;
        return (
          <HotspotButton
            key={spot.key}
            spot={spot}
            rect={rect}
            level={levelFor(spot.key)}
            reduced={reduced}
            onActivate={activate}
            testID={`${testID}-${spot.key}`}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  image: { width: '100%', height: '100%' },
  target: { position: 'absolute' },
  pressedQuiet: { backgroundColor: withAlpha(colors.dark.text, 0.08), borderRadius: responsiveBorderRadius.md },
});
