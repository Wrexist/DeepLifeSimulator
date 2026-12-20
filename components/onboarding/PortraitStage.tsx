/**
 * Create Character's portrait stage (S1 O5): the character, large, standing
 * on the slate plinth, with the name on the stage and the age scrubber under
 * it.
 *
 * The face used to be 88 pt in a ring at the top left, smaller than the
 * Continue button, with "Preview aging" folded away although aging is the
 * avatar system's best feature. Now:
 *
 *   - the avatar at `PORTRAIT_SIZE` on `studioNightArt.plinth`
 *   - Randomize as a dice icon button at the stage's top right
 *   - the name as the stage's title, with one plain Shuffle icon button
 *   - an always-visible age scrubber (18 / 30 / 45 / 65 / 80) that re-renders
 *     the avatar at that age. PREVIEW ONLY: the character still starts at the
 *     scenario's age; the line under the scrubber says so.
 *
 * The avatar stands on the plinth as a sculpted bust (`figure`, owner
 * decision 2026-12-20, `lib/avatar/bust.ts`): the closest bust of the fixed
 * set to the choices below, which updates as they change and as the scrubber
 * moves the age across a band. A bust is a finished picture, so there is no
 * blink.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Dices, Shuffle } from 'lucide-react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { colors, radius } from '@/lib/config/theme';
import { tier1Title, tier4 } from '@/lib/config/hierarchy';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

const THEME = colors.dark;

/** The hero avatar's size (S1 O5: "about scale(160)"). */
export const PORTRAIT_SIZE = scale(160);
/** The plinth under it, at the Home stage's plinth-to-avatar ratio (104 : 72). */
const PLINTH_SIZE = Math.round(PORTRAIT_SIZE * (104 / 72));
/** The plinth bake's top face sits about 45% down its canvas; its base ends near 70%. */
const PLINTH_FACE = 0.45;
const PLINTH_BASE = 0.7;
const PLINTH_TOP = PORTRAIT_SIZE - PLINTH_SIZE * PLINTH_FACE;
const STAGE_FIGURE_HEIGHT = PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE;

/** The scrubber's ticks (S1 O5). */
export const AGE_TICKS = [18, 30, 45, 65, 80] as const;

/** The line under the scrubber: the preview never changes the starting age. */
export function agePreviewLine(previewAge: number | null, startAge: number): string {
  const start = Math.round(startAge);
  if (previewAge == null || previewAge === start) return `You start at ${start}.`;
  return `Preview at ${previewAge}. You start at ${start}.`;
}

export interface AgeScrubberProps {
  /** The tick on show, or null for the starting age. */
  value: number | null;
  startAge: number;
  /** Tapping the active tick again returns to the starting age. */
  onChange: (age: number | null) => void;
}

export function AgeScrubber({ value, startAge, onChange }: AgeScrubberProps) {
  return (
    <View style={styles.scrubber} testID="age-scrubber">
      <View style={[styles.track, { backgroundColor: THEME.surfaceInset, borderColor: THEME.border }]}>
        {AGE_TICKS.map((age) => {
          const active = value === age;
          return (
            <Pressable
              key={age}
              testID={`age-tick-${age}`}
              accessibilityRole="button"
              accessibilityLabel={`Preview at age ${age}`}
              accessibilityState={{ selected: active }}
              onPress={() => onChange(active ? null : age)}
              style={({ pressed }) => [
                styles.tick,
                active && { backgroundColor: THEME.surfaceElevated, borderColor: THEME.border },
                pressed && { opacity: PRESSED_OPACITY },
              ]}
            >
              <Text style={[styles.tickText, { color: active ? THEME.text : THEME.textSecondary }]}>{age}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.scrubberLine}>{agePreviewLine(value, startAge)}</Text>
    </View>
  );
}

export interface PortraitStageProps {
  /** The avatar, rendered by the screen at the preview age. */
  avatar: React.ReactNode;
  name: string;
  onShuffleName: () => void;
  onRandomize: () => void;
  previewAge: number | null;
  startAge: number;
  onPreviewAge: (age: number | null) => void;
}

export default function PortraitStage({
  avatar,
  name,
  onShuffleName,
  onRandomize,
  previewAge,
  startAge,
  onPreviewAge,
}: PortraitStageProps) {
  return (
    <View style={styles.stage} testID="portrait-stage">
      <Pressable
        testID="portrait-randomize"
        accessibilityRole="button"
        accessibilityLabel="Randomize appearance"
        onPress={onRandomize}
        style={({ pressed }) => [styles.iconButton, styles.dice, { backgroundColor: THEME.surfaceElevated, borderColor: THEME.border }, pressed && { opacity: PRESSED_OPACITY }]}
      >
        <Dices size={scale(20)} color={THEME.text} />
      </Pressable>

      <View style={styles.figure}>
        <Image
          source={studioNightArt.plinth.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          style={styles.plinth}
        />
        <View style={styles.avatar}>{avatar}</View>
      </View>

      <View style={styles.nameRow}>
        <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
          {name}
        </Text>
        <Pressable
          testID="portrait-shuffle-name"
          accessibilityRole="button"
          accessibilityLabel="Shuffle name"
          onPress={onShuffleName}
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Shuffle size={scale(18)} color={THEME.textSecondary} />
        </Pressable>
      </View>

      <AgeScrubber value={previewAge} startAge={startAge} onChange={onPreviewAge} />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    paddingTop: responsiveSpacing.sm,
  },
  dice: {
    position: 'absolute',
    top: 0,
    right: 0,
    zIndex: 1,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  iconButton: {
    minWidth: MIN_TARGET,
    minHeight: MIN_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  figure: {
    width: PLINTH_SIZE,
    height: STAGE_FIGURE_HEIGHT,
    alignItems: 'center',
  },
  plinth: {
    position: 'absolute',
    left: 0,
    top: PLINTH_TOP,
    width: PLINTH_SIZE,
    height: PLINTH_SIZE,
  },
  avatar: {
    width: PORTRAIT_SIZE,
    height: PORTRAIT_SIZE,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.xs,
    marginTop: responsiveSpacing.sm,
    maxWidth: '100%',
  },
  name: {
    ...tier1Title,
    color: THEME.text,
    flexShrink: 1,
    textAlign: 'center',
  },
  scrubber: {
    width: '100%',
    gap: responsiveSpacing.xs,
    marginTop: responsiveSpacing.sm,
  },
  track: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.control,
    padding: scale(2),
  },
  tick: {
    flex: 1,
    minHeight: MIN_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tickText: {
    fontSize: tier4.fontSize,
    lineHeight: tier4.lineHeight,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  scrubberLine: {
    ...tier4,
    color: THEME.textMuted,
    textAlign: 'center',
  },
});
