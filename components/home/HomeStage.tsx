/**
 * HomeStage - Home's zone 1: the life as one lit place (immersive Stage 5,
 * S1 "Home target: the life stage").
 *
 *   HeroStage size="hero" with scrimEdges (no card, no border): the scene
 *   `resolveHomeScene` picks for the life's housing, its window / screen /
 *   lamp lit by game state through GlowMask parts (window = home and rent are
 *   fine, screen = a job or study, lamp = somebody close). The avatar stands
 *   as a free-standing bust in front of the lot's front-left corner, on the
 *   same ground line as the scene's own contact shadow (tap -> details); the
 *   caption at the right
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
 *
 * Immersive 2 Stage B:
 *   - The household stands together (IM2 W3, IM3-08): with a partner or
 *     children, the player stays front and centre at full size, and the
 *     partner and up to two children stand smaller and a step BEHIND (a "+N"
 *     counts the rest), each bust on its own soft shadow. No plinth under
 *     anybody (owner screenshot 2026-12-20: busts sunk into a disc read as
 *     pasted on). Existing art and existing state, said in words in
 *     the scene label, the car in use included. The car in use is drawn
 *     beside the household, smaller than the people, from an ORIGINAL generic
 *     studio-night bake (`car-sedan`, or `motorbike` for a motorcycle; no
 *     badge or brand cue), its lamps lit because it is yours. Static: no
 *     animation, so Reduce Motion changes nothing. It stays at the lower left
 *     with the household, away from the net worth caption, and its name is
 *     in the scene label. An empty household is exactly the old look.
 *   - The week pulse marks what changed (`weekReaction`, IM3-02); a cold week
 *     dims the region it names (the window for arrears, the screen for a lost
 *     job) for one pulse.
 *   - Net worth counts when a week moves it by 1% or more, landing with the
 *     HUD cash (IM3-07); a tap on it lands the count and still opens the
 *     breakdown. Reduce Motion: no count.
 *   - The lit parts are buttons (`StageHotspots`, IM1-01): window -> housing,
 *     screen -> Work (or Education), lamp -> Family. The scene element then
 *     carries the label and one accessibility action per part.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { duration, easing, nextWeek as nextWeekMotion } from '@/lib/config/motion';
import { tier3, textCaps } from '@/lib/config/hierarchy';
import {
  HOME_SCENE_PARTS,
  SEASON_WORDS,
  resolveHomeScene,
  homeIdentityLine,
  seasonStripId,
  type HomeSceneId,
} from '@/lib/home/homeScene';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useScreenFocused } from '@/hooks/useAmbientActive';
import { setHomeStageVisible, useWeekPulse, type WeekGlowRegion } from '@/utils/weekPulse';
import { formatMoney } from '@/utils/moneyFormatting';
import { responsiveSpacing, scale } from '@/utils/scaling';
import HeroStage, { CONTACT_SHADOW_SPACE, PARALLAX_OBJECT, STAGE_HEIGHT } from '@/components/stage/HeroStage';
import StageHotspots, { type StageHotspot } from '@/components/stage/StageHotspots';
import { SCENE_ASPECT, containFrame, hotspotTarget, sceneHotspots, type HotspotTarget } from '@/lib/home/sceneHotspots';
import {
  describeHousehold,
  householdEmpty,
  householdKey,
  selectHousehold,
  type HomeHousehold,
} from '@/lib/home/homeHousehold';
import { childFigureScale } from '@/lib/family/familyPortrait';
import { childParentSources } from '@/lib/avatar/family';
import { currentCareerOf } from '@/lib/careers/promotionState';
import { countStressfulEducations } from '@/lib/education/educationStress';
import { useLandingCount, weekShareCounts } from '@/hooks/useLandingCount';
import Glow from '@/components/stage/Glow';
import GlowMask, { type GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import NumberHero from '@/components/ui/NumberHero';
import MotionPressable from '@/components/ui/MotionPressable';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import { RECAP_CASH_LABEL } from '@/components/homeMoneyLabels';

export interface HomeStageProps {
  onOpenDetails?: () => void;
  onOpenNetWorth?: () => void;
  /** A lit part was tapped: open what it means. Without it the scene has no hotspots. */
  onOpenHotspot?: (target: HotspotTarget) => void;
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
/**
 * The player's bust. Without a plinth under it the whole box is the figure,
 * so it is drawn a little larger than the 72 pt face that used to stand on
 * one, still well under the scene's height.
 */
