/**
 * MomentSheet - the shared frame behind `MilestoneSheet` and `AcquireSheet`
 * (SYSTEM §4.1 `MilestoneSheet`, audit/S2.md §6 "M-kit", audit/S3.md §1.3).
 *
 * Not used directly by screens: `MilestoneSheet` adds the interruption-queue
 * claim and the three tones, `AcquireSheet` the purchase timeline. This file
 * owns what both share:
 *
 *   layout   `Sheet variant="center" level="e4" surface="dark"`; the hero slot
 *            holds `HeroStage size="hero"`, then a kicker, `NumberHero
 *            size="hero"`, the title (one noun line, a header for screen
 *            readers), an accent line (where / when), up to three stats, and
 *            the footer: one primary `Button` (+ at most one `plain`).
 *   timeline per `mode`, from the open (`momentTimeline` below). Nothing
 *            blocks: the primary is tappable from frame 0, and tapping before
 *            the land jumps to the end state (the cue still fires, once).
 *   cue      ONE moment cue per open, at the land, through `useCue`
 *            (haptic + sound from the cue map). Decision tone: `select` on
 *            every choice, and the optional commit cue on the primary.
 *   motion   native driver only: the stage enter (opacity + translateY) and
 *            the decision ring's light-up. There is no glow breath at the
 *            land any more (Stage 8 owner pass: "less AI look"); the light
 *            stays in the art. The idle drift is `HeroStage`'s own loop, gated
 *            on `useAmbientActive`. The money count is `NumberHero`'s (the one
 *            sanctioned JS-driven animation). Nothing here loops.
 *   reduce   Reduce Motion: the end state at once (lit masks, settled number,
 *            solemn regions off, ring on), no motes, no ticks; the
 *            cue still fires on open (haptic and sound are not motion).
 *            Reduce Transparency: the panel is opaque already; the glows drop
 *            to quiet inside `Glow` / `GlowMask`.
 *   taps     the first primary / secondary press per open wins (a latch): a
 *            double tap inside one React batch cannot call the handler twice,
 *            and the Sheet's inert exit blocks taps while it closes.
 *
 * Dark-designed like the rest of `components/stage` (it reads no theme), so it
 * renders without a GameProvider; the Sheet's own store read is optional.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { colors } from '@/lib/config/theme';
import { radius } from '@/lib/config/depth';
import { duration, easing, MOTES, type CueEvent } from '@/lib/config/motion';
import { textCaps, textStyles, tier3, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { beginCelebration, endCelebration } from '@/utils/celebrationGate';
import type { CueOptions } from '@/utils/cue';
import { useCue } from '@/hooks/useCue';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import NumberHero from '@/components/ui/NumberHero';
import DepthCard from '@/components/ui/DepthCard';
import ConfettiBurst from '@/components/ui/ConfettiBurst';
import HeroStage, { STAGE_HEIGHT } from './HeroStage';
import Glow from './Glow';
import type { GlowMaskPart } from './GlowMask';
import { cue } from '@/utils/cue';

export type MomentMode = 'celebrate' | 'solemn' | 'decision' | 'acquire';

/** S2 timeline: the stage enters 80 ms after the scrim starts. */
export const MOMENT_STAGE_DELAY = 80;
/** Stage travel in pt: S2 celebrate 16, S3 acquire 24; solemn / decision fade only. */
export const MOMENT_TRAVEL: Record<MomentMode, number> = {
  celebrate: 16,
  acquire: 24,
  solemn: 0,
  decision: 0,
};
/** The promotion's ticking haptics: light taps across a money count. */
export const MOMENT_COUNT_TICKS = 6;
/** The shared one-shot "motes" (S2 M-kit): 12 particles, hue + white, 900 ms, no loop. */
export const MOMENT_MOTE_COUNT = MOTES.count;
/**
 * The silhouette's fill: the canvas' raised surface, so an unlit object reads
 * as a dark cut-out on the stage, the same shape the browse list uses for a
 * locked achievement (S2 P2).
 */
export const SILHOUETTE = colors.dark.surfaceElevated;

/**
 * Labels are set in sentence case: "NEW HOME" reads as a shouted banner, "New
 * home" as a line in the life's record. A label written in caps is lowered
 * (first letter kept); a label already in mixed case is left as written, so
 * names and acronyms inside it survive.
 */
