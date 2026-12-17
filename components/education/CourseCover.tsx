/**
 * CourseCover - a programme's cover: its subject prop on the slate plinth
 * (audit/S3.md §A7, Stage 7 wave C).
 *
 * Built on `HeroStage size="card"`: the plinth is the stage's art and the
 * prop stands on its top face in the overlay slot (the `PetStage` recipe).
 * No pool per row (S3 §1.6: the glow belongs to the app's top stage only),
 * so the hue reaches nothing here but a lit mask part.
 *
 * A subject maps to its credential object, all from bakes that already ship
 * (Stage 9 added the id badge, stethoscope, shop shutter, card and backpack);
 * `educationCoverArt` is the one table. The catalogue and an enrolled course
 * show the object unlit.
 *
 * `lit` (the Earned wall, IM4-10) draws the object with its own part lit
 * through `GlowMask`: the diploma's seal, the laptop's screen, the badge's
 * chip, the desk's lamp. Each part keeps its own light, never the sage
 * identity hue (Stage 5 screenshot rule). Light means earned.
 */
import React from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import GlowMask from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent } from '@/lib/config/theme';

/** The registry objects a course cover may stand on its plinth. */
export type CourseCoverArt =
  | 'gradCap'
  | 'diploma'
  | 'bookStack'
  | 'laptop'
  | 'briefcase'
  | 'desk'
  | 'backpack'
  | 'idBadge'
  | 'shopShutter'
  | 'card'
  | 'stethoscope';

/**
 * Subject -> its credential object (Immersive 2 IM4-10): one shipped
 * studio-night object per programme, all different, so the Earned wall reads
 * as a shelf of things a life collected rather than seven identical scrolls.
 * Pure, and the one place this lives. Unknown ids (a future programme) fall
 * back to the desk. No new art: every key is already in `studioNightArt`.
 */
const COVER_ART: Readonly<Record<string, CourseCoverArt>> = {
  high_school: 'backpack',
  police_academy: 'idBadge',
  legal_studies: 'desk',
  entrepreneurship: 'shopShutter',
  business_degree: 'briefcase',
  computer_science: 'laptop',
  masters_degree: 'diploma',
  mba: 'card',
  medical_school: 'stethoscope',
  law_school: 'bookStack',
  phd: 'gradCap',
};

export function educationCoverArt(programId: string): CourseCoverArt {
  return COVER_ART[programId] ?? 'desk';
}

/**
 * The part that lights when the credential is earned, and its own light colour
 * (a screen, chip or seal in the screen blue; a lamp or a shop window warm, the
 * Work stage's rule). Objects with no mask have no lit part: earned shows them
 * at full strength, unearned (catalogue, enrolled) they stand as they are.
 */
const LIT_PART: Readonly<Partial<Record<CourseCoverArt, { part: string; hue: string }>>> = {
  diploma: { part: 'seal', hue: accent.brand },
  laptop: { part: 'screen', hue: accent.brand },
  idBadge: { part: 'chip', hue: accent.brand },
  card: { part: 'chip', hue: accent.brand },
  briefcase: { part: 'clasp', hue: accent.brand },
  desk: { part: 'lamp', hue: accent.warning },
  shopShutter: { part: 'window', hue: accent.warning },
};

/** The lit part for a credential's object, or null when the object has none. */
export function credentialLitPart(art: CourseCoverArt): { part: string; hue: string } | null {
  return LIT_PART[art] ?? null;
}

/** The mask image for a lit part, looked up in the registry. */
function maskFor(art: CourseCoverArt, part: string): ImageSourcePropType | undefined {
  const masks: Record<string, ImageSourcePropType> = studioNightArt[art].masks;
  return masks[part];
}

/** Share of the stage height the prop fills, and where it stands (PetStage's numbers). */
const PROP_SHARE = 0.62;
const FEET_FROM_BOTTOM = 0.36;

export interface CourseCoverProps {
  /** Programme id; picks the prop through `educationCoverArt`. */
  programId: string;
  /** Earned: the credential's object with its part lit (the Earned wall). */
  lit?: boolean;
  /** Pool / mask hue for the stage (the app's identity hue). No pool is drawn. */
  hue: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function CourseCover({ programId, lit = false, hue, style, testID }: CourseCoverProps) {
  const box = STAGE_HEIGHT.card;
  const prop = Math.round(box * PROP_SHARE);
  const art = educationCoverArt(programId);
  const litPart = lit ? credentialLitPart(art) : null;
  const litMask = litPart ? maskFor(art, litPart.part) : undefined;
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
        {litPart && litMask ? (
          <GlowMask
            base={studioNightArt[art].base}
            parts={[{ part: litPart.part, source: litMask, active: true, hue: litPart.hue }]}
            transition="instant"
            style={{ width: prop, height: prop }}
            testID={testID ? `${testID}-lit` : undefined}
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
