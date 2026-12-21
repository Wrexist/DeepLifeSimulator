/**
 * The death screen's stage: the life's own home at night, going dark
 * (immersive Stage 8, S2 M1 "the empty room", tone `solemn`).
 *
 *   scene    the Home scene `resolveHomeScene` picks for the life (the same
 *            art and mask parts HomeStage draws), or `memorial` when there is
 *            no home (homeless) or no scene is given.
 *   lights   the regions that were lit when the life ended turn OFF one by
 *            one, laptop then lamp then window, `duration.reveal` apart, on
 *            the solemn timeline `momentTimeline('solemn')` defines. A candle
 *            stays lit wherever the scene has one, in the life's mood hue.
 *   figure   the avatar at its final age stands in front as a bust on its own shadow,
 *            dimmed, not breathing.
 *   cue      `cue('death')` (a heavy haptic, no sound) fires ONCE, when the
 *            last light goes out. No motes, no loop, no drift.
 *
 * Reduce Motion: the end state at once (lights already off); the cue still
 * fires, because a haptic is not motion.
 *
 * `source` is kept for any caller with a painted image: given one, the band
 * shows that image and nothing else, exactly as before.
 *
 * Nothing here reads game state; it is given a scene, lights, a mood and a
 * face. That keeps the most crash-sensitive screen free of one more thing
 * that can throw.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { accent, colors } from '@/lib/config/theme';
import { easing } from '@/lib/config/motion';
import { HOME_SCENE_PARTS, type HomeSceneId } from '@/lib/home/homeScene';
import type { WeekGlowRegion } from '@/utils/weekPulse';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import { responsiveSpacing, scale } from '@/utils/scaling';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { MEMORIAL_LILY_INTENSITY, type GlowMaskPart } from '@/components/stage/GlowMask';
import { momentTimeline } from '@/components/stage/MomentSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

export type DeathMood = 'bleak' | 'poor' | 'fair' | 'good' | 'great';
export type DeathSceneId = HomeSceneId | 'memorial';

/** The candle's hue per mood: a good life ends in warm light, a bleak one cold. */
export const MOOD_HUE: Record<DeathMood, string> = {
  great: accent.gold,
  good: accent.warning,
  fair: colors.palette.warningLight,
  poor: colors.dark.textMuted,
  bleak: accent.muted,
};

/** The order the lights go out: the laptop, then the lamp, then the window. */
export const LIGHTS_OUT_ORDER: readonly WeekGlowRegion[] = ['screen', 'lamp', 'window'];

/** The household hue a light had while the life was lived (HomeStage's LIGHT_HUE). */
const LIGHT_HUE: Record<WeekGlowRegion, string> = {
  window: accent.warning,
  screen: accent.brand,
  lamp: accent.warning,
};

/** The candle part; it never goes out. */
const CANDLE = 'candle';

/** The dead are drawn dimmed, never as a silhouette. */
export const FIGURE_OPACITY = 0.72;

interface DeathFigure {
  source?: React.ComponentProps<typeof CharacterAvatar>['source'];
  seed?: string;
  sex?: string;
  age: number;
}

interface Props {
  /** A painted illustration. Given one, the band shows it and nothing else. */
  source?: ImageSourcePropType;
  /** Height of the painted band (only used with `source`). */
  height?: number;
  /** Drives the candle hue. */
  mood?: DeathMood;
  /** The home the life ended in. Omitted or `memorial`: the stone memorial. */
  scene?: DeathSceneId;
  /** Which regions were lit at the end of the life; they go out in order. */
  lit?: Partial<Record<WeekGlowRegion, boolean>>;
  /** The avatar at its final age, a free-standing bust in front of the scene. */
  figure?: DeathFigure;
  /** Says the scene in words (the lights are never colour-only). */
  accessibilityLabel?: string;
  testID?: string;
}

/** The mask parts of `scene` that go out, in order, given what was lit. */
export function lightsToTurnOff(
  scene: DeathSceneId,
  lit: Partial<Record<WeekGlowRegion, boolean>> | undefined,
): { region: WeekGlowRegion; part: string; source: ImageSourcePropType }[] {
  if (scene === 'memorial') return [];
  const masks = studioNightArt[scene].masks as Record<string, ImageSourcePropType>;
  const parts = HOME_SCENE_PARTS[scene];
  const out: { region: WeekGlowRegion; part: string; source: ImageSourcePropType }[] = [];
  for (const region of LIGHTS_OUT_ORDER) {
    const part = parts[region];
    // The candle stands in for the lamp in `home`; it is the one light kept.
    if (!part || part === CANDLE || !masks[part] || !lit?.[region]) continue;
    out.push({ region, part, source: masks[part] });
  }
  return out;
}