export const AVATAR_SIZE = scale(84);
/**
 * The household group: the player in front, the partner and children a step
 * behind (their shadows sit `HOUSEHOLD_BACK_STEP` higher), all inside one box
 * this wide, so the slot and the car beside it keep a fixed footprint.
 */
export const HOUSEHOLD_WIDTH = scale(168);
export const HOUSEHOLD_BACK_STEP = scale(10);
/** Household figures stand at this share of the player's size. */
export const HOUSEHOLD_SCALE = 0.8;
/** Horizontal offsets of the back-row figures from the group's centre, in group widths. */
const PARTNER_OFFSET = 0.27;
const CHILD_OFFSETS = [-0.27, -0.38] as const;
/**
 * The household's vehicle (`car-sedan` / `motorbike`, 512 x 512 heroes). Its
 * box is a little wider than the player, so the drawn car (75% of the canvas
 * wide, 41% high) stays LOWER than the people. `VEHICLE_GROUND` is where its
 * wheels touch in the canvas (measured on the art reset's renders, the lowest
 * row more than 2% solid; the bakes were 0.709 and 0.787), so the wheels land
 * on the slot's floor, the busts' ground line.
 */
export const VEHICLE_SIZE = scale(88);
/** How far below the art box the household's floor sits: the whole gutter. */
export const AVATAR_SLOT_DROP = CONTACT_SHADOW_SPACE.hero;
const VEHICLE_GROUND = { car: 0.717, motorcycle: 0.781 } as const;
/**
 * The season strip (4:1; 1080 x 270 since the art reset, 720 x 180 baked, IM2
 * W15): its ground runs from 32/180 to 157/180 of its canvas (the importer
 * stands the generated slab on 157/180). It spans the scene's drawn width and its ground ends
 * half way into the stage's contact-shadow gutter, in front of the lot.
 */
const STRIP_ASPECT = 720 / 180;
const STRIP_GROUND_BOTTOM = 157 / 180;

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
  profile: GameState['userProfile'] | undefined;
  sex: string | undefined;
  age: number;
  /** Equipped Legacy Pass cosmetics: frame -> avatar ring colour, theme -> glow tint (as IdentityCard). */
  frameColor: string | null;
  themeColor: string | null;
  weeksLived: number;
  ownsHome: boolean;
  employed: boolean;
  studying: boolean;
  ownsComputer: boolean;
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
    weeksLived: typeof s?.weeksLived === 'number' && Number.isFinite(s.weeksLived) ? s.weeksLived : 0,
    ownsHome: !!s?.realEstate?.some((p) => p?.owned && p.currentResidence === true),
    employed: !!currentCareerOf(s),
    studying: countStressfulEducations(s?.educations) > 0,
    ownsComputer: (s?.items ?? []).some((item) => item?.id === 'computer' && item.owned),
  };
}

const householdEqual = (a: HomeHousehold, b: HomeHousehold) => householdKey(a) === householdKey(b);

const NET_WORTH_COUNTS = weekShareCounts(nextWeekMotion.cash.countUpShare);

interface Flash {
  /** The mask part the pulse layer draws (kept after it ends so the fade-out keeps its shape). */
  part: string | null;
  on: boolean;
  /** A 'cold' pulse: this region is held dark for its length. */
  cold: WeekGlowRegion | null;
}

