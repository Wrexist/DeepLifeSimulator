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
 *     which is drawn in code and passed as `children`): the `NumberHero` and
 *     the children on the plain surface. No pool, no disc, no box - a glow
 *     behind a number is decoration (plain pass, 2026-12).
 *
 * Collapse on scroll: given the scaffold's `scrollY`, the stage fades out over
 * its own height and slides at half the scroll speed, so it folds under the
 * title instead of being pushed off as a block. Native driver (opacity +
 * translateY interpolations of a native `Animated.event` value). Reduce
 * Motion: no slide; the fade stays, since it is tied to the finger and is
 * not motion the player did not ask for.
 *
 * The slide happens INSIDE a clip the size of the stage's own slot. Without
 * it the lagging stage slid down past its slot into the content below, and
 * the Bank's "$0" balance showed through the translucent Deposit / Withdraw
 * buttons ("$0eposit", acceptance P1-6). The clip is on the stage, so every
 * app that takes an AppStage gets it.
 *
 * The identity hue appears here and nowhere else in the app's content
 * (S3 §1.1: launcher icon, this pool, the active segment icon).
 */
import React, { useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent } from '@/lib/config/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing } from '@/utils/scaling';
import NumberHero, { type NumberHeroProps } from '@/components/ui/NumberHero';
import HeroStage, { STAGE_HEIGHT } from './HeroStage';
import type { GlowMaskPart } from './GlowMask';

/** The stage slides at this fraction of the scroll while it fades. */
export const COLLAPSE_LAG = 0.5;

export interface AppStageProps {
  /** The app's baked hero object. Absent = a number-only stage. */
  source?: ImageSourcePropType;
  /** Maskable parts of `source`. */
  masks?: readonly GlowMaskPart[];
  /**
   * The app's identity hue (APP_IDENTITY). Default `accent.brand`. Lights the
   * object's pool when there is an object; a number-only stage draws none.
   */
  hue?: string;
  /** The caption number, always at `size="large"`. */
  number?: Omit<NumberHeroProps, 'size'>;
  /** Set when the object is content; decorative otherwise. */
  accessibilityLabel?: string;
  /** The scaffold's scroll position; drives the collapse. */
  scrollY?: Animated.Value;
  /** Content drawn in code (the Bank deck), below the number. */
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
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || box.width !== width || box.height !== height) setBox({ width, height });
  };

  const height = box?.height ?? STAGE_HEIGHT.card;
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
      <View testID={testID} style={[styles.clip, style]} onLayout={onLayout}>
        <Animated.View testID={testID ? `${testID}-collapse` : undefined} style={collapse}>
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
      </View>
    );
  }

  return (
    <View testID={testID} style={[styles.bare, styles.clip, style]} onLayout={onLayout}>
      <Animated.View testID={testID ? `${testID}-collapse` : undefined} style={collapse}>
        {caption ? <View style={styles.caption}>{caption}</View> : null}
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The collapse slide stays inside the stage's own slot (P1-6).
  clip: { overflow: 'hidden' },
  bare: { position: 'relative', width: '100%', minHeight: STAGE_HEIGHT.card / 2 },
  caption: { paddingHorizontal: responsiveSpacing.md, paddingVertical: responsiveSpacing.sm },
});
