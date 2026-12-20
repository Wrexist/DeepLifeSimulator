/**
 * ClinicStage - the Health segment's place (immersive Stage 6, S2 L1).
 *
 *   HeroStage size="hero" with the studio-night clinic. Its `screen` mask is
 *   the heart monitor, lit by the player's health in its OWN hue (a lit part
 *   sets its own colour; the scene hue is for the pool):
 *     health >= 60   success (steady)
 *     30 - 60        warning
 *     < 30           ONE `glow.critical` pulse over the monitor, then a steady
 *                    danger tint. The pulse fires when the band is entered
 *                    (or the stage mounts in it) and never loops.
 *   The caption rides HeroStage's `header` slot above the art (never text over
 *   the art, Stage 5): NumberHero size="large" = Health, then the other three
 *   vitals as 32 pt identity rings (the HUD's ring) with the number beside
 *   each. Open, not collapsed: the vitals are this segment's reason to exist.
 *
 * Colour: a number carries a STATE colour only on the real danger ladder the
 * HUD uses (`vitalState`: red <= 20, amber <= 40). Fitness has no danger
 * threshold anywhere in the game, so it is always white: every scenario seeds
 * it at 10, and a starting value is not danger.
 *
 * Motion: drift is HeroStage's (gated by useAmbientActive). The critical pulse
 * is a two-step native-driver opacity sequence on duration.reveal. Reduce
 * Motion: no pulse, the steady danger tint at once.
 *
 * Accessibility: the scene's label says the monitor's state in words.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { colors } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { textCaps, tier2, vitalState } from '@/lib/config/hierarchy';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { MONITOR_HUE, MONITOR_WORD, monitorBand, type MonitorBand } from '@/lib/health/healthPresentation';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing, scale } from '@/utils/scaling';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import Glow from '@/components/stage/Glow';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { maskBoundsOf } from '@/lib/home/sceneHotspots.generated';
import { SCENE_ASPECT } from '@/lib/home/sceneHotspots';
import NumberHero from '@/components/ui/NumberHero';
import HudVitalRing from '@/components/hud/HudVitalRing';

/**
 * The clinic scene is 4:3, and the pulse pool sits on the centre of its
 * `screen` mask, read from the mask's own bounds (MASK_BOUNDS, written by
 * `node scripts/gen-mask-bounds.cjs`) rather than from pixel numbers, so a
 * re-drawn clinic moves the pool with its monitor. Before the art reset this
 * was hard-coded as (533.5, 265) of a 720 x 540 bake.
 */
const ART_ASPECT = SCENE_ASPECT;
const MONITOR = maskBoundsOf('destinationClinic', 'screen') ?? { x: 0.45, y: 0.45, w: 0.1, h: 0.1 };
const MONITOR_X = MONITOR.x + MONITOR.w / 2;
const MONITOR_Y = MONITOR.y + MONITOR.h / 2;
/** The pulse pool's diameter as a share of the drawn art's width. */
const PULSE_SHARE = 0.22;

const RING_SIZE = scale(32);
const RING_STROKE = scale(3);
const RING_TRACK = colors.dark.border;

type SideVital = 'happiness' | 'energy' | 'fitness';
const SIDE_VITALS: readonly SideVital[] = ['happiness', 'energy', 'fitness'];

interface ClinicView {
  health: number;
  happiness: number;
  energy: number;
  fitness: number;
}

function selectVitals(s: GameState): ClinicView {
  return {
    health: s?.stats?.health ?? 0,
    happiness: s?.stats?.happiness ?? 0,
    energy: s?.stats?.energy ?? 0,
    fitness: s?.stats?.fitness ?? 0,
  };
}

/** The number's colour: only the shared danger ladder, and never for fitness. */
export function sideVitalColor(stat: SideVital, value: number): string {
  if (stat === 'fitness') return colors.dark.text;
  return vitalState(value).color ?? colors.dark.text;
}

/** Where the monitor is drawn inside an art box of `width` x `height` (resizeMode contain). */
export function monitorPoint(width: number, height: number): { x: number; y: number; drawnWidth: number } {
  const drawnWidth = Math.min(width, height * ART_ASPECT);
  const drawnHeight = drawnWidth / ART_ASPECT;
  return {
    x: (width - drawnWidth) / 2 + drawnWidth * MONITOR_X,
    y: (height - drawnHeight) / 2 + drawnHeight * MONITOR_Y,
    drawnWidth,
  };
}

