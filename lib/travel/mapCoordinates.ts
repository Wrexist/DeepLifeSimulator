/**
 * Where each destination sits on the Travel map (IM4-02).
 *
 * The map is the studio-night `travel-map` bake (720x540): a plate of water
 * with the land raised on it as a 90 x 45 pixel grid, each cell 4 degrees of
 * longitude by 3 of latitude, starting at lon -168 / lat 79. The model lives
 * in `art/game-assets-v1/source/models.mjs` (`travelMap`, `MAP_GRID`), the
 * camera in `art/studio-night/manifest.json` (azimuth 0, elevation 58, fill
 * 0.96, orthographic).
 *
 * The camera is orthographic and square to the plate, so a point on the land
 * maps to the image by one affine step, and this module does that step with
 * the bake's own numbers instead of a hand-placed table of pixels. If the
 * model or the camera changes, change the constants here in the same commit:
 * `__tests__/travel/mapCoordinates.test.ts` pins a few known positions.
 *
 * Presentation only. Nothing here reads or writes game state; local trips
 * (resort, camping, road trip) have no place on a world map and get no pin.
 */

/** The baked image, in pixels. */
export const MAP_IMAGE = { width: 720, height: 540 } as const;

/** lon/lat of each destination that has a place on the map. */
export const DESTINATION_LON_LAT: Readonly<Record<string, { lon: number; lat: number }>> = {
  paris: { lon: 2.35, lat: 48.86 },
  tokyo: { lon: 139.69, lat: 35.69 },
  bali: { lon: 115.19, lat: -8.41 },
  new_york: { lon: -74.0, lat: 40.71 },
  swiss_alps: { lon: 8.2, lat: 46.6 },
  london: { lon: -0.13, lat: 51.51 },
  dubai: { lon: 55.27, lat: 25.2 },
  rome: { lon: 12.5, lat: 41.9 },
  thailand: { lon: 100.5, lat: 13.75 },
  sydney: { lon: 151.2, lat: -33.87 },
  cancun: { lon: -86.85, lat: 21.16 },
  iceland: { lon: -21.9, lat: 64.15 },
  safari: { lon: 36.8, lat: -1.29 },
  maldives: { lon: 73.5, lat: 4.2 },
};

// ---- The bake's numbers (models.mjs MAP_GRID + travelMap, manifest camera) --
const GRID = { cols: 90, rows: 45, cell: 0.05, lon0: -168, lat0: 79, lonStep: 4, latStep: 3, landTop: 0.14 };
const ELEVATION = (58 * Math.PI) / 180;
const FILL = 0.96;
/** Half extents of the oak frame, the widest part of the model. */
const FRAME_HALF_X = (GRID.cols * GRID.cell + 0.26) / 2;
const FRAME_HALF_Z = (GRID.rows * GRID.cell + 0.26) / 2;
const FRAME_TOP = 0.06;
const SEA_HALF_Z = (GRID.rows * GRID.cell + 0.14) / 2;
const SEA_TOP = 0.11;

/** View-space height of a world point (camera up axis), azimuth 0. */
const viewY = (y: number, z: number) => y * Math.cos(ELEVATION) - z * Math.sin(ELEVATION);

/**
 * The orthographic frustum the bake fitted (`frame()` in stage.mjs): the
 * silhouette is the frame and the sea's back edge, centred, filling `FILL`
 * of the limiting dimension.
 */
const FRUSTUM = (() => {
  const aspect = MAP_IMAGE.width / MAP_IMAGE.height;
  const top = Math.max(viewY(FRAME_TOP, -FRAME_HALF_Z), viewY(SEA_TOP, -SEA_HALF_Z));
  const bottom = viewY(0, FRAME_HALF_Z);
  const h = Math.max((2 * FRAME_HALF_X) / aspect, top - bottom) / FILL;
  const cy = (top + bottom) / 2;
  return { left: (-h * aspect) / 2, width: h * aspect, top: cy + h / 2, height: h };
})();

/** A position as fractions (0..1) of the image's width and height. */
export interface MapPoint {
  x: number;
  y: number;
}

/** Where a lon/lat lands on the map image, as fractions of its size. */
export function projectLonLat(lon: number, lat: number): MapPoint {
  const x = -(GRID.cols * GRID.cell) / 2 + ((lon - GRID.lon0) / GRID.lonStep) * GRID.cell;
  const z = -(GRID.rows * GRID.cell) / 2 + ((GRID.lat0 - lat) / GRID.latStep) * GRID.cell;
  return {
    x: (x - FRUSTUM.left) / FRUSTUM.width,
    y: (FRUSTUM.top - viewY(GRID.landTop, z)) / FRUSTUM.height,
  };
}

/** The pin for a destination, or null when it has no place on the map. */
export function mapPointFor(destinationId: string): MapPoint | null {
  const at = Object.prototype.hasOwnProperty.call(DESTINATION_LON_LAT, destinationId)
    ? DESTINATION_LON_LAT[destinationId]
    : undefined;
  return at ? projectLonLat(at.lon, at.lat) : null;
}

/**
 * The band of the image the plate occupies (fractions of height), so the app
 * can crop the clear sky above and below it. The frame's back edge to its
 * front edge, with a little room for the contact shadow.
 */
export const MAP_PLATE_BAND = (() => {
  const top = (FRUSTUM.top - viewY(FRAME_TOP, -FRAME_HALF_Z)) / FRUSTUM.height;
  const bottom = (FRUSTUM.top - viewY(0, FRAME_HALF_Z)) / FRUSTUM.height;
  const pad = 0.02;
  return { top: Math.max(0, top - pad), bottom: Math.min(1, bottom + pad) };
})();
