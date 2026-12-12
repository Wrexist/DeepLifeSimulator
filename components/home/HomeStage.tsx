/**
 * HomeStage - Home's zone 1: the life as one lit place (immersive Stage 5,
 * S1 "Home target: the life stage").
 *
 *   HeroStage size="hero" with scrimEdges (no card, no border): the scene
 *   `resolveHomeScene` picks for the life's housing, its window / screen /
 *   lamp lit by game state through GlowMask parts (window = home and rent are
 *   fine, screen = a job or study, lamp = somebody close). The avatar stands
 *   on the plinth at the lower left (tap -> details); the caption at the right
 *   is NET WORTH, the same `netWorth()` the HUD and IdentityCard show, with
 *   last week's cash change and one identity line under it (tap -> breakdown).
 *
 * Motion. Idle drift and parallax are HeroStage's (drift gated by
 * `useAmbientActive`, parallax from the feed's `scrollY`). A scene change
 * (moving house) crossfades the old bake out over `duration.reveal`. A Next
 * Week pulse (`useWeekPulse`) lights its named region for ONE reveal, or for a
 * 'cold' week dims the window for that pulse; a scene without that region
 * gets a single glow breath (quiet -> ambient -> quiet, SYSTEM 3.8 step 5).
 * Nothing here loops. Reduce Motion: static (no crossfade, no pulse).
 *
 * Accessibility: the scene is one image whose label says every light in
 * words, including lights this scene cannot draw (SYSTEM 5.5 rule 2).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent, colors, glow as glowTokens } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { tier3, textCaps } from '@/lib/config/hierarchy';
import { HOME_SCENE_PARTS, resolveHomeScene, homeIdentityLine, type HomeSceneId } from '@/lib/home/homeScene';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useScreenFocused } from '@/hooks/useAmbientActive';
import { setHomeStageVisible, useWeekPulse, type WeekGlowRegion } from '@/utils/weekPulse';
import { formatMoney } from '@/utils/moneyFormatting';
import { responsiveSpacing, scale } from '@/utils/scaling';
import HeroStage, { CONTACT_SHADOW_SPACE, STAGE_HEIGHT } from '@/components/stage/HeroStage';
import Glow from '@/components/stage/Glow';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import NumberHero from '@/components/ui/NumberHero';
import MotionPressable from '@/components/ui/MotionPressable';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import { RECAP_CASH_LABEL } from '@/components/homeMoneyLabels';

export interface HomeStageProps {
  onOpenDetails?: () => void;
  onOpenNetWorth?: () => void;
  scrollY?: Animated.Value;
}

/** Warm household light (window, lamp, candle) and the screen's own blue. */
export const LIGHT_HUE: Record<WeekGlowRegion, string> = {
  window: accent.warning,
  screen: accent.brand,
  lamp: accent.warning,
};

/** The extra mask layer a week pulse lights over its region. */
export const PULSE_PART = 'pulse';

const REGIONS: readonly WeekGlowRegion[] = ['window', 'screen', 'lamp'];
export const AVATAR_SIZE = scale(72);
const PLINTH_SIZE = scale(104);
/** The plinth bake's top face sits about 45% down its canvas; its base ends near 70%. */
const PLINTH_FACE = 0.45;
const PLINTH_BASE = 0.7;
const PLINTH_TOP = AVATAR_SIZE - PLINTH_SIZE * PLINTH_FACE;

interface StageView {
  sceneId: HomeSceneId;
  window: boolean;
  screen: boolean;
  lamp: boolean;
  sceneLabel: string;
  netWorth: number;
  weekCash: number | null;
  identity: string;
  name: string;
  profile: unknown;
  sex: string | undefined;
  age: number;
  /** Equipped Legacy Pass cosmetics: frame -> avatar ring colour, theme -> glow tint (as IdentityCard). */
  frameColor: string | null;
  themeColor: string | null;
}

function selectStage(s: GameState): StageView {
  const scene = resolveHomeScene(s);
  const profile = s?.userProfile;
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || '';
  const weekCash = s?.weekResult?.netChange;
  return {
    sceneId: scene.sceneId,
    window: scene.lights.window,
    screen: scene.lights.screen,
    lamp: scene.lights.lamp,
    sceneLabel: scene.accessibilityLabel,
    netWorth: canonicalNetWorth(s),
    weekCash: typeof weekCash === 'number' && Number.isFinite(weekCash) ? weekCash : null,
    identity: homeIdentityLine(s),
    name,
    profile,
    sex: profile?.sex || profile?.gender,
    age: s?.date?.age ?? 0,
    frameColor: (s?.equippedCosmetics?.frame && getCosmetic(s.equippedCosmetics.frame)?.color) || null,
    themeColor: (s?.equippedCosmetics?.theme && getCosmetic(s.equippedCosmetics.theme)?.color) || null,
  };
}

