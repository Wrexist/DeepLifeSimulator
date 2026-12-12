/**
 * The main menu's stage (S1 O1): the starter room, lit by the night bake.
 *
 * The first frame of the app used to be a 1 px line drawing. Now it is a dark
 * room whose window lights up: the game's promise in one picture. The stage
 * lands first (fade and a short rise), then the window mask turns on
 * `WINDOW_LIGHT_DELAY_MS` later through `GlowMask`'s own reveal. That is the
 * only glow on the screen, and it is the art's own mask, not a pool behind it.
 *
 * With a save the stage would ideally show that life's own home. The slot
 * summary (`utils/saveSlotMeta.ts`) stores name, age, money, weeks and the
 * death flag only, so the tier cannot be derived without decoding the whole
 * save, which this screen exists to avoid; `menuStageScene` is the one place
 * that decision lives, and today it is always the room.
 *
 * Reduce Motion: no entrance, the window is lit from the first frame.
 * Decorative: hidden from screen readers (the buttons say what to do).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { duration, easing } from '@/lib/config/motion';
import type { SaveSlotMeta } from '@/utils/saveSlotMeta';

/** How long after the stage lands the window lights (S1 O1: ~400 ms). */
export const WINDOW_LIGHT_DELAY_MS = duration.reveal;
/** The stage's entrance: a short rise. */
const RISE = 12;

/**
 * Which scene the menu shows for a save. The slot summary carries no housing
 * field, so every save (and no save) shows the starter room. Kept as a
 * function so a future summary field changes one line, not the screen.
 */
export function menuStageScene(_meta: SaveSlotMeta | null): 'room' {
  return 'room';
}

export interface MenuStageProps {
  /** Reduce Motion: no entrance, window already lit. */
  reduced: boolean;
  /** Entrance delay, so the stage follows the wordmark. */
  delay?: number;
}

export default function MenuStage({ reduced, delay = 0 }: MenuStageProps) {
  const [lit, setLit] = useState(reduced);
  const land = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      land.setValue(1);
      setLit(true);
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const entrance = Animated.timing(land, {
      toValue: 1,
      duration: duration.reveal,
      delay,
      easing: easing.emphasized,
      useNativeDriver: true,
    });
    entrance.start(({ finished }) => {
      if (!finished) return;
      timer = setTimeout(() => setLit(true), WINDOW_LIGHT_DELAY_MS);
    });
    return () => {
      entrance.stop();
      if (timer) clearTimeout(timer);
    };
  }, [reduced, delay, land]);

  const translateY = land.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });

  return (
    <Animated.View
      testID="menu-stage"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.stage, { opacity: land, transform: [{ translateY }] }]}
    >
      <View style={styles.inner}>
        <HeroStage
          testID="menu-stage-room"
          source={studioNightArt.room.base}
          glow="none"
          idle="none"
          masks={[{ part: 'window', source: studioNightArt.room.masks.window, active: lit }]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { width: '100%', justifyContent: 'center' },
  inner: { width: '100%' },
});
