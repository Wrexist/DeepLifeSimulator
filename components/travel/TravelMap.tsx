/**
 * TravelMap - the world on the Travel app's Destinations tab (IM4-02).
 *
 * The studio-night `travel-map` bake (a stylised pixel world raised on a
 * plate of water) with one pin per destination that has a place on the map.
 * Light means state: a visited place is a lit disc, the place you are on a
 * trip to also carries a ring, and a place you have not been is a dim hollow
 * dot. Nothing moves: no loop, no pulse, so there is no Reduce Motion path to
 * keep.
 *
 * The pins are not buttons. Europe puts London, Paris, the Alps and Rome a
 * few points apart, so a tap could not name one of them reliably; the cards
 * under the map stay the way into a destination. The map is one accessible
 * image whose label says which places are lit.
 *
 * Positions come from `lib/travel/mapCoordinates.ts`, which projects lon/lat
 * with the bake's own grid and camera numbers. The image is cropped to the
 * plate (`MAP_PLATE_BAND`), so the clear sky above and below it costs no
 * screen height.
 */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { DESTINATIONS } from '@/lib/travel/destinations';
import { MAP_IMAGE, MAP_PLATE_BAND, mapPointFor } from '@/lib/travel/mapCoordinates';
import { accent, withAlpha } from '@/lib/config/theme';
import { scale } from '@/utils/scaling';

export interface TravelMapProps {
  /** Destination ids the life has been to (`travel.visitedDestinations`). */
  visited: readonly string[];
  /** The destination of the trip in progress, if any. */
  currentId?: string;
  /** Dim colour for an unvisited pin. */
  mutedColor: string;
  testID?: string;
}

export interface MapPin {
  id: string;
  name: string;
  /** Fractions of the cropped map's width and height. */
  left: number;
  top: number;
  state: 'current' | 'visited' | 'unvisited';
}

const BAND = MAP_PLATE_BAND.bottom - MAP_PLATE_BAND.top;

/** The pins to draw, in destination order. Pure, so it is tested directly. */
export function travelMapPins(visited: readonly string[], currentId?: string): MapPin[] {
  const seen = new Set(visited);
  const pins: MapPin[] = [];
  for (const dest of DESTINATIONS) {
    const point = mapPointFor(dest.id);
    if (!point) continue;
    pins.push({
      id: dest.id,
      name: dest.name,
      left: point.x,
      top: (point.y - MAP_PLATE_BAND.top) / BAND,
      state: dest.id === currentId ? 'current' : seen.has(dest.id) ? 'visited' : 'unvisited',
    });
  }
  return pins;
}

/** The map's accessibility label: which places are lit, in words. */
export function travelMapLabel(pins: readonly MapPin[]): string {
  const current = pins.find((p) => p.state === 'current');
  const visited = pins.filter((p) => p.state === 'visited').map((p) => p.name);
  const parts = [`World map, ${pins.length} places`];
  if (visited.length > 0) parts.push(`visited: ${visited.join(', ')}`);
  else if (!current) parts.push('none visited yet');
  if (current) parts.push(`on a trip in ${current.name}`);
  return parts.join('. ');
}

const DOT = scale(9);
const HALO = scale(18);
const RING = scale(20);
const DIM = scale(6);

export default function TravelMap({ visited, currentId, mutedColor, testID }: TravelMapProps) {
  const pins = travelMapPins(visited, currentId);
  const aspect = MAP_IMAGE.width / (MAP_IMAGE.height * BAND);
  return (
    <View
      testID={testID}
      style={[styles.frame, { aspectRatio: aspect }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={travelMapLabel(pins)}
    >
      <Image
        source={studioNightArt.travelMap.base}
        resizeMode="stretch"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
        style={[styles.image, { height: `${100 / BAND}%`, top: `${(-MAP_PLATE_BAND.top / BAND) * 100}%` }]}
      />
      {pins.map((pin) => (
        <View
          key={pin.id}
          testID={testID ? `${testID}-pin-${pin.id}` : undefined}
          accessibilityLabel={`${pin.name}, ${pin.state}`}
          pointerEvents="none"
          style={[styles.pinAnchor, { left: `${pin.left * 100}%`, top: `${pin.top * 100}%` }]}
        >
          {pin.state === 'unvisited' ? (
            <View style={[styles.dim, { borderColor: withAlpha(mutedColor, 0.8) }]} />
          ) : (
            <>
              {pin.state === 'current' ? <View style={[styles.ring, { borderColor: accent.brand }]} /> : null}
              <View style={[styles.halo, { backgroundColor: withAlpha(accent.brand, 0.28) }]} />
              <View style={[styles.dot, { backgroundColor: accent.brand }]} />
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden' },
  image: { position: 'absolute', left: 0, width: '100%' },
  // A zero-size anchor at the pin's point; each mark centres on it.
  pinAnchor: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  dim: { position: 'absolute', width: DIM, height: DIM, borderRadius: DIM / 2, borderWidth: 1 },
  halo: { position: 'absolute', width: HALO, height: HALO, borderRadius: HALO / 2 },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2 },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1.5 },
});
