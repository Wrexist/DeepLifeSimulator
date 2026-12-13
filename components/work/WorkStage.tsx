/**
 * WorkStage - the Work tab's place (immersive Stage 6, S2 §1 "Work target:
 * the workplace stage").
 *
 *   HeroStage size="hero" of the workplace the held job is drawn in
 *   (`workArtwork`), its screen / lamp / LED masks LIT while the player is
 *   employed: on shift. The same rule as Home's room, where a job lights the
 *   screen, so the two stages agree. Without a job the stage shows the
 *   recommended first job's workplace with every light OFF.
 *
 * The caption rides HeroStage's in-flow `header` slot ABOVE the art (never
 * over it, Stage 5): kicker, job title, one status line, and the weekly pay
 * as the screen's one `NumberHero` (size `large`, white) with "/week".
 *
 * Every light part keeps its own colour (Stage 4 finding): a screen or LED is
 * the screen's blue, a lamp or a window warm. The pool takes the scene's
 * light hue. Motion is HeroStage's (one gated drift loop); GlowMask reveals a
 * part only on a change, so taking a job lights the screen once.
 *
 * Accessibility: the scene is one image whose label says, in words, whether
 * the workplace is lit (SYSTEM 5.5 rule 2); the caption is its own text.
 */
import React from 'react';
import { StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import HeroStage from '@/components/stage/HeroStage';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import NumberHero from '@/components/ui/NumberHero';
import { workLightOn, type WorkArtKey } from '@/lib/config/workArtwork';
import { accent, colors } from '@/lib/config/theme';
import { kicker as kickerStyle, tier1Title, tier4, textCaps } from '@/lib/config/hierarchy';
import { formatMoney } from '@/utils/moneyFormatting';
import { fontScale, responsiveSpacing } from '@/utils/scaling';

/** The parts that mean "someone is working here", each in its own light colour. */
export const WORK_LIGHT_HUE: Readonly<Record<string, string>> = {
  screen: accent.brand,
  led: accent.brand,
  lamp: accent.warning,
};

/** Where a scene has no screen, lamp or LED, its window is the one light. */
const FALLBACK_PART = 'window';

/**
 * The GlowMask parts for a workplace. Without `share`: every working light
 * the bake has, all on (`lit`) or all off. With `share` (0-1, where the job
 * stands on its ladder, Immersive 2 IM2 W7): the screen or LED from the first
 * rung, the lamp from `LAMP_SHARE`, and the window joins at the top rung
 * (`workLightOn`). Pure, exported for the render tests.
 */
export function workStageParts(artKey: WorkArtKey, lit: boolean, share?: number): GlowMaskPart[] {
  const masks = studioNightArt[artKey].masks as Record<string, ImageSourcePropType>;
  const working = Object.keys(WORK_LIGHT_HUE).filter((part) => masks[part]);
  if (working.length > 0) {
    const parts: GlowMaskPart[] = working.map((part) => ({
      part,
      source: masks[part],
      active: lit && (share === undefined || workLightOn(part, share)),
      hue: WORK_LIGHT_HUE[part],
    }));
    if (share !== undefined && masks[FALLBACK_PART]) {
      parts.push({ part: FALLBACK_PART, source: masks[FALLBACK_PART], active: lit && workLightOn(FALLBACK_PART, share), hue: accent.warning });
    }
    return parts;
  }
  if (masks[FALLBACK_PART]) {
    return [{ part: FALLBACK_PART, source: masks[FALLBACK_PART], active: lit, hue: accent.warning }];
  }
  return [];
}

export interface WorkStageProps {
  artKey: WorkArtKey;
  /** On shift: the working lights are on. */
  lit: boolean;
  /** 0-1, where the held job stands on its ladder; picks which lights are on. Omitted: all of them. */
  share?: number;
  /** "Current Job" while employed; omitted without one. */
  kicker?: string;
  title: string;
  line?: string;
  /** Weekly pay, already the paid figure (`paidWeeklyCareerSalary`). */
  weeklyPay: number;
  testID?: string;
}

export default function WorkStage({ artKey, lit, share, kicker, title, line, weeklyPay, testID = 'work-stage' }: WorkStageProps) {
  const parts = workStageParts(artKey, lit, share);
  const hue = lit ? (parts[0]?.hue ?? accent.brand) : accent.brand;

  const header = (
    <View style={styles.caption} testID={`${testID}-caption`}>
      <View style={styles.captionText}>
        {kicker ? (
          <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>{kicker}</Text>
        ) : null}
        <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>{title}</Text>
        {line ? (
          <Text style={styles.line} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>{line}</Text>
        ) : null}
      </View>
      <View style={styles.pay}>
        <NumberHero
          size="large"
          value={weeklyPay}
          countUp
          testID={`${testID}-pay`}
          accessibilityLabel={`Weekly pay ${formatMoney(weeklyPay)} a week`}
        />
        <Text style={styles.per} maxFontSizeMultiplier={textCaps.body}>/week</Text>
      </View>
    </View>
  );

  return (
    <HeroStage
      testID={testID}
      source={studioNightArt[artKey].base}
      masks={parts}
      hue={hue}
      size="hero"
      glow={lit ? 'ambient' : 'quiet'}
      header={header}
      accessibilityLabel={lit ? `Your workplace, lights on: you are on shift as ${title}` : 'A workplace with its lights off: no job yet'}
    />
  );
}

const styles = StyleSheet.create({
  caption: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: responsiveSpacing.md,
  },
  captionText: { flex: 1, gap: responsiveSpacing.xs },
  kicker: { ...kickerStyle, color: colors.dark.textSecondary },
  title: { ...tier1Title, color: colors.dark.text },
  line: {
    ...tier4,
    lineHeight: fontScale(16),
    color: colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  pay: { alignItems: 'flex-end' },
  per: { ...tier4, color: colors.dark.textSecondary },
});
