/**
 * IM4-02: the Travel map pins are projected with the bake's own numbers.
 * The expected pixels were measured by drawing these exact points over the
 * baked `travel-map.webp` (each lands on its city on the pixel map); if the
 * model or camera changes, re-measure and update both.
 */
import { DESTINATIONS } from '@/lib/travel/destinations';
import {
  DESTINATION_LON_LAT,
  MAP_IMAGE,
  MAP_PLATE_BAND,
  mapPointFor,
  projectLonLat,
} from '@/lib/travel/mapCoordinates';

const px = (id: string) => {
  const p = mapPointFor(id)!;
  return { x: p.x * MAP_IMAGE.width, y: p.y * MAP_IMAGE.height };
};

describe('travel map coordinates', () => {
  it('every international destination has a pin and every local trip has none', () => {
    for (const d of DESTINATIONS) {
      const local = d.country === 'Local';
      expect(mapPointFor(d.id) === null).toBe(local);
    }
    // No stale ids in the table.
    const ids = new Set(DESTINATIONS.map((d) => d.id));
    for (const id of Object.keys(DESTINATION_LON_LAT)) expect(ids.has(id)).toBe(true);
  });

  it('lands on the measured pixels of the bake', () => {
    const cases: [string, number, number][] = [
      ['paris', 342.5, 184.9],
      ['tokyo', 591.8, 211.9],
      ['new_york', 203.9, 201.6],
      ['sydney', 612.7, 354.7],
      ['safari', 405.0, 287.8],
    ];
    for (const [id, x, y] of cases) {
      const p = px(id);
      expect(p.x).toBeCloseTo(x, 0);
      expect(p.y).toBeCloseTo(y, 0);
    }
  });

  it('keeps geography in order and every pin inside the plate band', () => {
    expect(px('new_york').x).toBeLessThan(px('london').x);
    expect(px('london').x).toBeLessThan(px('tokyo').x);
    expect(px('iceland').y).toBeLessThan(px('rome').y);
    expect(px('rome').y).toBeLessThan(px('sydney').y);
    for (const id of Object.keys(DESTINATION_LON_LAT)) {
      const p = mapPointFor(id)!;
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1);
      expect(p.y).toBeGreaterThan(MAP_PLATE_BAND.top);
      expect(p.y).toBeLessThan(MAP_PLATE_BAND.bottom);
    }
  });

  it('is linear in lon and lat (orthographic, square to the plate)', () => {
    const a = projectLonLat(0, 0);
    const b = projectLonLat(40, 0);
    const c = projectLonLat(80, 0);
    expect(b.x - a.x).toBeCloseTo(c.x - b.x, 10);
    expect(b.y).toBeCloseTo(a.y, 10);
  });
});
