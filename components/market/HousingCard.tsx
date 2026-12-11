/**
 * HousingCard - one rung of the Market's housing ladder, Zillow-style
 * (immersive Stage 6, S2 L2: "one asset set, two screens").
 *
 * The art is the SAME scene the Home stage shows for that tenancy
 * (`rentalSceneId` in lib/home/homeScene.ts, the table `resolveHomeScene`
 * reads), at `HeroStage size="card"`. The current home is a selected
 * `DepthCard` with its window lit (and the screen's one quiet pool); every
 * other tier keeps its windows dark. Under the art: the name, the rent as
 * `number.medium` in white ("$480 /wk"), and the weekly effects as one icon
 * line. A tier the player cannot sign for yet shows its reason beside a lock
 * in `textSecondary` (a gate, never red).
 *
 * The press is the screen's own handler: move in, move house or move out,
 * with their confirmations.
 */
import React from 'react';
import { StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Lock } from 'lucide-react-native';
import { accent, colors } from '@/lib/config/theme';
import { kicker, numberStyles, tier2, tier4, textCaps } from '@/lib/config/hierarchy';
import { HOME_SCENE_PARTS, rentalSceneId, type HomeSceneId } from '@/lib/home/homeScene';
import { responsiveSpacing, scale } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import HeroStage from '@/components/stage/HeroStage';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import EffectLine, { type Effect } from './EffectLine';

/** Window light: the warm household hue Home's stage lights it in (HomeStage LIGHT_HUE.window). */
export const WINDOW_HUE = accent.warning;

/** The scene's window mask, lit or dark. Empty when the scene has no window part. */
export function sceneWindowMasks(sceneId: HomeSceneId, lit: boolean): GlowMaskPart[] {
  const part = HOME_SCENE_PARTS[sceneId].window;
  const masks = studioNightArt[sceneId].masks as Record<string, ImageSourcePropType>;
  if (!part || !masks[part]) return [];
  return [{ part, source: masks[part], active: lit, hue: WINDOW_HUE }];
}

export interface HousingCardProps {
  tierId: string;
  name: string;
  /** "$480 /wk". */
  rentLabel: string;
  current: boolean;
  /** Not current and not allowed. */
  locked: boolean;
  lockReason?: string | null;
  effects: readonly Effect[];
  onPress: () => void;
  accessibilityLabel: string;
}

export default function HousingCard({
  tierId,
  name,
  rentLabel,
  current,
  locked,
  lockReason,
  effects,
  onPress,
  accessibilityLabel,
}: HousingCardProps) {
  const sceneId = rentalSceneId(tierId);
  const testID = `market-home-${tierId}`;
  return (
    <DepthCard
      testID={testID}
      level="e1"
      selected={current}
      padding="compact"
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={current ? 'Move out' : locked ? undefined : 'Move in'}
      style={[styles.card, locked && styles.locked]}
    >
      <HeroStage
        testID={`${testID}-scene`}
        source={studioNightArt[sceneId].base}
        masks={sceneWindowMasks(sceneId, current)}
        size="card"
        glow={current ? 'quiet' : 'none'}
        hue={WINDOW_HUE}
        idle="none"
        scrimEdges={false}
      />
      {current ? (
        <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>Your home</Text>
      ) : null}
      <View style={styles.titleRow}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>{name}</Text>
        <Text style={styles.rent} testID={`${testID}-rent`} maxFontSizeMultiplier={textCaps.number}>{rentLabel}</Text>
      </View>
      <EffectLine effects={effects} spokenSuffix="per week" testID={`${testID}-effects`} />
      {current ? (
        <Text style={styles.hint} maxFontSizeMultiplier={textCaps.body}>Tap to move out</Text>
      ) : locked ? (
        <View style={styles.gate}>
          <Lock size={scale(11)} color={colors.dark.textSecondary} />
          <Text style={styles.hint} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
            {lockReason || 'Not available yet'}
          </Text>
        </View>
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: responsiveSpacing.compact, gap: responsiveSpacing.xs },
  locked: { opacity: 0.7 },
  kicker: { ...kicker, color: colors.dark.textSecondary },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: responsiveSpacing.sm },
  name: { ...tier2, color: colors.dark.text, flexShrink: 1 },
  rent: { ...numberStyles.medium, color: colors.dark.text },
  gate: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  hint: { ...tier4, color: colors.dark.textSecondary, flexShrink: 1 },
});
