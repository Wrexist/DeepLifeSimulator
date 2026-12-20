/**
 * HeirPicker - the family stands up (immersive Stage 8, audit/S2.md §6 M2
 * "Heir selection", tone `decision`). ONE picker for both doors into the next
 * generation: the death screen's legacy step and the prestige child path.
 *
 *   The wide studio-night plinth with every candidate standing on it at their
 *   own age (`childFigureScale`), and the departed / current player standing
 *   to one side, unlit and not selectable. Tapping a candidate selects them:
 *   they step forward (translateY -6, scale 1.06 over `duration.reveal`) with
 *   the `glow.active` pool under them, and the others dim to 0.6. `cue('select')`
 *   on every choice. Reduce Motion: the end state, instantly (the cue still
 *   fires: haptic is not motion).
 *
 *   Below the stage, the selected heir's facts: name as the title, the
 *   caller's `line`, "Inherits" + money as a label-left / value-right row, the
 *   genes as plain chips, and the mindset line. No selection = one plain hint
 *   line and no facts card. No candidates = the empty plinth and one line.
 *
 * Presentation only. The commit button is NOT here: the caller owns its one
 * primary ("Continue as Maya" / "Start a new life") and every number shown
 * (inheritance comes from the caller's existing `calculateChildInheritance`).
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Image, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { accent, colors } from '@/lib/config/theme';
import { duration, easing } from '@/lib/config/motion';
import { textStyles, tier1Title } from '@/lib/config/hierarchy';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { formatMoneyCompact } from '@/utils/moneyFormatting';
import { childFigureScale } from '@/lib/family/familyPortrait';
import type { ParentSources } from '@/lib/avatar/family';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import MotionPressable from '@/components/ui/MotionPressable';
import DepthCard from '@/components/ui/DepthCard';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

export interface HeirCandidate {
  id: string;
  name: string;
  age: number;
  gender?: string;
  /** "Age 19 · Studying medicine" (the caller builds it). */
  line?: string;
  /** Dollars, from the caller's existing `calculateChildInheritance`. */
  inheritance: number;
  /** Up to 3 trait names, caller-built. */
  genes?: readonly string[];
  /** Whose faces the candidate inherits (`ParentSources`), when the caller has them. */
  source?: unknown;
}