/** The bust, on its own soft shadow (no plinth: owner screenshot 2026-12-20), Home's size. */
const AVATAR_SIZE = scale(84);
/**
 * Where the scene's ground is, as a share of the art box from the top, so the
 * bust's base stands on the same line as the scene: the square memorial
 * stone's base is 76% down its canvas, the 4:3 homes' lots about 95%
 * (measured on the bakes' alpha).
 */
export const DEATH_GROUND: Record<'memorial' | 'scene', number> = { memorial: 0.76, scene: 0.95 };

function DeathHero({ source, height = scale(190), mood = 'poor', scene = 'memorial', lit, figure, accessibilityLabel, testID }: Props) {
  const reduced = useReducedMotion();
  const fire = useCue();
  const timeline = momentTimeline('solemn');

  const art = studioNightArt[scene];
  const masks = art.masks as Record<string, ImageSourcePropType>;
  const toTurnOff = lightsToTurnOff(scene, lit);
  const count = toTurnOff.length;

  const [offCount, setOffCount] = useState(0);
  const opacity = useRef(new Animated.Value(0)).current;
  const cued = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const live = useRef({ fire });
  live.current = { fire };

  const fireOnce = () => {
    if (cued.current) return;
    cued.current = true;
    live.current.fire('death');
  };

  /** The end state at once: every light out, the cue fired (Reduce Motion). */
  const settle = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    opacity.stopAnimation();
    opacity.setValue(1);
    setOffCount(count);
    fireOnce();
  };

  // One run per mount: fade the stage in, then put the lights out one by one
  // and fire the cue with the last. A death screen is mounted once per death.
  useEffect(() => {
    if (source) return undefined;
    if (reduced) {
      settle();
      return undefined;
    }
    const fade = Animated.timing(opacity, {
      toValue: 1,
      delay: timeline.stageDelay,
      duration: timeline.stageDuration,
      easing: easing.emphasized,
      useNativeDriver: true,
    });
    fade.start();
    const every = timeline.offEvery ?? 0;
    for (let i = 1; i <= count; i += 1) {
      timers.current.push(
        setTimeout(() => {
          setOffCount(i);
          if (i === count) fireOnce();
        }, timeline.landAt + every * (i - 1)),
      );
    }
    if (count === 0) timers.current.push(setTimeout(fireOnce, timeline.landAt));
    return () => {
      fade.stop();
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    // Mount-only: the lights are the life's last state and do not change while it is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The OS setting resolves asynchronously: turning Reduce Motion on mid-run
  // jumps to the end state.
  useEffect(() => {
    if (reduced && !source) settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  if (source) {
    return (
      <View style={[styles.band, { height }]} testID={testID}>
        <Image source={source} style={styles.fill} resizeMode="contain" />
      </View>
    );
  }

  const parts: GlowMaskPart[] = toTurnOff.map((l, i) => ({
    part: l.part,
    source: l.source,
    active: offCount <= i,
    hue: LIGHT_HUE[l.region],
  }));
  if (masks[CANDLE]) {
    parts.push({
      part: CANDLE,
      source: masks[CANDLE],
      active: true,
      hue: MOOD_HUE[mood],
      // On the memorial the "candle" is the lilies: a faint wash, not a flat blob.
      intensity: scene === 'memorial' ? MEMORIAL_LILY_INTENSITY : undefined,
    });
  }

  return (
    <Animated.View style={{ opacity }} testID={testID}>
      <HeroStage
        testID={testID ? `${testID}-stage` : undefined}
        source={art.base}
        masks={parts}
        size="hero"
        glow="none"
        idle="none"
        scrimEdges={false}
        accessibilityLabel={accessibilityLabel}
      >
        {figure ? (
          <View
            style={[styles.figureSlot, { bottom: STAGE_HEIGHT.hero * (1 - DEATH_GROUND[scene === 'memorial' ? 'memorial' : 'scene']) }]}
            pointerEvents="none" testID={testID ? `${testID}-figure` : undefined}>
            <View style={styles.bust}>
              <View style={[styles.avatar, { opacity: FIGURE_OPACITY }]}>
                <CharacterAvatar
                  source={figure.source}
                  seed={figure.seed}
                  sex={figure.sex}
                  age={figure.age}
                  size={AVATAR_SIZE}
                  backdrop={false}
                  figure
                />
              </View>
            </View>
          </View>
        ) : null}
      </HeroStage>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { width: '100%', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  figureSlot: { position: 'absolute', left: responsiveSpacing.sm },
  bust: { width: AVATAR_SIZE, height: AVATAR_SIZE },
  avatar: { position: 'absolute', top: 0 },
});

export default React.memo(DeathHero);
