/**
 * FamilyStage - the family portrait (immersive Stage 6, S2 §2 L3 "Target: the
 * family portrait"; Florence's diegetic gesture).
 *
 *   The wide studio-night plinth (`studioNightArt.plinthWide`) as a low stage,
 *   ~180 pt tall (140 on short screens). The player stands centre-left with
 *   the partner or spouse beside them; the children stand in front, oldest
 *   first, each sized by age (`childFigureScale`: half an adult at birth,
 *   full height at 18). Faces are the same `CharacterAvatar` the rest of the
 *   app uses, children with their inherited `parents`.
 *
 *   The lamp: ONE warm pool behind the figures. It is `glow.ambient` when
 *   anybody in the life is close (`familyLampOn`, the `closeCircle` rule
 *   Home's lamp uses) and `glow.ambientQuiet` otherwise. The light sets its
 *   own hue (warm), not the scene's. The state is also said in words in the
 *   stage's accessibility label (SYSTEM 5.5 rule 2).
 *
 *   The caption (household mood and the small row) rides the `header` slot
 *   ABOVE the art; nothing is ever drawn over the figures.
 *
 * Motion (presentation only, native driver): a member who arrives slides on
 * (translateX 24 -> 0 with a fade, `duration.reveal`); a member who leaves
 * fades off in place, and the row closes up (and opens up for an arrival)
 * through one `LayoutAnimation` of the same length. Figures are keyed by
 * relationship / child id so React keeps each one's identity. The first
 * render never animates. Nothing loops. Reduce Motion: arrivals and
 * departures jump to their end state.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  LayoutAnimation,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { accent, colors } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing, scale } from '@/utils/scaling';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import MotionPressable from '@/components/ui/MotionPressable';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { childFigureScale, orderChildrenByAge } from '@/lib/family/familyPortrait';
import type { ParentSources } from '@/lib/avatar/family';

/** Arrival travel in pt (the same 24 pt the Sheet enters with). */
export const ARRIVAL_TRAVEL = 24;
/** Stage heights: the designed one, and the one for short screens. */
export const FAMILY_STAGE_HEIGHT = scale(180);
export const FAMILY_STAGE_HEIGHT_SMALL = scale(140);
/** Below this window height the stage takes its short size. */
const SHORT_SCREEN = 700;
/** An adult figure, as a share of the stage height. */
const ADULT_SHARE = 0.42;
/**
 * The plinth-wide bake (512x512): its visible slab runs 37%-65% down the
 * canvas, the back of the top face sits near 44% and its front near 58%.
 */
const PLINTH_BASE = 0.645;
const PLINTH_BACK = 0.44;
const PLINTH_FRONT = 0.58;
/** The plinth is at most this many stage-heights wide. */
const PLINTH_ASPECT = 2.1;

export interface FamilyStagePlayer {
  name: string;
  profile: unknown;
  sex: string | undefined;
  age: number;
}

export interface FamilyStagePerson {
  id: string;
  name: string;
  gender?: string;
  age?: number;
}

export interface FamilyStageChild {
  id: string;
  name: string;
  gender?: string;
  age: number;
}

export interface FamilyStageProps {
  player: FamilyStagePlayer;
  /** The spouse, or the partner when there is no spouse. */
  partner: FamilyStagePerson | null;
  /** The children (named `kids` so it is not React's `children`). */
  kids: readonly FamilyStageChild[];
  /** Whose faces the children inherit (`childParentSources`). */
  parentSources: ParentSources;
  /** Somebody in the life is close: the lamp is lit. */
  lampOn: boolean;
  /** No partner: a dashed silhouette stands beside the player. */
  showSilhouette?: boolean;
  /** A child figure was tapped: the existing child detail. */
  onPressChild?: (childId: string) => void;
  /** The caption slot above the art. */
  header?: React.ReactNode;
  testID?: string;
}

type Figure =
  | { key: string; role: 'partner'; person: FamilyStagePerson }
  | { key: string; role: 'child'; person: FamilyStageChild };

function figureList(partner: FamilyStagePerson | null, children: readonly FamilyStageChild[]): Figure[] {
  const out: Figure[] = [];
  if (partner) out.push({ key: partner.id, role: 'partner', person: partner });
  for (const child of children) out.push({ key: child.id, role: 'child', person: child });
  return out;
}

function arrivalAnimation() {
  return LayoutAnimation.create(duration.reveal, 'easeInEaseOut', 'opacity');
}

/** Animate the next layout (rows opening up / closing). Never throws. */
function animateNextLayout() {
  try {
    LayoutAnimation.configureNext(arrivalAnimation());
  } catch {
    // A platform without LayoutAnimation simply jumps.
  }
}

interface FigureViewProps {
  figureKey: string;
  size: number;
  /** Mounted after the stage's first render: slide on. */
  animateIn: boolean;
  /** Has left the family: fade off, then `onExited`. */
  leaving: boolean;
  reduced: boolean;
  onExited: (key: string) => void;
  children: React.ReactNode;
}

