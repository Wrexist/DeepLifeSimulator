/**
 * CourseCover - a programme's cover: its subject prop on the slate plinth
 * (audit/S3.md §A7, Stage 7 wave C).
 *
 * Built on `HeroStage size="card"`: the plinth is the stage's art and the
 * prop stands on its top face in the overlay slot (the `PetStage` recipe).
 * No pool per row (S3 §1.6: the glow belongs to the app's top stage only),
 * so the hue reaches nothing here but a lit mask part.
 *
 * The art budget is full (wave C brief), so a subject maps to the CLOSEST
 * object already in the registry. The props S3 asks for (police badge,
 * gavel, stethoscope, flask, scroll, open-shutter shop) are not baked: they
 * are listed under Owner in the wave C report, and `educationCoverArt` is the
 * one table to change when they land.
 *
 * `sealLit` draws the diploma with its wax seal lit through `GlowMask` (the
 * Earned wall). The seal keeps its own light (`accent.brand`), never the
 * sage identity hue (Stage 5 screenshot rule).
 */
import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import GlowMask from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent } from '@/lib/config/theme';

/** The registry objects a course cover may stand on its plinth. */
export type CourseCoverArt = 'gradCap' | 'diploma' | 'bookStack' | 'laptop' | 'briefcase' | 'desk';

/**
 * Subject -> the closest existing object. Pure, and the one place this lives.
 * Unknown ids (a future programme) fall back to the desk.
 */
const COVER_ART: Readonly<Record<string, CourseCoverArt>> = {
  high_school: 'bookStack',
  police_academy: 'desk',
  legal_studies: 'bookStack',
  law_school: 'bookStack',
  entrepreneurship: 'briefcase',
  business_degree: 'briefcase',
  mba: 'briefcase',
  computer_science: 'laptop',
  masters_degree: 'diploma',
  medical_school: 'desk',
  phd: 'gradCap',
};

export function educationCoverArt(programId: string): CourseCoverArt {
  return COVER_ART[programId] ?? 'desk';
}

/** Share of the stage height the prop fills, and where it stands (PetStage's numbers). */
const PROP_SHARE = 0.62;
const FEET_FROM_BOTTOM = 0.36;

export interface CourseCoverProps {
  /** Programme id; picks the prop through `educationCoverArt`. */
  programId: string;
  /** Draw the diploma with its seal lit instead of the subject prop (the Earned wall). */
  sealLit?: boolean;
  /** Pool / mask hue for the stage (the app's identity hue). No pool is drawn. */
  hue: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function CourseCover({ programId, sealLit = false, hue, style, testID }: CourseCoverProps) {
  const box = STAGE_HEIGHT.card;
  const prop = Math.round(box * PROP_SHARE);
  const art = sealLit ? 'diploma' : educationCoverArt(programId);
  return (
    <HeroStage
      source={studioNightArt.plinth.base}
      size="card"
      hue={hue}
      glow="none"
      idle="none"
      style={style}
      testID={testID}
    >
      <View pointerEvents="none" style={[styles.slot, { bottom: box * FEET_FROM_BOTTOM }]}>
        {sealLit ? (
          <GlowMask
            base={studioNightArt.diploma.base}
            parts={[{ part: 'seal', source: studioNightArt.diploma.masks.seal, active: true, hue: accent.brand }]}
            transition="instant"
            style={{ width: prop, height: prop }}
            testID={testID ? `${testID}-seal` : undefined}
          />
        ) : (
          <Image
            source={studioNightArt[art].base}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            style={{ width: prop, height: prop }}
            testID={testID ? `${testID}-prop` : undefined}
          />
        )}
      </View>
    </HeroStage>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
