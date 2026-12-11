/**
 * AppStage - the hero band of an in-phone app (audit/S3.md §1.2 item 2).
 *
 * A thin wrapper, built only from the world primitives:
 *
 *   - with an object (`source`): `HeroStage size="card"` holding the app's
 *     hero object (optionally `masks` lit by state: a property's windows, a
 *     coin's edge), the app's identity hue as the pool colour, and an
 *     optional `NumberHero size="large"` caption in the stage's header slot;
 *   - without one (Stocks, Statistics, Mail, Pulse; or the Bank card deck,
 *     which is drawn in code and passed as `children`): a `Glow` at `quiet`
 *     behind the `NumberHero` and the children. No disc, no box.
 *
 * Collapse on scroll: given the scaffold's `scrollY`, the stage fades out over
 * its own height and slides at half the scroll speed, so it folds under the
 * title instead of being pushed off as a block. Native driver (opacity +
 * translateY interpolations of a native `Animated.event` value). Reduce
 * Motion: no slide; the fade stays, since it is tied to the finger and is
 * not motion the player did not ask for.
 *
 * The identity hue appears here and nowhere else in the app's content
 * (S3 §1.1: launcher icon, this pool, the active segment icon).
 */
import React, { useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent, glow as glowTokens } from '@/lib/config/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing } from '@/utils/scaling';
import NumberHero, { type NumberHeroProps } from '@/components/ui/NumberHero';
import Glow from './Glow';
import HeroStage, { STAGE_HEIGHT } from './HeroStage';
import type { GlowMaskPart } from './GlowMask';

/** The stage slides at this fraction of the scroll while it fades. */
export const COLLAPSE_LAG = 0.5;

export interface AppStageProps {
  /** The app's baked hero object. Absent = a number-only stage. */
  source?: ImageSourcePropType;
  /** Maskable parts of `source`. */
  masks?: readonly GlowMaskPart[];
  /** The app's identity hue (APP_IDENTITY). Default `accent.brand`. */
  hue?: string;
  /** The caption number, always at `size="large"`. */
  number?: Omit<NumberHeroProps, 'size'>;
  /** Set when the object is content; decorative otherwise. */
  accessibilityLabel?: string;
  /** The scaffold's scroll position; drives the collapse. */
  scrollY?: Animated.Value;
  /** Content drawn in code over the pool (the Bank deck), below the number. */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function AppStage({
  source,
  masks,
  hue = accent.brand,
  number,
  accessibilityLabel,
  scrollY,
  children,
  style,
  testID,
}: AppStageProps) {
  const reducedMotion = useReducedMotion();
  const screen = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || box.width !== width || box.height !== height) setBox({ width, height });
  };

  const height = box?.height ?? STAGE_HEIGHT.card;
  const width = box?.width ?? screen.width;
  const collapse: Animated.WithAnimatedObject<ViewStyle> | null = scrollY
    ? {
        opacity: scrollY.interpolate({
          inputRange: [0, height],
          outputRange: [1, 0],
          extrapolate: 'clamp',
        }),
        transform: reducedMotion
          ? []
          : [
              {
                translateY: scrollY.interpolate({
                  inputRange: [0, height],
                  outputRange: [0, height * COLLAPSE_LAG],
                  extrapolate: 'clamp',
                }),
              },
            ],
      }
    : null;

  const caption = number ? <NumberHero {...number} size="large" /> : null;

  if (source) {
    return (
      <Animated.View testID={testID} style={[style, collapse]} onLayout={onLayout}>
        <HeroStage
          source={source}
          masks={masks}
          hue={hue}
          size="card"
          accessibilityLabel={accessibilityLabel}
          header={caption}
          testID={testID ? `${testID}-hero` : undefined}
        >
          {children}
        </HeroStage>
      </Animated.View>
    );
  }

  const poolSize = width * glowTokens.ambientQuiet(hue).diameter;
  return (
    <Animated.View
      testID={testID}
      style={[styles.bare, style, collapse]}
      onLayout={onLayout}
    >
      <View pointerEvents="none" style={styles.poolClip}>
        <Glow
          testID={testID ? `${testID}-pool` : undefined}
          size={poolSize}
          hue={hue}
          intensity="quiet"
          style={{
            position: 'absolute',
            left: (width - poolSize) / 2,
            top: (height - poolSize) / 2,
            // A number-only stage is far shorter than the pool is wide, so a
            // round pool was cut by the box into a lit band with hard top and
            // bottom edges (Stage 7 screenshots). Squash it into an ellipse
            // that fades out inside the box instead.
            transform: [{ scaleY: Math.min(1, height / poolSize) }],
          }}
        />
      </View>
      {caption ? <View style={styles.caption}>{caption}</View> : null}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bare: { position: 'relative', width: '100%', minHeight: STAGE_HEIGHT.card / 2 },
  poolClip: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  caption: { paddingHorizontal: responsiveSpacing.md, paddingVertical: responsiveSpacing.sm },
});