export interface HeirPickerProps {
  candidates: readonly HeirCandidate[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  player: { name: string; profile: unknown; sex?: string; age: number };
  /** "Inherits your Frugal mindset". */
  mindsetLine?: string;
  testID?: string;
}

/** The selected figure's step forward, in pt (negative = up). */
export const HEIR_STEP_Y = -6;
/** The selected figure's scale. */
export const HEIR_STEP_SCALE = 1.06;
/** Every other figure's opacity while somebody is selected. */
export const HEIR_DIM_OPACITY = 0.6;
/** The player's figure: present, unlit. */
export const HEIR_PLAYER_OPACITY = 0.55;
/** Copy. */
export const HEIR_HINT = 'Choose who carries on.';
export const HEIR_EMPTY = 'No children to carry on.';

const STAGE_HEIGHT = scale(180);
/** An adult figure, as a share of the stage height. */
const ADULT_SHARE = 0.42;
/** The plinth-wide bake (square): slab base ~64.5% down, top face front ~58%. */
const PLINTH_BASE = 0.645;
const PLINTH_FRONT = 0.58;
const PLINTH_BACK = 0.44;
const PLINTH_ASPECT = 2.1;
/** Never smaller than a touch target. */
const MIN_TOUCH = 44;
/** Room above the row for the selected figure's step up and scale. */
const ROW_HEADROOM = 12;

/**
 * Both hosts are dark in either theme (the death screen's night, the prestige
 * Sheet's `surface="dark"`, the dark-only DepthCard), so the picker never reads
 * the light palette: dark-surface text in light mode too.
 */
export const HEIR_SURFACE = colors.dark;

/** The screen-reader label of one candidate figure. */
export function heirFigureLabel(c: Pick<HeirCandidate, 'name' | 'age' | 'inheritance'>): string {
  const money = Number.isFinite(c.inheritance) ? c.inheritance : 0;
  return `${c.name}, age ${Math.floor(c.age)}, inherits ${formatMoneyCompact(money)}`;
}

function isParentSources(v: unknown): v is ParentSources {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return ('mother' in o && typeof o.mother === 'object') || ('father' in o && typeof o.father === 'object');
}

interface FigureProps {
  candidate: HeirCandidate;
  size: number;
  selected: boolean;
  dimmed: boolean;
  reduced: boolean;
  onPress: (id: string) => void;
}

function CandidateFigure({ candidate, size, selected, dimmed, reduced, onPress }: FigureProps) {
  const step = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const fade = useRef(new Animated.Value(dimmed ? HEIR_DIM_OPACITY : 1)).current;

  useEffect(() => {
    const to = selected ? 1 : 0;
    if (reduced) {
      step.setValue(to);
      return undefined;
    }
    const anim = Animated.timing(step, {
      toValue: to,
      duration: duration.reveal,
      easing: easing.emphasized,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [selected, reduced, step]);

  useEffect(() => {
    const to = dimmed ? HEIR_DIM_OPACITY : 1;
    if (reduced) {
      fade.setValue(to);
      return undefined;
    }
    const anim = Animated.timing(fade, {
      toValue: to,
      duration: duration.reveal,
      easing: easing.standard,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [dimmed, reduced, fade]);

  const poolSize = size * 1.6;
  const parents = isParentSources(candidate.source) ? candidate.source : undefined;
  const label = heirFigureLabel(candidate);

  return (
    <View style={[styles.slot, { width: size }]}>
      {selected ? (
        <Glow
          testID={`heir-figure-glow-${candidate.id}`}
          size={poolSize}
          hue={accent.brand}
          intensity="active"
          style={{ position: 'absolute', left: (size - poolSize) / 2, bottom: -poolSize / 2 }}
        />
      ) : null}
      <MotionPressable
        testID={`heir-figure-${candidate.id}`}
        onPress={() => onPress(candidate.id)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        accessibilityHint={selected ? undefined : 'Chooses them as your heir'}
        hitSlop={size < MIN_TOUCH ? (MIN_TOUCH - size) / 2 : undefined}
      >
        <Animated.View
          testID={`heir-figure-body-${candidate.id}`}
          style={{
            width: size,
            height: size,
            opacity: fade,
            transform: [
              { translateY: step.interpolate({ inputRange: [0, 1], outputRange: [0, HEIR_STEP_Y] }) },
              { scale: step.interpolate({ inputRange: [0, 1], outputRange: [1, HEIR_STEP_SCALE] }) },
            ],
          }}
        >
          <CharacterAvatar
            seed={candidate.id}
            sex={candidate.gender || 'male'}
            age={Math.floor(candidate.age)}
            size={size}
            parents={parents}
            figure
          />
        </Animated.View>
      </MotionPressable>
    </View>
  );
}

export default function HeirPicker({
  candidates,
  selectedId,
  onSelect,
  player,
  mindsetLine,
  testID = 'heir-picker',
}: HeirPickerProps) {
  const reduced = useReducedMotion();
  const cue = useCue();
  const theme = HEIR_SURFACE;
  const screen = useWindowDimensions();
  const [width, setWidth] = React.useState<number | null>(null);
  const stageWidth = width ?? screen.width;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== width) setWidth(w);
  };

  const selected = candidates.find((c) => c.id === selectedId) ?? null;
  const inheritsValue = selected
    ? formatMoneyCompact(Number.isFinite(selected.inheritance) ? selected.inheritance : 0)
    : '';
  const handlePress = (id: string) => {
    cue('select');
    onSelect(id);
  };

  const adult = Math.round(STAGE_HEIGHT * ADULT_SHARE);
  const plinthSize = Math.min(stageWidth, STAGE_HEIGHT * PLINTH_ASPECT);
  const plinthTop = STAGE_HEIGHT - responsiveSpacing.xs - plinthSize * PLINTH_BASE;
  const plinthLeft = (stageWidth - plinthSize) / 2;
  const backFeet = plinthTop + plinthSize * PLINTH_BACK;
  const frontFeet = plinthTop + plinthSize * PLINTH_FRONT;
  const crowded = candidates.length > 4;
  const rowTop = Math.max(0, frontFeet - adult - ROW_HEADROOM);

  return (
    <View testID={testID} style={styles.root}>
      <View style={[styles.stage, { height: STAGE_HEIGHT }]} onLayout={onLayout}>
        <Image
          testID={`${testID}-plinth`}
          source={studioNightArt.plinthWide.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          style={{ position: 'absolute', width: plinthSize, height: plinthSize, top: plinthTop, left: plinthLeft }}
        />

        {/* The player: to one side, unlit, not a choice. */}
        <View
          testID={`${testID}-player`}
          pointerEvents="none"
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${player.name}, age ${Math.floor(player.age)}`}
          style={{
            position: 'absolute',
            left: plinthLeft + plinthSize * 0.12,
            top: backFeet - adult,
            width: adult,
            height: adult,
            opacity: HEIR_PLAYER_OPACITY,
          }}
        >
          <CharacterAvatar
            source={player.profile as React.ComponentProps<typeof CharacterAvatar>['source']}
            seed={player.name}
            sex={player.sex}
            age={player.age}
            size={adult}
            figure
          />
        </View>

        {candidates.length > 0 ? (
          // A horizontal scroller, so a large family never falls off-screen:
          // centred while it fits (`flexGrow` + `center`), start-aligned and
          // scrollable once it overflows.
          <ScrollView
            testID={`${testID}-row`}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.row, { top: rowTop, height: STAGE_HEIGHT - rowTop }]}
            contentContainerStyle={[
              styles.rowContent,
              { paddingLeft: adult * 0.6, paddingRight: responsiveSpacing.sm, paddingBottom: STAGE_HEIGHT - frontFeet },
            ]}
          >
            {candidates.map((c, i) => {
              const size = Math.round(adult * childFigureScale(c.age));
              const isSelected = c.id === selectedId;
              return (
                <View
                  key={c.id}
                  style={i > 0 ? (crowded ? { marginLeft: -size * 0.15 } : styles.gap) : undefined}
                >
                  <CandidateFigure
                    candidate={c}
                    size={size}
                    selected={isSelected}
                    dimmed={selected !== null && !isSelected}
                    reduced={reduced}
                    onPress={handlePress}
                  />
                </View>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {candidates.length === 0 ? (
        <Text testID={`${testID}-empty`} style={[styles.line, { color: theme.textSecondary }]}>
          {HEIR_EMPTY}
        </Text>
      ) : selected ? (
        <DepthCard level="e2" testID={`${testID}-facts`} style={styles.facts}>
          <Text testID={`${testID}-name`} style={[styles.title, { color: theme.text }]}>
            {selected.name}
          </Text>
          {selected.line ? (
            <Text style={[styles.line, { color: theme.textSecondary }]}>{selected.line}</Text>
          ) : null}
          <View
            testID={`${testID}-inherits`}
            style={styles.kv}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Inherits ${inheritsValue}`}
          >
            <Text style={[styles.kvLabel, { color: theme.textSecondary }]}>Inherits</Text>
            <Text style={[styles.kvValue, { color: theme.text }]}>{inheritsValue}</Text>
          </View>
          {selected.genes && selected.genes.length > 0 ? (
            <View style={styles.chips} testID={`${testID}-genes`}>
              {selected.genes.slice(0, 3).map((g) => (
                <View
                  key={g}
                  style={[styles.chip, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
                >
                  <Text style={[styles.chipText, { color: theme.textSecondary }]}>{g}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {mindsetLine ? (
            <Text testID={`${testID}-mindset`} style={[styles.meta, { color: theme.textMuted }]}>
              {mindsetLine}
            </Text>
          ) : null}
        </DepthCard>
      ) : (
        <Text testID={`${testID}-hint`} style={[styles.line, { color: theme.textSecondary }]}>
          {HEIR_HINT}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  stage: { position: 'relative', width: '100%', overflow: 'visible' },
  row: { position: 'absolute', left: 0, right: 0 },
  rowContent: {
    flexGrow: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  slot: { alignItems: 'center', justifyContent: 'flex-end' },
  gap: { marginLeft: responsiveSpacing.sm },
  facts: { marginTop: responsiveSpacing.md, gap: responsiveSpacing.xs, alignItems: 'stretch' },
  title: { ...tier1Title, textAlign: 'left' },
  line: { ...textStyles.body, textAlign: 'left', marginTop: responsiveSpacing.xs },
  meta: { ...textStyles.caption, textAlign: 'left' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  chip: {
    borderWidth: 1,
    borderRadius: scale(999),
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(3),
  },
  chipText: { ...textStyles.caption },
  kv: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
  },
  kvLabel: { ...textStyles.body, flex: 1 },
  kvValue: { ...textStyles.bodyStrong, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
