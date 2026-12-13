/**
 * The Intro's one pinned stage (S1 O7): the same place, three chapters.
 *
 *   ch1 "A whole life"     the starter room, every light off
 *   ch2 "Small moves"      the same room, the laptop screen and the desk lamp
 *                          light (a job). The screen alone was too small a
 *                          change to read: ch1 and ch2 looked like the same
 *                          page (OSM-23).
 *   ch3 "Leave a legacy"   the family home, window lit, two generated people
 *                          on the wide plinth in front
 *
 * The player meets the Home stage's language (a lit part = that part of the
 * life is going) before they meet Home. Both scenes stay mounted and
 * crossfade on the native driver, so the screen light in ch2 and the window
 * in ch3 play `GlowMask`'s own reveal when their chapter arrives. Reduce
 * Motion: no crossfade, and `GlowMask` jumps to the end state.
 *
 * Decorative: the chapter text says everything the stage shows. The people
 * are `avatarFromSeed` faces (the game's own avatar style), replacing the
 * retired soft-3D portraits this screen used to ship on its own.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import VectorAvatar from '@/components/avatar/VectorAvatar';
import { avatarFromSeed } from '@/lib/avatar/random';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing } from '@/utils/scaling';

export type IntroChapter = 0 | 1 | 2;

export interface IntroStageState {
  scene: 'room' | 'home';
  windowLit: boolean;
  screenLit: boolean;
  lampLit: boolean;
  /** The two people on the plinth. */
  family: boolean;
}

/** What the stage shows in each chapter. Pure, so the beats are testable. */
export function introStageState(chapter: number): IntroStageState {
  if (chapter >= 2) return { scene: 'home', windowLit: true, screenLit: false, lampLit: false, family: true };
  if (chapter === 1) return { scene: 'room', windowLit: false, screenLit: true, lampLit: true, family: false };
  return { scene: 'room', windowLit: false, screenLit: false, lampLit: false, family: false };
}

/** The generated pair: a parent and the heir who carries on. */
export const INTRO_FAMILY = [
  { seed: 'intro-parent', sex: 'female' as const, age: 52 },
  { seed: 'intro-heir', sex: 'male' as const, age: 22 },
];

const ART_HEIGHT = STAGE_HEIGHT.hero;
/** The plinth-wide bake (square): slab base ~64.5% down, top face front ~58% (HeirPicker). */
const PLINTH_BASE = 0.645;
const PLINTH_FRONT = 0.58;
/** The plinth's size as a share of the art box height. */
const PLINTH_SHARE = 1.1;
/** A figure, as a share of the art box height. */
const FIGURE_SHARE = 0.34;

function Family() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== width) setWidth(w);
  };
  const configs = useMemo(() => INTRO_FAMILY.map((p) => avatarFromSeed(p.seed, p.sex)), []);
  const plinth = Math.min(width || ART_HEIGHT * PLINTH_SHARE, ART_HEIGHT * PLINTH_SHARE);
  const plinthTop = ART_HEIGHT - plinth * PLINTH_BASE;
  const plinthLeft = ((width || plinth) - plinth) / 2;
  const feet = plinthTop + plinth * PLINTH_FRONT;
  const figure = Math.round(ART_HEIGHT * FIGURE_SHARE);
  return (
    <View testID="intro-stage-family" pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Image
        source={studioNightArt.plinthWide.base}
        resizeMode="contain"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
        style={{ position: 'absolute', width: plinth, height: plinth, top: plinthTop, left: plinthLeft }}
      />
      <View style={[styles.row, { top: feet - figure, height: figure }]}>
        {INTRO_FAMILY.map((person, i) => (
          <View key={person.seed} testID={`intro-family-${person.seed}`}>
            <VectorAvatar
              config={configs[i]}
              sex={person.sex}
              age={person.age}
              size={i === 0 ? figure : Math.round(figure * 0.92)}
              circular
            />
          </View>
        ))}
      </View>
    </View>
  );
}

export default function IntroStage({ chapter }: { chapter: number }) {
  const reduced = useReducedMotion();
  const state = introStageState(chapter);
  const home = state.scene === 'home';
  // 0 = the room, 1 = the home.
  const mix = useRef(new Animated.Value(home ? 1 : 0)).current;

  useEffect(() => {
    const target = home ? 1 : 0;
    if (reduced) {
      mix.setValue(target);
      return undefined;
    }
    const fade = Animated.timing(mix, {
      toValue: target,
      duration: duration.reveal,
      easing: easing.standard,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [home, reduced, mix]);

  const roomMasks = studioNightArt.room.masks;
  const homeMasks = studioNightArt.home.masks;
  const roomOpacity = mix.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <View
      testID="intro-stage"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.stage}
    >
      <Animated.View style={{ opacity: roomOpacity }} testID="intro-stage-room-layer">
        <HeroStage
          testID="intro-stage-room"
          source={studioNightArt.room.base}
          glow="none"
          idle="none"
          masks={[
            { part: 'window', source: roomMasks.window, active: !home && state.windowLit },
            { part: 'screen', source: roomMasks.screen, active: !home && state.screenLit },
            { part: 'lamp', source: roomMasks.lamp, active: !home && state.lampLit },
          ]}
        />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: mix }]} testID="intro-stage-home-layer">
        <HeroStage
          testID="intro-stage-home"
          source={studioNightArt.home.base}
          glow="none"
          idle="none"
          masks={[{ part: 'window', source: homeMasks.window, active: home && state.windowLit }]}
        >
          {state.family ? <Family /> : null}
        </HeroStage>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { width: '100%' },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: responsiveSpacing.sm,
  },
});