export default function HomeStage({ onOpenDetails, onOpenNetWorth, onOpenHotspot, scrollY }: HomeStageProps) {
  const view = useGameSelector(selectStage, shallowEqual);
  const household = useGameSelector(selectHousehold, householdEqual);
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
  const [flash, setFlash] = useState<Flash>({ part: null, on: false, cold: null });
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
      setFlash((f) => ({ ...f, on: false, cold: null }));
    };
    if (tone === 'cold') {
      setFlash((f) => ({ ...f, on: false, cold: region }));
      timer.current = setTimeout(end, duration.reveal);
      return;
    }
    const part = regionParts[region];
    if (part && masks[part]) {
      setFlash({ part, on: true, cold: null });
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
    const lit = view[region] && flash.cold !== region;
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

  // ---- Net worth: counts when a week moved it by 1% or more (IM3-07).
  const worthCount = useLandingCount({
    value: view.netWorth,
    step: view.weeksLived,
    counts: NET_WORTH_COUNTS,
    reducedMotion: reduced,
    durationMs: nextWeekMotion.cash.duration,
  });

  const caption = (
    <>
      <NumberHero
        size="large"
        label="Net worth"
        value={view.netWorth}
        countUp={worthCount.counting}
        from={worthCount.counting ? worthCount.from : undefined}
        countDuration={nextWeekMotion.cash.duration}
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
              onPress={() => {
                // A tap lands a running count and still opens the breakdown.
                worthCount.skip();
                onOpenNetWorth();
              }}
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

  // ---- The household standing together (IM2 W3, IM3-08).
  const withHousehold = !householdEmpty(household);
  const people = !!household.partner || household.children.length > 0;
  const parentSources = useMemo(
    () =>
      childParentSources({
        userProfile: view.profile,
        relationships: household.partner
          ? [{ type: household.partner.role, name: household.partner.name, gender: household.partner.gender }]
          : [],
      }),
    [view.profile, household.partner],
  );

  const playerFace = (
    <>
      {/* Paid cosmetics travel with the face (Stage 5 review S3): the equipped
          theme tints a quiet pool behind it, the frame rings it (all four
          sides, Hard Rule #7). */}
      {view.themeColor ? (
        <Glow
          size={AVATAR_SIZE * 1.6}
          hue={view.themeColor}
          intensity="quiet"
          style={[styles.avatarTheme, people ? { left: (HOUSEHOLD_WIDTH - AVATAR_SIZE * 1.6) / 2 } : null]}
          testID="home-stage-avatar-theme"
        />
      ) : null}
      <View
        style={[
          styles.avatar,
          people ? { left: (HOUSEHOLD_WIDTH - AVATAR_SIZE) / 2, top: HOUSEHOLD_BACK_STEP } : null,
          view.frameColor ? [styles.avatarFrame, { borderColor: view.frameColor }] : null,
        ]}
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
          figure
        />
      </View>
    </>
  );

  // The back row's bases sit one step above the player's.
  const backFeet = AVATAR_SIZE;
  const backAdult = Math.round(AVATAR_SIZE * HOUSEHOLD_SCALE);
  const backFigure = (key: string, size: number, offset: number, face: React.ReactNode) => (
    <View
      key={key}
      testID={`home-stage-household-${key}`}
      pointerEvents="none"
      style={[
        styles.figure,
        {
          width: size,
          height: size,
          top: backFeet - size,
          left: HOUSEHOLD_WIDTH / 2 + HOUSEHOLD_WIDTH * offset - size / 2,
        },
      ]}
    >
      {face}
    </View>
  );

  const vehicle = household.car ? (
    <GlowMask
      testID="home-stage-vehicle"
      base={(household.car.kind === 'motorcycle' ? studioNightArt.motorbike : studioNightArt.carSedan).base}
      parts={[
        {
          part: 'lamp',
          source: (household.car.kind === 'motorcycle' ? studioNightArt.motorbike : studioNightArt.carSedan).masks.lamp,
          active: true,
          hue: LIGHT_HUE.lamp,
        },
      ]}
      transition="instant"
      style={[styles.vehicle, { marginBottom: -VEHICLE_SIZE * (1 - VEHICLE_GROUND[household.car.kind]) }]}
    />
  ) : null;

  const avatar = people ? (
    <View style={styles.household} testID="home-stage-household">
      {/* Behind the player, smaller: the partner to the right, the children to the left. */}
      {household.partner
        ? backFigure(
            'partner',
            backAdult,
            PARTNER_OFFSET,
            <CharacterAvatar
              seed={household.partner.id}
              sex={household.partner.gender || 'female'}
              age={household.partner.age || 25}
              size={backAdult}
              figure
            />,
          )
        : null}
      {household.children.map((child, i) => {
        const size = Math.round(backAdult * childFigureScale(child.age));
        return backFigure(
          `child-${child.id}`,
          size,
          CHILD_OFFSETS[i] ?? CHILD_OFFSETS[CHILD_OFFSETS.length - 1],
          <CharacterAvatar
            seed={child.id}
            sex={child.gender || 'male'}
            age={Math.floor(child.age)}
            size={size}
            parents={parentSources}
            figure
          />,
        );
      })}
      {household.moreChildren > 0 ? (
        <Text
          testID="home-stage-household-more"
          style={styles.more}
          maxFontSizeMultiplier={textCaps.body}
          accessible={false}
          importantForAccessibility="no"
        >
          {`+${household.moreChildren}`}
        </Text>
      ) : null}
      {playerFace}
    </View>
  ) : (
    <View style={styles.solo} testID="home-stage-solo">
      {playerFace}
    </View>
  );


  // ---- The season, static along the front of the lot (IM2 W15). It is the
  // calendar's season (state), so it is said in words too.
  const stripId = seasonStripId(view.weeksLived);
  const sceneFrame = containFrame(stageWidth, STAGE_HEIGHT.hero, SCENE_ASPECT);
  const stripHeight = sceneFrame.width / STRIP_ASPECT;
  const strip = (
    <Image
      testID="home-stage-season"
      source={studioNightArt[stripId].base}
      resizeMode="contain"
      resizeMethod="resize"
      fadeDuration={0}
      accessible={false}
      style={{
        position: 'absolute',
        left: sceneFrame.left,
        width: sceneFrame.width,
        height: stripHeight,
        top: STAGE_HEIGHT.hero + CONTACT_SHADOW_SPACE.hero / 2 - stripHeight * STRIP_GROUND_BOTTOM,
      }}
    />
  );

  // ---- The lit parts as buttons (IM1-01).
  const sceneWords = `${view.sceneLabel}. Season: ${SEASON_WORDS[stripId]}.`;
  const sceneLabel = withHousehold ? `${sceneWords} ${describeHousehold(household)}` : sceneWords;
  const hotspots: StageHotspot[] = onOpenHotspot
    ? sceneHotspots(view.sceneId)
        .filter((h) => !!masks[h.part])
        .map((h) => {
          const target = hotspotTarget(h.region, view);
          return {
            key: h.region,
            label: target.label,
            bounds: h.bounds,
            mask: masks[h.part],
            lit: view[h.region] && flash.cold !== h.region,
            hue: LIGHT_HUE[h.region],
            onActivate: () => onOpenHotspot(target),
          };
        })
    : [];
  const hotspotsOn = hotspots.length > 0;
  const hotspotShift =
    scrollY && !reduced
      ? {
          transform: [
            {
              translateY: scrollY.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [-PARALLAX_OBJECT, 0, PARALLAX_OBJECT],
                extrapolate: 'extend',
              }),
            },
          ],
        }
      : null;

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
        accessibilityLabel={hotspotsOn ? undefined : sceneLabel}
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
        {/* Inside the same parallax as the art, so the strip stays on the lot
            and a box stays on its part. */}
        <Animated.View pointerEvents="box-none" style={[styles.fill, hotspotShift]}>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.fill}
          >
            {strip}
          </View>
          {hotspotsOn ? (
            <StageHotspots testID="home-stage-hotspots" hotspots={hotspots} sceneLabel={sceneLabel} />
          ) : null}
        </Animated.View>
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
          {/* Beside the household, outside the details button: the words are
              in the scene label, so the drawing itself is decorative. */}
          {vehicle}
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
  // The household stands IN FRONT of the lot, at its front-left edge: the
  // busts' bases land on the floor of the contact-shadow gutter, the ground
  // line the scene's own shadow falls on, so they read as standing in front
  // of the model rather than pasted over it; the slot hugs the stage's left
  // edge, where the contain-framed scene leaves a margin.
  avatarSlot: { position: 'absolute', left: 0, bottom: -AVATAR_SLOT_DROP, flexDirection: 'row', alignItems: 'flex-end' },
  vehicle: { width: VEHICLE_SIZE, height: VEHICLE_SIZE, marginLeft: -responsiveSpacing.sm },
  // The bust's base is the box's bottom (BustAvatar normalises every bust to it).
  solo: { width: AVATAR_SIZE, height: AVATAR_SIZE },
  avatar: { position: 'absolute', top: 0, left: 0 },
  avatarFrame: { borderWidth: 2, borderRadius: AVATAR_SIZE },
  avatarTheme: { position: 'absolute', top: -AVATAR_SIZE * 0.3, left: (AVATAR_SIZE - AVATAR_SIZE * 1.6) / 2 },
  household: { width: HOUSEHOLD_WIDTH, height: AVATAR_SIZE + HOUSEHOLD_BACK_STEP },
  figure: { position: 'absolute' },
  more: {
    ...tier3,
    position: 'absolute',
    left: 0,
    bottom: 0,
    color: colors.dark.textSecondary,
  },
  captionSlot: { alignItems: 'flex-start' },
  identity: { ...tier3, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
});
