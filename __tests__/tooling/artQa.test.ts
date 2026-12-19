/**
 * The studio-night art QA checks (scripts/lib/artQa.mjs), on tiny in-memory
 * fixture images. The CLI (scripts/art-qa.mjs) only decodes files and prints
 * these results, so what is proven here is what CI enforces on art/ changes.
 */

type ArtQa = typeof import('../../scripts/lib/artQa.mjs');
let Q: ArtQa;

beforeAll(async () => {
  Q = await import('../../scripts/lib/artQa.mjs');
});

type Img = { width: number; height: number; data: Uint8ClampedArray };
type Px = [number, number, number, number];

/** w x h image filled with `bg`, with the rect [x0,y0,x1) x [y0,y1) set to `fg`. */
function img(w: number, h: number, bg: Px, fg?: Px, rect?: [number, number, number, number]): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = rect && x >= rect[0] && x < rect[2] && y >= rect[1] && y < rect[3];
    data.set(inside && fg ? fg : bg, (y * w + x) * 4);
  }
  return { width: w, height: h, data };
}
const CLEAR: Px = [0, 0, 0, 0];
const CREAM: Px = [240, 230, 210, 255]; // HSV s = 30/240 = 0.125
const ORANGE: Px = [255, 102, 0, 255]; // HSV s = 1
const WHITE: Px = [255, 255, 255, 255];

describe('size', () => {
  it('passes only the exact class size', () => {
    expect(Q.checkSize(img(720, 540, CLEAR), 'scene').pass).toBe(true);
    expect(Q.checkSize(img(720, 541, CLEAR), 'scene').pass).toBe(false);
    expect(Q.checkSize(img(512, 512, CLEAR), 'hero').pass).toBe(true);
    expect(Q.checkSize(img(1080, 810, CLEAR), 'scene-r').pass).toBe(true);
    expect(Q.checkSize(img(1200, 900, CLEAR), 'scene-r').pass).toBe(false);
  });
  it('keeps the generated scene class at the bake scene\'s 4:3, so normalised hotspots carry over', () => {
    const { scene, 'scene-r': r } = Q.SIZE_CLASSES;
    expect(r.width / r.height).toBeCloseTo(scene.width / scene.height, 9);
  });
  it('fails an unknown class instead of skipping it', () => {
    expect(Q.checkSize(img(4, 4, CLEAR), 'poster').pass).toBe(false);
  });
});

describe('alpha coverage', () => {
  it('passes an object on a transparent background', () => {
    expect(Q.checkAlpha(img(10, 10, CLEAR, CREAM, [3, 3, 7, 7])).pass).toBe(true);
  });
  it('fails an empty image', () => {
    expect(Q.checkAlpha(img(10, 10, CLEAR)).pass).toBe(false);
  });
  it('fails a full rectangle (a baked slab)', () => {
    expect(Q.checkAlpha(img(10, 10, CREAM)).pass).toBe(false);
  });
  it('fails a filled corner even when enough of the image is clear', () => {
    // 6x6 object in the top-left corner of a 10x10: 64% clear, but the corner is solid.
    const c = Q.alphaCoverage(img(10, 10, CLEAR, CREAM, [0, 0, 6, 6]));
    expect(c.clear).toBeGreaterThan(Q.LIMITS.minClearFraction);
    expect(Q.checkAlpha(img(10, 10, CLEAR, CREAM, [0, 0, 6, 6])).pass).toBe(false);
  });
});

describe('saturation', () => {
  it('measures HSV saturation over opaque pixels only', () => {
    // Transparent orange around a cream object must not count.
    const i = img(10, 10, [255, 102, 0, 0], CREAM, [2, 2, 8, 8]);
    expect(Q.meanSaturation(i)).toBeCloseTo(0.125, 3);
    expect(Q.checkSaturation(i).pass).toBe(true);
  });
  it('fails a broken, fully saturated file (a flat colour fill)', () => {
    expect(Q.checkSaturation(img(10, 10, CLEAR, ORANGE, [2, 2, 8, 8])).pass).toBe(false);
  });
  it('passes rich real colour: the old 0.55 style cap is gone', () => {
    // s = 0.64, the most saturated style-R scene (destination-lounge).
    expect(Q.checkSaturation(img(4, 4, [200, 72, 72, 255])).pass).toBe(true);
  });
  it('sits on the 0.80 sanity line', () => {
    // max 200, min 41 -> s = 0.795 passes; min 39 -> 0.805 fails.
    expect(Q.checkSaturation(img(4, 4, [200, 41, 41, 255])).pass).toBe(true);
    expect(Q.checkSaturation(img(4, 4, [200, 39, 39, 255])).pass).toBe(false);
  });
});

describe('mask registration', () => {
  const image = img(10, 10, CLEAR, CREAM, [2, 2, 8, 8]);
  it('passes a mask inside the image alpha', () => {
    expect(Q.checkMask(img(10, 10, CLEAR, WHITE, [3, 3, 5, 5]), image).pass).toBe(true);
  });
  it('fails a mask that spills outside the object', () => {
    const r = Q.maskRegistration(img(10, 10, CLEAR, WHITE, [0, 0, 5, 5]), image);
    expect(r.outside).toBeGreaterThan(0);
    expect(Q.checkMask(img(10, 10, CLEAR, WHITE, [0, 0, 5, 5]), image).pass).toBe(false);
  });
  it('fails an empty mask: a declared glow part that renders nothing', () => {
    expect(Q.checkMask(img(10, 10, CLEAR), image).pass).toBe(false);
  });
  it('fails a mask at a different size', () => {
    expect(Q.checkMask(img(5, 5, CLEAR, WHITE, [1, 1, 3, 3]), image).pass).toBe(false);
  });
});

describe('bytes and the asset table', () => {
  it('checks the class budget', () => {
    expect(Q.checkBytes(28 * 1024, Q.SIZE_CLASSES.scene.maxBytes).pass).toBe(true);
    expect(Q.checkBytes(28 * 1024 + 1, Q.SIZE_CLASSES.scene.maxBytes).pass).toBe(false);
  });
  it('evaluates image and masks and names every failure', () => {
    const image = img(720, 540, CLEAR, CREAM, [100, 100, 600, 440]);
    const rows = Q.evaluateAsset({
      id: 'room', cls: 'scene',
      image: { file: 'room.webp', img: image, bytes: 20000 },
      masks: [{ file: 'room.mask.window.webp', img: img(720, 540, CLEAR, WHITE, [0, 0, 50, 50]), bytes: 3000 }],
    });
    const failed = rows.filter((r) => !r.pass).map((r) => `${r.file}:${r.check}`);
    expect(failed).toEqual(['room.mask.window.webp:registration', 'room.mask.window.webp:bytes']);
    expect(Q.formatTable(rows)).toMatch(/FAIL\s+room\.mask\.window\.webp\s+registration/);
  });
  it('expects a union mask and one mask per glow part, and nothing for a plain asset', () => {
    expect(Q.expectedFiles({ id: 'room', parts: ['window', 'lamp'] })).toEqual(['room.webp', 'room.mask.webp', 'room.mask.window.webp', 'room.mask.lamp.webp']);
    expect(Q.expectedFiles({ id: 'keys', parts: [] })).toEqual(['keys.webp']);
  });
  it('expects no union mask for generated art: nothing ships one', () => {
    expect(Q.expectedFiles({ id: 'room', source: 'generated', parts: ['window', 'lamp'] })).toEqual(['room.webp', 'room.mask.window.webp', 'room.mask.lamp.webp']);
  });
});