function FigureView({ figureKey, size, animateIn, leaving, reduced, onExited, children }: FigureViewProps) {
  // Whether this figure ARRIVED is decided once, at mount.
  const arrived = useRef(animateIn && !reduced).current;
  const progress = useRef(new Animated.Value(arrived ? 0 : 1)).current;

  useEffect(() => {
    if (!arrived) return undefined;
    const enter = Animated.timing(progress, {
      toValue: 1,
      duration: duration.reveal,
      easing: easing.standard,
      useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
    // Mount-only: an arrival plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!leaving) return undefined;
    if (reduced) {
      onExited(figureKey);
      return undefined;
    }
    const exit = Animated.timing(progress, {
      toValue: 0,
      duration: duration.reveal,
      easing: easing.exit,
      useNativeDriver: true,
    });
    exit.start(({ finished }) => {
      if (finished) onExited(figureKey);
    });
    return () => exit.stop();
  }, [leaving, reduced, progress, figureKey, onExited]);

  const moving = (arrived || leaving) && !reduced;
  return (
    <Animated.View
      testID={`family-figure-${figureKey}`}
      style={[
        { width: size, height: size },
        moving
          ? {
              opacity: progress,
              transform: [
                {
                  translateX: leaving
                    ? 0
                    : progress.interpolate({ inputRange: [0, 1], outputRange: [ARRIVAL_TRAVEL, 0] }),
                },
              ],
            }
          : null,
      ]}
    >
      {children}
    </Animated.View>
  );
}

export default function FamilyStage({
  player,
  partner,
  kids,
  parentSources,
  lampOn,
  showSilhouette = false,
  onPressChild,
  header,
  testID = 'family-stage',
}: FamilyStageProps) {
  const reduced = useReducedMotion();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  const stageHeight = screen.height < SHORT_SCREEN ? FAMILY_STAGE_HEIGHT_SMALL : FAMILY_STAGE_HEIGHT;
  const stageWidth = width ?? screen.width;

  // ---- Who is on the stage: the current family plus anybody fading off.
  const current = useMemo(() => figureList(partner, kids), [partner, kids]);
  const currentKeys = current.map((f) => f.key).join('|');
  const [shown, setShown] = useState<string[]>(() => current.map((f) => f.key));
  const [leaving, setLeaving] = useState<Record<string, Figure>>({});
  const lastKnown = useRef(new Map<string, Figure>());
  for (const f of current) lastKnown.current.set(f.key, f);
  const currentKeySet = useRef(new Set<string>());
  currentKeySet.current = new Set(current.map((f) => f.key));
  const stageMounted = useRef(false);
  useEffect(() => {
    stageMounted.current = true;
  }, []);

  useEffect(() => {
    const now = new Set(current.map((f) => f.key));
    const added = current.filter((f) => !shown.includes(f.key)).map((f) => f.key);
    const removed = shown.filter((k) => !now.has(k) && !leaving[k]);
    const revived = Object.keys(leaving).filter((k) => now.has(k));
    if (revived.length > 0) {
      setLeaving((prev) => {
        const next = { ...prev };
        for (const k of revived) delete next[k];
        return next;
      });
    }
    if (added.length === 0 && removed.length === 0) return;
    if (reduced) {
      setLeaving({});
      setShown(current.map((f) => f.key));
      return;
    }
    if (removed.length > 0) {
      setLeaving((prev) => {
        const next = { ...prev };
        for (const k of removed) {
          const f = lastKnown.current.get(k);
          if (f) next[k] = f;
        }
        return next;
      });
    }
    if (added.length > 0) {
      // The rows open up for the newcomer while it slides on.
      animateNextLayout();
      setShown((prev) => [...prev, ...added]);
    }
    // Keyed on the membership signature, not the array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKeys, reduced]);

  const onExited = React.useCallback((key: string) => {
    // Came back while fading (the same id again): keep the slot.
    if (!currentKeySet.current.has(key)) {
      // The rows close up as the departed figure's slot goes.
      animateNextLayout();
      setShown((prev) => prev.filter((k) => k !== key));
    }
    setLeaving((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const visible: Figure[] = [];
  for (const key of shown) {
    const f = current.find((c) => c.key === key) ?? leaving[key];
    if (f) visible.push(f);
  }
  const partnerFigure = visible.find((f) => f.role === 'partner') ?? null;
  const childFigures = orderChildrenByAge(
    visible.filter((f): f is Extract<Figure, { role: 'child' }> => f.role === 'child').map((f) => ({
      ...f,
      id: f.key,
      age: f.person.age,
    })),
  );

  // ---- Geometry.
  const adult = Math.round(stageHeight * ADULT_SHARE);
  const plinthSize = Math.min(stageWidth, stageHeight * PLINTH_ASPECT);
  const plinthTop = stageHeight - responsiveSpacing.xs - plinthSize * PLINTH_BASE;
  const backFeet = plinthTop + plinthSize * PLINTH_BACK;
  const frontFeet = plinthTop + plinthSize * PLINTH_FRONT;
  const crowded = childFigures.length > 4;
  const poolSize = Math.min(stageWidth, stageHeight * 2.4);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== width) setWidth(w);
  };

  const isLeaving = (key: string) => !!leaving[key] && !currentKeySet.current.has(key);
  const isNew = (key: string) => stageMounted.current && !leaving[key];

  const names = [
    'You',
    partner ? partner.name : null,
    ...orderChildrenByAge(kids).map((c) => `${c.name}, ${Math.floor(c.age)}`),
  ].filter(Boolean);
  const stageLabel = `Your family: ${names.join('; ')}. ${
    lampOn ? 'The lamp is lit: somebody in your life is close.' : 'The lamp is low: nobody is close yet.'
  }`;

  return (
    <View testID={testID} style={styles.root} onLayout={onLayout}>
      {header ? <View style={styles.header}>{header}</View> : null}
      <View style={[styles.stage, { height: stageHeight }]}>
        {/* The scene said in words, lamp included (the figures stay their own
            elements so a child can still be focused and opened). */}
        <View
          testID={`${testID}-scene`}
          pointerEvents="none"
          style={styles.poolClip}
          accessible
          accessibilityRole="image"
          accessibilityLabel={stageLabel}
        />
        {/* The lamp: one warm pool, lit when somebody is close. */}
        <View pointerEvents="none" style={styles.poolClip}>
          <Glow
            testID={`${testID}-lamp`}
            size={poolSize}
            hue={accent.warning}
            intensity={lampOn ? 'ambient' : 'quiet'}
            style={{
              position: 'absolute',
              left: (stageWidth - poolSize) / 2,
              top: backFeet - poolSize / 2,
            }}
          />
        </View>
        <Image
          testID={`${testID}-plinth`}
          source={studioNightArt.plinthWide.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          style={{
            position: 'absolute',
            width: plinthSize,
            height: plinthSize,
            top: plinthTop,
            left: (stageWidth - plinthSize) / 2,
          }}
        />

        {/* Back row: the player, centre-left, and the partner beside them. */}
        <View
          pointerEvents="box-none"
          style={[styles.row, { top: backFeet - adult, height: adult }]}
          testID={`${testID}-back-row`}
        >
          <View testID="family-figure-player" style={{ width: adult, height: adult }}>
            <CharacterAvatar
              source={player.profile as React.ComponentProps<typeof CharacterAvatar>['source']}
              seed={player.name}
              sex={player.sex}
              age={player.age}
              size={adult}
              alive
              figure
            />
          </View>
          {partnerFigure ? (
            <FigureView
              key={partnerFigure.key}
              figureKey={partnerFigure.key}
              size={adult}
              animateIn={isNew(partnerFigure.key)}
              leaving={isLeaving(partnerFigure.key)}
              reduced={reduced}
              onExited={onExited}
            >
              <CharacterAvatar
                seed={partnerFigure.person.id}
                sex={partnerFigure.person.gender || 'female'}
                age={partnerFigure.person.age || 25}
                size={adult}
                figure
              />
            </FigureView>
          ) : showSilhouette ? (
            <View
              testID={`${testID}-silhouette`}
              style={[styles.silhouette, { width: adult, height: adult, borderRadius: adult / 2 }]}
            />
          ) : null}
        </View>

        {/* Front row: the children, oldest first, each sized by age. */}
        {childFigures.length > 0 ? (
          <View
            pointerEvents="box-none"
            style={[styles.row, { top: frontFeet - adult, height: adult }]}
            testID={`${testID}-front-row`}
          >
            {childFigures.map((f, i) => {
              const size = Math.round(adult * childFigureScale(f.person.age));
              const age = Math.floor(f.person.age);
              const face = (
                <CharacterAvatar
                  seed={f.person.id}
                  sex={f.person.gender || 'male'}
                  age={age}
                  size={size}
                  parents={parentSources}
                  figure
                />
              );
              return (
                <View
                  key={f.key}
                  style={[styles.childSlot, i > 0 && (crowded ? { marginLeft: -size * 0.2 } : styles.childGap)]}
                >
                  <FigureView
                    figureKey={f.key}
                    size={size}
                    animateIn={isNew(f.key)}
                    leaving={isLeaving(f.key)}
                    reduced={reduced}
                    onExited={onExited}
                  >
                    {onPressChild && !isLeaving(f.key) ? (
                      <MotionPressable
                        testID={`family-figure-press-${f.key}`}
                        onPress={() => onPressChild(f.key)}
                        accessibilityLabel={`${f.person.name}, age ${age}`}
                        accessibilityHint="Opens their details"
                        hitSlop={size < 44 ? (44 - size) / 2 : undefined}
                      >
                        {face}
                      </MotionPressable>
                    ) : (
                      face
                    )}
                  </FigureView>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'relative', width: '100%' },
  header: { paddingBottom: responsiveSpacing.sm },
  stage: { position: 'relative', width: '100%' },
  poolClip: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    columnGap: responsiveSpacing.sm,
  },
  childSlot: { justifyContent: 'flex-end' },
  childGap: { marginLeft: responsiveSpacing.xs },
  // A full-border dashed outline: the place a partner would stand (all four
  // sides, Hard Rule #7).
  silhouette: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.dark.borderStrong,
  },
});