export function sentenceCase(label: string): string {
  const t = label.trim();
  if (!t || t !== t.toUpperCase() || t === t.toLowerCase()) return t;
  const lower = t.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
/** S2: "NumberHero counts over `duration.celebrate`" (700 ms) in every moment. */
export const MOMENT_COUNT_DURATION = duration.celebrate;
/** Most stats a moment shows (S2: "StatStrip of 3 real numbers"). */
export const MOMENT_MAX_STATS = 3;

export interface MomentTimeline {
  /** Stage enter: delay, duration, travel (ms, ms, pt). */
  stageDelay: number;
  stageDuration: number;
  travel: number;
  /** When the masks switch on (celebrate / acquire), or null. */
  lightAt: number | null;
  /** When the number starts counting, or null (settled). */
  countAt: number | null;
  /** How long the count runs (ms); passed to `NumberHero countDuration`. */
  countDuration: number;
  /** When the moment lands: the cue and the motes. */
  landAt: number;
  /** Solemn: interval between regions turning off, from the land. */
  offEvery: number | null;
}

/**
 * The timeline per mode, in ms from the open.
 *
 *   celebrate  S2: stage enters at 80 over `reveal`; masks ON and the count
 *              starts at 400; the count (`celebrate`, 700 ms) lands at 1100,
 *              where the cue and the motes fire.
 *   acquire    S3: the object enters (24 pt) over `reveal`, then its masks
 *              light over `reveal`; the cue fires when the glow lands (880),
 *              then the cash counts down over S3's `reveal` (880 -> 1280): a
 *              purchase confirms, it does not celebrate, so it keeps the
 *              shorter count (owner, Stage 4).
 *   solemn     S2: the stage fades over `celebrate` (700 ms), no translate, no
 *              count; the cue at the end of the fade, then lit regions turn
 *              OFF one by one, `reveal` apart.
 *   decision   S2: a quiet fade over `reveal`; no cue at the land (the choice
 *              and the commit carry theirs).
 */
export function momentTimeline(mode: MomentMode): MomentTimeline {
  const travel = MOMENT_TRAVEL[mode];
  switch (mode) {
    case 'celebrate':
      return {
        stageDelay: MOMENT_STAGE_DELAY,
        stageDuration: duration.reveal,
        travel,
        lightAt: duration.reveal,
        countAt: duration.reveal,
        countDuration: MOMENT_COUNT_DURATION,
        landAt: duration.reveal + MOMENT_COUNT_DURATION,
        offEvery: null,
      };
    case 'acquire': {
      const lightAt = MOMENT_STAGE_DELAY + duration.reveal;
      const landAt = lightAt + duration.reveal;
      return {
        stageDelay: MOMENT_STAGE_DELAY,
        stageDuration: duration.reveal,
        travel,
        lightAt,
        countAt: landAt,
        countDuration: duration.reveal,
        landAt,
        offEvery: null,
      };
    }
    case 'solemn':
      return {
        stageDelay: MOMENT_STAGE_DELAY,
        stageDuration: duration.celebrate,
        travel,
        lightAt: null,
        countAt: null,
        countDuration: MOMENT_COUNT_DURATION,
        landAt: MOMENT_STAGE_DELAY + duration.celebrate,
        offEvery: duration.reveal,
      };
    case 'decision':
    default:
      return {
        stageDelay: MOMENT_STAGE_DELAY,
        stageDuration: duration.reveal,
        travel,
        lightAt: null,
        countAt: null,
        countDuration: MOMENT_COUNT_DURATION,
        landAt: MOMENT_STAGE_DELAY + duration.reveal,
        offEvery: null,
      };
  }
}

export interface MomentNumber {
  /** Where the number lands. */
  value: number;
  /** Where the count starts. Omitted: no count (the number appears settled). */
  from?: number;
  /** Default `formatMoney`. */
  format?: (n: number) => string;
  /** Kicker above the number ("NEW WEEKLY PAY"). */
  label?: string;
  /** Light haptic ticks across the count (money counts only, the promotion pattern). */
  ticks?: boolean;
}

export interface MomentStat {
  label: string;
  value: string;
}

export interface MomentChoice {
  id: string;
  label: string;
  /** One line under the label. */
  detail?: string;
}

export interface MomentAction {
  label: string;
  onPress: () => void;
}

export interface MomentSheetProps {
  /** Shown now (after any queue claim). */
  shown: boolean;
  mode: MomentMode;
  /** The primary action ("Keep going", "Done"). Called once per open. */
  onPrimary: () => void;
  primaryLabel: string;
  /** Android back / VoiceOver escape. Default: `onPrimary`. Ignored when not dismissible. */
  onDismiss?: () => void;
  dismissible: boolean;
  /** The one `plain` button, if any. */
  secondary?: MomentAction;
  /** The baked hero object (`<id>.webp`). */
  /** `null`: no object, only the figures stand on the stage (people never stand on a plinth). */
  asset: ImageSourcePropType | null;
  /** Its maskable parts; `active` is the part's lit state for this moment. */
  masks?: readonly GlowMaskPart[];
  /** Read the object out when it is content ("A briefcase"). Decorative otherwise. */
  assetLabel?: string;
  /**
   * People or objects standing on the stage art (the couple on the plinth, the
   * newborn). Drawn above the art, never text (S1 "never text over art").
   * Decorative: the title and accent line say who they are.
   */
  figures?: React.ReactNode;
  /**
   * Stage 8 (S2 M8): the art starts as its own silhouette and lights to full
   * colour at the light-up (`lightAt`), over `duration.reveal`. Reduce Motion
   * and a settle show it lit.
   */
  silhouette?: boolean;
  hue: string;
  kicker?: string;
  number?: MomentNumber;
  title: string;
  accentLine?: string;
  stats?: readonly MomentStat[];
  /** The moment cue at the land. `null` silences it. */
  cue: CueEvent | null;
  /** Threshold inputs for a money cue (`amount`, `netWorth` / `cash`). */
  cueOptions?: CueOptions;
  /** Celebrate only: the once-a-life motes. */
  motes?: boolean;
  /** Decision tone. */
  choices?: readonly MomentChoice[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Decision tone: the outcome's cue, fired on the primary. */
  commitCue?: CueEvent | null;
  testID?: string;
}

/** The hero art, the masks for this point in the timeline. */
function maskState(
  mode: MomentMode,
  masks: readonly GlowMaskPart[] | undefined,
  lit: boolean,
  offCount: number,
): GlowMaskPart[] | undefined {
  if (!masks) return undefined;
  switch (mode) {
    case 'celebrate':
    case 'acquire':
      return masks.map((m) => ({ ...m, active: m.active && lit }));
    case 'solemn': {
      // Regions turn OFF one by one, in the order given (the lit ones only).
      let seen = 0;
      return masks.map((m) => {
        if (!m.active) return m;
        const keep = seen >= offCount;
        seen += 1;
        return { ...m, active: keep };
      });
    }
    default:
      return masks.map((m) => ({ ...m }));
  }
}

export default function MomentSheet({
  shown,
  mode,
  onPrimary,
  primaryLabel,
  onDismiss,
  dismissible,
  secondary,
  asset,
  masks,
  assetLabel,
  figures,
  silhouette = false,
  hue,
  kicker,
  number,
  title,
  accentLine,
  stats,
  cue: momentCue,
  cueOptions,
  motes = false,
  choices,
  selectedId,
  onSelect,
  commitCue,
  testID,
}: MomentSheetProps) {
  const reduced = useReducedMotion();
  const fire = useCue();
  const timeline = momentTimeline(mode);
  const litCount = masks ? masks.filter((m) => m.active).length : 0;

  const stageOpacity = useRef(new Animated.Value(0)).current;
  const stageOffset = useRef(new Animated.Value(timeline.travel)).current;
  const ring = useRef(new Animated.Value(selectedId ? 1 : 0)).current;
  /** The silhouette veil over the art: 1 = dark shape, 0 = lit. */
  const veil = useRef(new Animated.Value(1)).current;

  const [lit, setLit] = useState(false);
  const [counted, setCounted] = useState(false);
  const [landed, setLanded] = useState(false);
  const [offCount, setOffCount] = useState(0);

  /** Per-open guards: one cue, one primary/secondary call. */
  const cued = useRef(false);
  const acted = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Latest values for timers scheduled at the open, and for the handlers: the
  // Sheet keeps painting the LAST OPEN footer during its exit, so a handler
  // captured then must read `shown` live, not from its own closure.
  const live = useRef({ fire, momentCue, cueOptions, reduced, shown });
  live.current = { fire, momentCue, cueOptions, reduced, shown };

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const fireMomentCue = useCallback(() => {
    if (cued.current) return;
    cued.current = true;
    const { momentCue: event, cueOptions: opts } = live.current;
    if (event) live.current.fire(event, opts);
  }, []);

  /** Jump to the end state (Reduce Motion, or a tap before the land). */
  const settle = useCallback(() => {
    clearTimers();
    stageOpacity.stopAnimation();
    stageOffset.stopAnimation();
    stageOpacity.setValue(1);
    stageOffset.setValue(0);
    setLit(true);
    setCounted(true);
    setLanded(true);
    setOffCount(mode === 'solemn' ? litCount : 0);
    fireMomentCue();
  }, [stageOpacity, stageOffset, mode, litCount, fireMomentCue]);

  // The open: reset the per-open guards, then run the timeline (or settle).
  useEffect(() => {
    if (!shown) {
      clearTimers();
      return undefined;
    }
    cued.current = false;
    acted.current = false;
    setOffCount(0);
    if (live.current.reduced) {
      settle();
      return clearTimers;
    }
    setLit(false);
    setCounted(false);
    setLanded(false);
    stageOpacity.setValue(0);
    stageOffset.setValue(timeline.travel);
    Animated.parallel([
      Animated.timing(stageOpacity, {
        toValue: 1,
        delay: timeline.stageDelay,
        duration: timeline.stageDuration,
        easing: easing.emphasized,
        useNativeDriver: true,
      }),
      Animated.timing(stageOffset, {
        toValue: 0,
        delay: timeline.stageDelay,
        duration: timeline.stageDuration,
        easing: easing.emphasized,
        useNativeDriver: true,
      }),
    ]).start();

    const at = (ms: number, fn: () => void) => {
      timers.current.push(setTimeout(fn, ms));
    };
    if (timeline.lightAt !== null) at(timeline.lightAt, () => setLit(true));
    if (timeline.countAt !== null) {
      const countAt = timeline.countAt;
      at(countAt, () => setCounted(true));
      if (number?.ticks && number.from !== undefined && number.from !== number.value) {
        // The promotion's ticks: evenly spaced light taps while the number
        // climbs, so the raise is FELT. Texture of the count's motion, not a
        // moment cue (the cue fires once, at the land); the player's haptics
        // switch still governs them through the haptics module.
        for (let i = 0; i < MOMENT_COUNT_TICKS; i += 1) {
          at(countAt + (timeline.countDuration * i) / MOMENT_COUNT_TICKS, () => cue('tick', { key: `moment-count-${i}` }));
        }
      }
    } else {
      setCounted(true);
    }
    at(timeline.landAt, () => {
      setLanded(true);
      fireMomentCue();
    });
    if (timeline.offEvery !== null) {
      const every = timeline.offEvery;
      for (let i = 1; i <= litCount; i += 1) {
        at(timeline.landAt + every * (i - 1), () => setOffCount(i));
      }
    }
    return clearTimers;
    // One run per open; Reduce Motion turning on mid-open is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // The silhouette lights up with the masks (S2 M8 "watch it light up").
  // Only the light-up modes have a light-up; elsewhere the art shows lit.
  const veiled = !!asset && silhouette && (mode === 'celebrate' || mode === 'acquire');
  useEffect(() => {
    veil.stopAnimation();
    if (!veiled || !shown) {
      veil.setValue(veiled ? 1 : 0);
      return;
    }
    if (!lit) {
      veil.setValue(1);
      return;
    }
    if (reduced) {
      veil.setValue(0);
      return;
    }
    Animated.timing(veil, {
      toValue: 0,
      duration: duration.reveal,
      easing: easing.emphasized,
      useNativeDriver: true,
    }).start();
  }, [veiled, shown, lit, reduced, veil]);

  // Reduce Motion switched on while open: land on the end state.
  useEffect(() => {
    if (shown && reduced) settle();
  }, [shown, reduced, settle]);

  // Keep the review prompt (and anything else polite) off a moment on screen.
  useEffect(() => {
    if (!shown) return undefined;
    beginCelebration();
    return () => endCelebration();
  }, [shown]);

  // Decision: the chosen option lights over `reveal`.
  useEffect(() => {
    if (mode !== 'decision') return;
    ring.stopAnimation();
    if (!selectedId) {
      ring.setValue(0);
      return;
    }
    if (reduced) {
      ring.setValue(1);
      return;
    }
    ring.setValue(0);
    Animated.timing(ring, {
      toValue: 1,
      duration: duration.reveal,
      easing: easing.emphasized,
      useNativeDriver: true,
    }).start();
  }, [mode, selectedId, reduced, ring]);

  const handlePrimary = () => {
    if (!live.current.shown || acted.current) return;
    acted.current = true;
    if (!cued.current) settle();
    if (mode === 'decision' && commitCue) fire(commitCue, cueOptions);
    onPrimary();
  };
  const handleSecondary = () => {
    if (!live.current.shown || acted.current || !secondary) return;
    acted.current = true;
    if (!cued.current) settle();
    secondary.onPress();
  };
  const handleDismiss = () => {
    if (!live.current.shown || acted.current) return;
    acted.current = true;
    if (!cued.current) settle();
    (onDismiss ?? onPrimary)();
  };
  const handleSelect = (id: string) => {
    if (!live.current.shown) return;
    fire('select');
    onSelect?.(id);
  };

  const needsChoice = mode === 'decision' && !!choices && choices.length > 0 && !selectedId;
  const pool = mode === 'celebrate' || mode === 'acquire' ? 'ambient' : 'quiet';
  const shownMasks = maskState(mode, masks, lit, offCount);
  const showMotes = mode === 'celebrate' && motes && landed && !reduced;
  const stageMotion = reduced
    ? null
    : {
        opacity: stageOpacity,
        transform: [{ translateY: stageOffset }],
      };

  const hero = (
    <View style={styles.heroWrap} testID={testID ? `${testID}-hero` : undefined}>
      <Animated.View style={stageMotion} testID={testID ? `${testID}-stage` : undefined}>
        <HeroStage
          source={asset}
          masks={shownMasks}
          hue={hue}
          size="hero"
          glow={pool}
          accessibilityLabel={assetLabel}
          testID={testID ? `${testID}-art` : undefined}
        >
          {veiled && asset ? (
            <Animated.Image
              source={asset}
              resizeMode="contain"
              fadeDuration={0}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              testID={testID ? `${testID}-silhouette` : undefined}
              style={[styles.silhouette, { opacity: veil, tintColor: SILHOUETTE }]}
            />
          ) : null}
          {figures ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              testID={testID ? `${testID}-figures` : undefined}
              style={styles.figures}
            >
              {figures}
            </View>
          ) : null}
          {mode === 'decision' ? (
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              testID={testID ? `${testID}-ring` : undefined}
              style={[styles.ring, { opacity: ring }]}
            >
              <Glow size={STAGE_HEIGHT.hero} hue={hue} shape="ring" intensity="active" />
            </Animated.View>
          ) : null}
        </HeroStage>
      </Animated.View>
      {showMotes ? (
        <View pointerEvents="none" style={styles.motes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ConfettiBurst
            play
            count={MOMENT_MOTE_COUNT}
            duration={MOTES.durationMs}
            colors={[hue, colors.dark.text]}
            fallFraction={0.4}
          />
        </View>
      ) : null}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      <Button
        label={primaryLabel}
        onPress={handlePrimary}
        size="lg"
        fullWidth
        disabled={needsChoice}
        testID={testID ? `${testID}-primary` : undefined}
      />
      {secondary ? (
        <Button
          label={secondary.label}
          onPress={handleSecondary}
          emphasis="plain"
          fullWidth
          testID={testID ? `${testID}-secondary` : undefined}
        />
      ) : null}
    </View>
  );

  const shownStats = stats ? stats.slice(0, MOMENT_MAX_STATS) : [];
  const settledNumber = !number || number.from === undefined || mode === 'solemn' || mode === 'decision';

  return (
    <Sheet
      visible={shown}
      onClose={handleDismiss}
      variant="center"
      level="e4"
      surface="dark"
      hideCloseButton
      dismissible={dismissible}
      dismissOnScrim={false}
      hero={hero}
      footer={footer}
      testID={testID}
    >
      <View style={styles.body}>
        {/* The header: what kind of moment, then who or what, then where and
            when. Left-aligned and in sentence case: a moment reads like a
            line in the life's record, not a banner. */}
        <View style={styles.header}>
          {kicker ? (
            <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1}>
              {sentenceCase(kicker)}
            </Text>
          ) : null}
          <Text
            style={styles.title}
            accessibilityRole="header"
            maxFontSizeMultiplier={textCaps.chrome}
            numberOfLines={2}
            testID={testID ? `${testID}-title` : undefined}
          >
            {title}
          </Text>
          {accentLine ? (
            <Text style={styles.accentLine} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={2}>
              {accentLine}
            </Text>
          ) : null}
        </View>
        {mode === 'decision' && choices && choices.length > 0 ? (
          <View style={styles.choices} accessibilityRole="radiogroup">
            {choices.map((c) => (
              <DepthCard
                key={c.id}
                onPress={() => handleSelect(c.id)}
                selected={selectedId === c.id}
                padding="compact"
                accessibilityLabel={c.detail ? `${c.label}, ${c.detail}` : c.label}
                testID={testID ? `${testID}-choice-${c.id}` : undefined}
              >
                <Text style={styles.choiceLabel} maxFontSizeMultiplier={textCaps.chrome}>
                  {c.label}
                </Text>
                {c.detail ? (
                  <Text style={styles.choiceDetail} maxFontSizeMultiplier={textCaps.chrome}>
                    {c.detail}
                  </Text>
                ) : null}
              </DepthCard>
            ))}
          </View>
        ) : null}
        {/* The facts: one grouped list. The moment's number is its first row
            (it still counts), the stats follow, label left, value right. */}
        {number || shownStats.length > 0 ? (
          <View style={styles.facts}>
            {number ? (
              <View style={styles.factRow} testID={testID ? `${testID}-number-row` : undefined}>
                <Text style={styles.factLabel} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1}>
                  {number.label ? sentenceCase(number.label) : title}
                </Text>
                <NumberHero
                  value={settledNumber || counted ? number.value : (number.from ?? number.value)}
                  from={settledNumber ? undefined : number.from}
                  countUp={!settledNumber && !reduced}
                  countDuration={timeline.countDuration}
                  format={number.format}
                  // The moment's FINAL number from frame 0: a screen reader must not
                  // hear the starting value of a count that has not run yet.
                  accessibilityLabel={[number.label, (number.format ?? formatMoney)(number.value)]
                    .filter((part): part is string => !!part)
                    .join(', ')}
                  size="large"
                  style={styles.number}
                  testID={testID ? `${testID}-number` : undefined}
                />
              </View>
            ) : null}
            {shownStats.length > 0 ? (
              <View testID={testID ? `${testID}-stats` : undefined}>
                {shownStats.map((s, i) => (
                  <View
                    key={`${s.label}-${i}`}
                    style={[styles.factRow, (i > 0 || number) && styles.factRowDivided]}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={`${s.label} ${s.value}`}
                  >
                    <Text style={styles.factLabel} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1}>
                      {s.label}
                    </Text>
                    <Text
                      style={styles.factValue}
                      maxFontSizeMultiplier={textCaps.chrome}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                    >
                      {s.value}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const ABSOLUTE = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  heroWrap: { alignSelf: 'stretch', paddingTop: responsiveSpacing.md },
  ring: { ...ABSOLUTE, alignItems: 'center', justifyContent: 'center' },
  silhouette: { ...ABSOLUTE, width: '100%', height: '100%' },
  figures: { ...ABSOLUTE },
  motes: { ...ABSOLUTE, overflow: 'hidden' },
  body: { gap: responsiveSpacing.md, paddingTop: responsiveSpacing.sm },
  header: { gap: responsiveSpacing.xs },
  kicker: { ...tier4, color: colors.dark.textSecondary },
  title: { ...textStyles.h1, color: colors.dark.text },
  accentLine: { ...tier3, color: colors.dark.textSecondary },
  choices: { alignSelf: 'stretch', gap: responsiveSpacing.sm },
  choiceLabel: { ...textStyles.h3, color: colors.dark.text },
  choiceDetail: { ...tier4, color: colors.dark.textMuted, marginTop: responsiveSpacing.xs },
  facts: {
    alignSelf: 'stretch',
    borderRadius: radius.card,
    backgroundColor: colors.dark.surfaceInset,
    paddingHorizontal: responsiveSpacing.md,
  },
  factRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.md,
    minHeight: scale(44),
    paddingVertical: responsiveSpacing.sm,
  },
  // A row divider (structural, Hard Rule #7's allowed exception).
  factRowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.dark.border },
  factLabel: { ...tier3, color: colors.dark.textSecondary, flexShrink: 1 },
  factValue: { ...textStyles.h3, color: colors.dark.text, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  number: { alignItems: 'flex-end' },
  footer: { gap: responsiveSpacing.xs, paddingBottom: responsiveSpacing.md },
});
