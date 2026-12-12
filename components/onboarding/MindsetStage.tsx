/**
 * Choose Perks' Mindset stage (S1 O6): the player's own character on the
 * slate plinth, and the chosen Mindset as the colour of the light behind it.
 *
 * A Mindset is a temperament, not an object, so it gets no prop. Picking one
 * relights the character the player just built: the light pool behind the
 * avatar crossfades to that Mindset's identity hue (`mindsetHues.ts`) over
 * `duration.reveal`. With no Mindset there is no light at all: the glow means
 * "a Mindset is chosen", it is not decoration. Reduce Motion: the light
 * changes at once. No loop runs here; the avatar is drawn without its idle
 * blink.
 *
 * The face is the onboarding draft's (`avatar` / `avatarId`, the same source
 * Customize's portrait stage renders), at the scenario's starting age.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { colors } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { tier4 } from '@/lib/config/hierarchy';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing, scale } from '@/utils/scaling';

const THEME = colors.dark;

/** The avatar on this stage (S1 O6: "96 pt"). */
export const MINDSET_AVATAR_SIZE = scale(96);
/** Plinth at the Home / Customize plinth-to-avatar ratio (104 : 72). */
const PLINTH_SIZE = Math.round(MINDSET_AVATAR_SIZE * (104 / 72));
/** The plinth bake's top face sits about 45% down its canvas; its base ends near 70%. */
const PLINTH_TOP = MINDSET_AVATAR_SIZE - PLINTH_SIZE * 0.45;
const FIGURE_HEIGHT = PLINTH_TOP + PLINTH_SIZE * 0.7;
/** The light pool's diameter. Its rim fades to nothing, and nothing clips it. */
// Wide enough to reach past the avatar's plate; at 170 the light sat behind
// the face and changed the frame by less than one colour step.
export const MINDSET_POOL_SIZE = scale(260);
/** Room above the avatar so the pool's rim lands inside the stage box. */
const POOL_HEADROOM = Math.max(0, MINDSET_POOL_SIZE / 2 - MINDSET_AVATAR_SIZE / 2);

export interface MindsetStageProps {
  /** The muted Mindset hue (`mindsetHue(id)`), or null for no Mindset. */
  hue: string | null;
  /** Encoded AvatarConfig from the onboarding draft. */
  avatar?: string;
  /** Portrait id from the onboarding draft. */
  avatarId?: string;
  sex?: string | null;
  age?: number;
  /** One left-aligned line under the stage (the chosen Mindset, or a prompt). */
  caption: string;
  testID?: string;
}

interface Layers {
  prev: string | null;
  next: string | null;
}

export default function MindsetStage({ hue, avatar, avatarId, sex, age = 25, caption, testID = 'mindset-stage' }: MindsetStageProps) {
  const reducedMotion = useReducedMotion();
  const [layers, setLayers] = useState<Layers>({ prev: null, next: hue });
  const fade = useRef(new Animated.Value(1)).current;
  const mounted = useRef(false);

  // A new hue becomes the front layer; the old one stays behind it to fade out.
  useEffect(() => {
    setLayers((cur) => (cur.next === hue ? cur : { prev: cur.next, next: hue }));
  }, [hue]);

  // Before paint, start the crossfade from the old light (the stage MOUNTS at
  // its final state; only a change animates).
  useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    if (reducedMotion) {
      fade.setValue(1);
      return undefined;
    }
    fade.setValue(0);
    const anim = Animated.timing(fade, {
      toValue: 1,
      duration: duration.reveal,
      easing: easing.emphasized,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [layers, reducedMotion, fade]);

  const poolTop = MINDSET_AVATAR_SIZE / 2 - MINDSET_POOL_SIZE / 2;
  const layer = (layerHue: string | null, opacity: Animated.AnimatedInterpolation<number> | Animated.Value, key: string) =>
    layerHue ? (
      <Animated.View key={key} pointerEvents="none" style={[styles.pool, { top: poolTop, opacity }]}>
        <Glow testID={`${testID}-light-${key}`} size={MINDSET_POOL_SIZE} hue={layerHue} intensity="active" />
      </Animated.View>
    ) : null;

  return (
    <View testID={testID} style={styles.wrap}>
      <View
        style={styles.stage}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <View style={styles.figure}>
          {layer(layers.prev, fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), 'prev')}
          {layer(layers.next, fade, 'next')}
          <Image
            source={studioNightArt.plinth.base}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            style={styles.plinth}
          />
          <View style={styles.avatar}>
            <CharacterAvatar
              source={{ avatar, avatarId }}
              sex={sex}
              age={age}
              size={MINDSET_AVATAR_SIZE}
              circular
            />
          </View>
        </View>
      </View>
      <Text style={styles.caption} testID={`${testID}-caption`}>
        {caption}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: responsiveSpacing.xs,
  },
  stage: {
    alignItems: 'center',
    paddingTop: POOL_HEADROOM,
  },
  figure: {
    width: PLINTH_SIZE,
    height: FIGURE_HEIGHT,
    alignItems: 'center',
  },
  pool: {
    position: 'absolute',
    left: (PLINTH_SIZE - MINDSET_POOL_SIZE) / 2,
    width: MINDSET_POOL_SIZE,
    height: MINDSET_POOL_SIZE,
  },
  plinth: {
    position: 'absolute',
    left: 0,
    top: PLINTH_TOP,
    width: PLINTH_SIZE,
    height: PLINTH_SIZE,
  },
  avatar: {
    width: MINDSET_AVATAR_SIZE,
    height: MINDSET_AVATAR_SIZE,
  },
  caption: {
    ...tier4,
    color: THEME.textSecondary,
  },
});