interface Flash {
  /** The mask part the pulse layer draws (kept after it ends so the fade-out keeps its shape). */
  part: string | null;
  on: boolean;
  /** A 'cold' pulse: the window is held dark for its length. */
  cold: boolean;
}

export default function HomeStage({ onOpenDetails, onOpenNetWorth, scrollY }: HomeStageProps) {
  const view = useGameSelector(selectStage, shallowEqual);
  const reduced = useReducedMotion();
  const focused = useScreenFocused();
  const pulse = useWeekPulse();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);

  const art = studioNightArt[view.sceneId];
  const masks = art.masks as Record<string, ImageSourcePropType>;
  const regionParts = HOME_SCENE_PARTS[view.sceneId];

  // The week toast stays quiet while this stage is on screen.
  useEffect(() => {
    setHomeStageVisible(focused);
    return () => setHomeStageVisible(false);
  }, [focused]);

  // ---- Week pulse: one reveal, never a loop.
  const [flash, setFlash] = useState<Flash>({ part: null, on: false, cold: false });
  const breath = useRef(new Animated.Value(0)).current;
  const handledSeq = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const breathAnim = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    breathAnim.current?.stop();
  }, []);

  useEffect(() => {
    if (!pulse || handledSeq.current === pulse.seq) return;
    handledSeq.current = pulse.seq;
    // Off screen (another tab, app in background) the week has nothing to
    // light here; the pulse is consumed, not deferred (review N2).
    if (!focused) return;
    const { region, tone } = pulse.reaction;
    if (!region || reduced) return;
    if (timer.current) clearTimeout(timer.current);
    const end = () => {
      timer.current = null;
      setFlash((f) => ({ ...f, on: false, cold: false }));
    };
    if (tone === 'cold') {
      setFlash((f) => ({ ...f, on: false, cold: true }));
      timer.current = setTimeout(end, duration.reveal);
      return;
    }
    const part = regionParts[region];
    if (part && masks[part]) {
      setFlash({ part, on: true, cold: false });
      timer.current = setTimeout(end, duration.reveal);
      return;
    }
    // The scene cannot draw that light: one breath of the pool instead.
    breath.stopAnimation();
    breath.setValue(0);
    breathAnim.current?.stop();
    breathAnim.current = Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: duration.reveal, easing: easing.emphasized, useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: duration.reveal, easing: easing.exit, useNativeDriver: true }),
    ]);
    breathAnim.current.start();
    // regionParts / masks follow view.sceneId, read at pulse time on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulse, reduced, breath, focused]);

  // ---- Scene change: crossfade the old bake out.
  const lastScene = useRef<{ id: HomeSceneId; base: ImageSourcePropType }>({ id: view.sceneId, base: art.base });
  const [leaving, setLeaving] = useState<ImageSourcePropType | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (lastScene.current.id === view.sceneId) return undefined;
    const old = lastScene.current.base;
    lastScene.current = { id: view.sceneId, base: art.base };
    if (reduced) {
      setLeaving(null);
      return undefined;
    }
    setLeaving(old);
    fade.setValue(1);
    const out = Animated.timing(fade, {
      toValue: 0,
      duration: duration.reveal,
      easing: easing.standard,
      useNativeDriver: true,
    });
    out.start(() => setLeaving(null));
    return () => out.stop();
  }, [view.sceneId, art.base, reduced, fade]);

  // ---- The lights.
  const parts: GlowMaskPart[] = [];
  for (const region of REGIONS) {
    const part = regionParts[region];
    if (!part || !masks[part]) continue;
    const lit = view[region] && !(region === 'window' && flash.cold);
    parts.push({ part, source: masks[part], active: lit, hue: LIGHT_HUE[region] });
  }
  if (parts.length > 0) {
    const pulsePart = flash.part && masks[flash.part] ? flash.part : parts[0].part;
    parts.push({ part: PULSE_PART, source: masks[pulsePart], active: flash.on, hue: accent.warning });
  }

  const stageWidth = width ?? screen.width;
  const stageHeight = STAGE_HEIGHT.hero + CONTACT_SHADOW_SPACE.hero;
  // The caption sits in flow above the art, so the breath pool starts below it.
  const [headerHeight, setHeaderHeight] = useState(0);
  const pool = glowTokens.ambient();
  const poolSize = stageWidth * pool.diameter;
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== width) setWidth(w);
  };

  const caption = (
    <>
      <NumberHero
        size="large"
        label="Net worth"
        value={view.netWorth}
        delta={view.weekCash !== null ? { value: view.weekCash, caption: RECAP_CASH_LABEL.toLowerCase() } : undefined}
      />
      <Text style={styles.identity} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
        {view.identity}
      </Text>
    </>
  );
  const worthLabel = `Net worth ${formatMoney(view.netWorth)}${
    view.weekCash !== null ? `, ${RECAP_CASH_LABEL.toLowerCase()} ${view.weekCash >= 0 ? '+' : '-'}${formatMoney(Math.abs(view.weekCash))}` : ''
  }. ${view.identity}`;

  // The caption rides HeroStage's in-flow `header` slot ABOVE the art (its
  // documented place for a number). Drawn over the art it sat on the scene's
  // buildings and the identity line broke across them (Stage 5 screenshots).
  const header = (
    <View style={styles.captionSlot} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
      {onOpenNetWorth ? (
            <MotionPressable
              testID="home-stage-networth"
              onPress={onOpenNetWorth}
              accessibilityLabel={worthLabel}
              accessibilityHint="Opens the net worth breakdown"
            >
              {caption}
            </MotionPressable>
          ) : (
            <View testID="home-stage-networth">{caption}</View>
          )}
    </View>
  );

  const avatar = (
    <View style={styles.plinth}>
      <Image
        source={studioNightArt.plinth.base}
        style={styles.plinthArt}
        resizeMode="contain"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
      />
      {/* Paid cosmetics travel with the face (Stage 5 review S3): the equipped
          theme tints a quiet pool behind it, the frame rings it (all four
          sides, Hard Rule #7). */}
      {view.themeColor ? (
        <Glow
          size={AVATAR_SIZE * 1.6}
          hue={view.themeColor}
          intensity="quiet"
          style={styles.avatarTheme}
          testID="home-stage-avatar-theme"
        />
      ) : null}
      <View
        style={[styles.avatar, view.frameColor ? [styles.avatarFrame, { borderColor: view.frameColor }] : null]}
        pointerEvents="none"
        testID={view.frameColor ? 'home-stage-avatar-frame' : undefined}
      >
        <CharacterAvatar
          source={view.profile as React.ComponentProps<typeof CharacterAvatar>['source']}
          seed={view.name}
          sex={view.sex}
          age={view.age}
          size={AVATAR_SIZE}
          alive
        />
      </View>
    </View>
  );

  return (
    <View testID="home-stage" style={styles.root} onLayout={onLayout}>
      {/* The single-breath pool, behind the stage (the stage has no fill). */}
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.breathClip, { top: headerHeight, height: stageHeight, opacity: breath }]}
        testID="home-stage-breath"
      >
        <Glow
          size={poolSize}
          hue={accent.warning}
          intensity="quiet"
          style={{
            position: 'absolute',
            left: (stageWidth - poolSize) / 2,
            top: stageHeight * pool.centerY - poolSize / 2,
          }}
        />
      </Animated.View>
      <HeroStage
        testID="home-stage-scene"
        source={art.base}
        masks={parts}
        size="hero"
        scrimEdges
        header={header}
        idle="drift"
        parallax={scrollY}
        accessibilityLabel={view.sceneLabel}
      >
        {leaving ? (
          <Animated.Image
            testID="home-stage-leaving"
            source={leaving}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            style={[styles.fill, { opacity: fade }]}
          />
        ) : null}
        <View style={styles.avatarSlot} pointerEvents="box-none">
          {onOpenDetails ? (
            <MotionPressable
              testID="home-stage-avatar"
              onPress={onOpenDetails}
              accessibilityLabel={view.name ? `${view.name}, details` : 'Your details'}
              accessibilityHint="Opens your details"
            >
              {avatar}
            </MotionPressable>
          ) : (
            <View testID="home-stage-avatar">{avatar}</View>
          )}
        </View>
      </HeroStage>
    </View>
  );
}

const ABSOLUTE = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  root: { position: 'relative', width: '100%' },
  breathClip: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fill: { ...ABSOLUTE, width: '100%', height: '100%' },
  avatarSlot: { position: 'absolute', left: responsiveSpacing.sm, bottom: 0 },
  // The avatar's feet land on the plinth's top face.
  plinth: { width: PLINTH_SIZE, height: PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE, alignItems: 'center' },
  plinthArt: { position: 'absolute', left: 0, top: PLINTH_TOP, width: PLINTH_SIZE, height: PLINTH_SIZE },
  avatar: { position: 'absolute', top: 0 },
  avatarFrame: { borderWidth: 2, borderRadius: AVATAR_SIZE },
  avatarTheme: { position: 'absolute', top: -AVATAR_SIZE * 0.3, left: (PLINTH_SIZE - AVATAR_SIZE * 1.6) / 2 },
  captionSlot: { alignItems: 'flex-start' },
  identity: { ...tier3, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
});
