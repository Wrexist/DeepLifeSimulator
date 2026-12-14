/**
 * The generated mask-bounds table (lib/home/sceneHotspots.generated.ts,
 * `node scripts/gen-mask-bounds.cjs`), Immersive 2 IM1-01 support.
 *
 * 1. The pure bounds function covers the mask on fixtures.
 * 2. Every shipped mask the registry requires has bounds inside the image,
 *    and the sha256 recorded for it matches the file on disk (so a re-baked
 *    mask cannot keep stale bounds).
 * 3. Where the bake's `sharp` is installed, the real masks are decoded and
 *    the recorded bounds are checked to cover every lit pixel.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { MASK_BOUNDS, maskBoundsOf } from '@/lib/home/sceneHotspots.generated';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { maskBounds, boundsCover } = require('../../scripts/lib/maskBounds') as {
  maskBounds: (img: { width: number; height: number; data: Uint8Array }) => { x: number; y: number; w: number; h: number } | null;
  boundsCover: (img: { width: number; height: number; data: Uint8Array }, b: { x: number; y: number; w: number; h: number }) => boolean;
};

const ROOT = path.resolve(__dirname, '../..');
const DIR = path.join(ROOT, 'assets/images/studio-night');

function fixture(width: number, height: number, lit: [number, number][]) {
  const data = new Uint8Array(width * height * 4);
  for (const [x, y] of lit) data[(y * width + x) * 4 + 3] = 255;
  return { width, height, data };
}

describe('maskBounds (pure)', () => {
  it('returns null for an empty mask', () => {
    expect(maskBounds(fixture(8, 8, []))).toBeNull();
  });
  it('covers every lit pixel and stays inside the image', () => {
    const img = fixture(7, 3, [[1, 1], [5, 2], [3, 0]]);
    const b = maskBounds(img)!;
    expect(boundsCover(img, b)).toBe(true);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(1);
    expect(b.y + b.h).toBeLessThanOrEqual(1);
  });
  it('boundsCover rejects a box that misses a pixel', () => {
    const img = fixture(10, 10, [[0, 0], [9, 9]]);
    expect(boundsCover(img, { x: 0, y: 0, w: 0.5, h: 0.5 })).toBe(false);
  });
});

/** [key, part, file] for every mask the registry requires (the generator's own parse). */
function registeredMasks(): [string, string, string][] {
  const src = fs.readFileSync(path.join(ROOT, 'components/stage/studioNightArt.ts'), 'utf8');
  const out: [string, string, string][] = [];
  let key: string | null = null;
  for (const line of src.split('\n')) {
    const k = /^ {2}([A-Za-z0-9]+): \{\s*$/.exec(line);
    if (k) key = k[1];
    const m = /^\s+([a-z0-9]+): require\('@\/assets\/images\/studio-night\/([a-z0-9-]+\.mask\.[a-z0-9]+\.webp)'\)/.exec(line);
    if (m && key) out.push([key, m[1], m[2]]);
  }
  return out;
}

describe('MASK_BOUNDS (generated)', () => {
  const masks = registeredMasks();

  it('has one entry per registered mask, and no extras', () => {
    expect(masks.length).toBeGreaterThan(80);
    const listed = Object.entries(MASK_BOUNDS).flatMap(([k, parts]) => Object.keys(parts).map((p) => `${k}.${p}`)).sort();
    expect(listed).toEqual(masks.map(([k, p]) => `${k}.${p}`).sort());
  });

  it.each(masks)('%s.%s: bounds inside the image, measured from the shipped file', (key, part, file) => {
    const b = maskBoundsOf(key, part)!;
    expect(b.file).toBe(file);
    expect(b.w).toBeGreaterThan(0);
    expect(b.h).toBeGreaterThan(0);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(1.0005);
    expect(b.y + b.h).toBeLessThanOrEqual(1.0005);
    const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, file))).digest('hex').slice(0, 16);
    expect(sha).toBe(b.sha256);
  });

  // Decoding WebP needs the bake's sharp (`npm run bake:install`); the sha
  // check above already pins the table to the files when it is absent.
  const sharpPath = path.join(ROOT, 'art/studio-night/node_modules/sharp');
  const haveSharp = fs.existsSync(sharpPath);
  (haveSharp ? it : it.skip)('the recorded bounds cover every lit pixel of every shipped mask', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sharp = require(sharpPath);
    for (const [key, part, file] of masks) {
      const { data, info } = await sharp(path.join(DIR, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const img = { width: info.width, height: info.height, data: new Uint8Array(data) };
      expect([key, part, boundsCover(img, maskBoundsOf(key, part)!)]).toEqual([key, part, true]);
    }
  });
});