function SideRing({ stat, value }: { stat: SideVital; value: number }) {
  const progress = useRef(new Animated.Value(Math.max(0, Math.min(100, value)))).current;
  useEffect(() => {
    progress.setValue(Math.max(0, Math.min(100, value)));
  }, [progress, value]);
  const id = STAT_IDENTITY[stat];
  const Icon = id.Icon;
  return (
    <View style={styles.side}>
      <HudVitalRing progress={progress} size={RING_SIZE} strokeWidth={RING_STROKE} color={id.color} trackColor={RING_TRACK}>
        <Icon size={scale(13)} color={id.color} />
      </HudVitalRing>
      <Text
        testID={`clinic-vital-${stat}`}
        style={[styles.sideValue, { color: sideVitalColor(stat, value) }]}
        maxFontSizeMultiplier={textCaps.body}
      >
        {Math.round(value)}
      </Text>
    </View>
  );
}

export default function ClinicStage() {
  const view = useGameSelector(selectVitals, shallowEqual);
  const reduced = useReducedMotion();
  const band = monitorBand(view.health);
  const art = studioNightArt.destinationClinic;

  // ---- The single critical pulse.
  const pulse = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef<Animated.CompositeAnimation | null>(null);
  const lastBand = useRef<MonitorBand | null>(null);
  useEffect(() => {
    const entered = band === 'critical' && lastBand.current !== 'critical';
    lastBand.current = band;
    if (!entered || reduced) return;
    pulseAnim.current?.stop();
    pulse.setValue(0);
    pulseAnim.current = Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: duration.reveal, easing: easing.emphasized, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: duration.reveal, easing: easing.exit, useNativeDriver: true }),
    ]);
    pulseAnim.current.start();
  }, [band, reduced, pulse]);
  useEffect(() => () => pulseAnim.current?.stop(), []);

  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onOverlayLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || box.width !== width || box.height !== height) setBox({ width, height });
  };
  const point = monitorPoint(box?.width ?? 0, box?.height ?? STAGE_HEIGHT.hero);
  const pulseSize = Math.max(scale(48), point.drawnWidth * PULSE_SHARE);

  const parts: GlowMaskPart[] = [
    { part: 'screen', source: art.masks.screen, active: true, hue: MONITOR_HUE[band] },
  ];

  const vitalsLabel = `Your Vitals: ${SIDE_VITALS.map(
    (s) => `${STAT_IDENTITY[s].label} ${Math.round(view[s])}`,
  ).join(', ')}`;

  const header = (
    <View style={styles.caption}>
      <NumberHero
        testID="clinic-health"
        size="large"
        label="Health"
        value={view.health}
        format={(n) => `${Math.round(n)}`}
        tint={vitalState(view.health).color}
        accessibilityLabel={`Health ${Math.round(view.health)}, ${vitalState(view.health).word}`}
      />
      <View style={styles.sideRow} accessible accessibilityLabel={vitalsLabel} testID="clinic-vitals">
        {SIDE_VITALS.map((s) => (
          <SideRing key={s} stat={s} value={view[s]} />
        ))}
      </View>
    </View>
  );

  return (
    <HeroStage
      testID="clinic-stage"
      source={art.base}
      masks={parts}
      size="hero"
      header={header}
      accessibilityLabel={`The clinic. The heart monitor is ${MONITOR_WORD[band]}.`}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onOverlayLayout}>
        {band === 'critical' ? (
          <Animated.View
            testID="clinic-critical-pulse"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              position: 'absolute',
              left: point.x - pulseSize / 2,
              top: point.y - pulseSize / 2,
              opacity: pulse,
            }}
          >
            <Glow size={pulseSize} intensity="critical" />
          </Animated.View>
        ) : null}
      </View>
    </HeroStage>
  );
}

const styles = StyleSheet.create({
  caption: { alignItems: 'flex-start', gap: responsiveSpacing.sm },
  sideRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.lg },
  side: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  sideValue: { ...tier2, fontVariant: ['tabular-nums'] },
});
