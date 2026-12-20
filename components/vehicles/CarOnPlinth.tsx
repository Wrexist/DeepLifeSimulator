/**
 * CarOnPlinth - a vehicle standing on the slate plinth (audit/S3.md §B10,
 * "the turntable look", with current art).
 *
 * Back to front: an optional `artCanvas` bay, the wide plinth, then the car
 * with its wheels on the plinth's far rim, so the car overlaps the plinth's
 * top. Used by the Garage stage (the active car, under the stage caption),
 * the vehicle detail stage, and every dealership card.
 *
 * Art (art reset, 2026-12-20): the 14 cars and motorcycles are transparent
 * 512 px style-R renders, all standing on one ground line near 87% of the
 * canvas (scripts/art/import-generated.mjs, class `vehicle`). The two aircraft
 * are still the OPAQUE 256 px squares on baked navy (pending regeneration).
 * The frame is cropped at each vehicle's own ground line
 * (`VEHICLE_GROUND_LINE`) and its bottom edge sits on the plinth's far rim;
 * for the opaque aircraft that cut reads as the rim rather than as a hard line
 * across the plinth's lit top, and the bay behind is the art's own navy
 * (`uiPalette.artCanvas`), so their crop edges disappear on dark cards.
 *
 * No glow here: a catalogue row never carries its own pool (S3 §1.6); the
 * stage the component sits in owns the glow. Decorative: the owning row or
 * stage carries the accessible name.
 */
import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Car } from 'lucide-react-native';
import { uiPalette } from '@/lib/config/theme';
import { VEHICLES_ART } from '@/lib/content/lifeArtAssets';
import { responsiveBorderRadius, scale } from '@/utils/scaling';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useTheme } from '@/hooks/useTheme';

/**
 * Where each vehicle's ground line (its lowest wheel or skid) sits inside its
 * square, measured on its alpha (the lowest row more than 2% solid). The
 * generated vehicles stand on one line by construction (0.85-0.88); the two
 * aircraft keep their measurements from the old opaque art.
 */
export const VEHICLE_GROUND_LINE: Record<string, number> = {
  compact_hatchback: 0.86,
  cruiser_motorcycle: 0.85,
  economy_sedan: 0.87,
  exotic_supercar: 0.87,
  family_suv: 0.87,
  light_jet: 0.8,
  luxury_sedan: 0.87,
  luxury_suv: 0.86,
  muscle_car: 0.87,
  sedan_premium: 0.87,
  sport_motorcycle: 0.86,
  sports_coupe: 0.87,
  standard_motorcycle: 0.88,
  supercar_entry: 0.87,
  used_suv: 0.87,
  utility_helicopter: 0.72,
};
/** Top of the crop: above the tallest subject (the sport motorcycle's mirrors, 0.119). */
const CAR_CROP_TOP = 0.11;
/** The crop ends one row band under the ground line, so the tyres keep their contact shadow. */
const groundCrop = (id: string) => (VEHICLE_GROUND_LINE[id] ?? 0.88) + 0.01;
/** `plinth-wide.webp` alpha box inside its 512 px square: far rim 0.367, base 0.645. */
const PLINTH_FAR_RIM = 0.395;
const PLINTH_BASE = 0.645;
/** The car's square is this share of the plinth's square. */
const CAR_TO_PLINTH = 0.66;

export interface CarOnPlinthProps {
  /** The vehicle / template id (keys `VEHICLES_ART`). */
  id: string;
  /** Plinth square width in pt. Default scale(240). */
  width?: number;
  /** Draw the navy bay behind the pair (cards). Default true. */
  bay?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The art source for a vehicle id, or undefined (the AcquireSheet reads it too). */
export function vehicleArtSource(id: string) {
  return Object.prototype.hasOwnProperty.call(VEHICLES_ART, id) ? VEHICLES_ART[id] : undefined;
}

/** Layout of the pair for a plinth square of `p` pt (exported for the geometry test). */
export function carOnPlinthLayout(p: number, id = '') {
  const car = p * CAR_TO_PLINTH;
  const frameH = car * (groundCrop(id) - CAR_CROP_TOP);
  const plinthTop = frameH - p * PLINTH_FAR_RIM;
  const height = plinthTop + p * PLINTH_BASE;
  return {
    height,
    plinth: { top: plinthTop, size: p },
    frame: { top: 0, width: car, height: frameH, left: (p - car) / 2 },
    /** The car's bottom edge, in the box: where its wheels meet the rim. */
    wheelLine: frameH,
    /** The plinth's far rim, in the box. */
    farRim: plinthTop + p * PLINTH_FAR_RIM,
  };
}

export default function CarOnPlinth({ id, width = scale(240), bay = true, style, testID }: CarOnPlinthProps) {
  const { theme } = useTheme();
  const L = carOnPlinthLayout(width, id);
  const source = vehicleArtSource(id);
  return (
    <View
      style={[styles.root, bay && { backgroundColor: uiPalette.artCanvas }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <View style={{ width, height: L.height }}>
        <Image
          source={studioNightArt.plinthWide.base}
          style={[styles.abs, { top: L.plinth.top, left: 0, width, height: width }]}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          testID={testID ? `${testID}-plinth` : undefined}
        />
        <View
          style={[styles.abs, styles.frame, { top: L.frame.top, left: L.frame.left, width: L.frame.width, height: L.frame.height }]}
          testID={testID ? `${testID}-car` : undefined}
        >
          {source ? (
            <Image
              source={source}
              style={{ position: 'absolute', top: -L.frame.width * CAR_CROP_TOP, left: 0, width: L.frame.width, height: L.frame.width }}
              resizeMode="contain"
              resizeMethod="resize"
              fadeDuration={0}
              accessible={false}
            />
          ) : (
            <View style={styles.fallback}>
              <Car size={scale(28)} color={theme.textSecondary} />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: responsiveBorderRadius.lg,
  },
  abs: { position: 'absolute' },
  frame: { overflow: 'hidden', borderRadius: responsiveBorderRadius.md },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
