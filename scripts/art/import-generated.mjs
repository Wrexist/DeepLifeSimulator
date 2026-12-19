#!/usr/bin/env node
/**
 * Import generated art (art reset, style R) into the app:
 *   node scripts/art/import-generated.mjs <source dir> [--dry]
 *
 * Source files are named `dls-art-<id>.png` (or `dls-art-<id>-fixed.png`, which wins).
 * For each one, this script:
 *   1. makes the background transparent if the generator returned a flat one
 *      (white, black or a baked checkerboard), by flood-filling from the borders;
 *   2. trims the empty margin and pads the subject back onto the class canvas,
 *      centred, with a fixed margin, so every asset sits at the same scale;
 *   3. resizes to the class size and encodes WebP with alpha;
 *   4. writes `assets/images/studio-night/<id>.webp` (the path the app already uses).
 *
 * Sizes: scenes 1080x810 q70 (the `scene-r` class in scripts/lib/artQa.mjs; Home draws a
 * scene `contain` in a scale(220) pt box, at most ~336 pt wide on a Pro Max, ~1,010 px at 3x).
 * The 34 style-R scenes measured 4,299 KB at 1080 q70 against 5,415 KB at 1200 q75, and a
 * further step to q50 saved under 10% (the alpha costs as much as the colour). Objects 512x512.
 * Then run `node scripts/art/derive-masks.mjs`, `node scripts/gen-mask-bounds.cjs` and
 * `npm run art:qa`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sharp = createRequire(path.join(root, 'art', 'studio-night', 'package.json'))('sharp');

export const CLASSES = {
  scene: { width: 1080, height: 810, margin: 0.04, quality: 70 },
  object: { width: 512, height: 512, margin: 0.08, quality: 78 },
};

/** Ids that are objects; everything else is a scene. */
export const OBJECT_IDS = new Set([
  'backpack', 'bed', 'bicycle', 'book-stack', 'briefcase', 'car-sedan', 'card', 'cash-phone', 'chair',
  'coffee-table', 'coin', 'coin-stack', 'cold-wallet', 'crown', 'delivery-bag', 'desk', 'dice', 'diploma',
  'duffel', 'frame', 'gem', 'gem-pile-large', 'gem-pile-small', 'gift-box', 'grad-cap', 'guitar', 'gym-bag',
  'headphones', 'hourglass', 'id-badge', 'kettlebell', 'key-tag', 'keys', 'lamp', 'laptop', 'memorial',
  'motorbike', 'passport', 'phone', 'pill', 'pill-bottle', 'plant', 'plinth', 'plinth-wide', 'rent-sign',
  'ring-light', 'safe', 'server-rack', 'shop-shutter', 'sofa', 'stethoscope', 'stroller', 'suit-hanger',
  'suitcase', 'wallet',
]);

export function classFor(id) {
  return OBJECT_IDS.has(id) ? CLASSES.object : CLASSES.scene;
}

/**
 * Flood-fill a flat background to transparent, from the image border inwards.
 * A pixel is background when it is near-white and unsaturated (white or checkerboard)
 * or near-black. Pure function over an RGBA buffer, exported for tests.
 */
export function clearFlatBackground(data, width, height) {
  const n = width * height;
  let transparent = 0;
  for (let p = 0; p < n; p++) if (data[p * 4 + 3] < 10) transparent++;
  if (transparent / n > 0.05) return { cleared: 0, alreadyTransparent: true };
  // Learn the background from the border: a baked checkerboard is two exact
  // greys, a flat backdrop is one colour. Only pixels within TOL of one of
  // those colours are background, so a white fence, snow or a plinth that
  // touches the backdrop is not eaten (a "light and grey" rule did eat them).
  const TOL = 10;
  const border = [];
  for (let x = 0; x < width; x += 7) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y += 7) border.push(y * width, y * width + width - 1);
  const buckets = new Map();
  for (const p of border) {
    const key = [0, 1, 2].map((c) => Math.round(data[p * 4 + c] / 8)).join(',');
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  const bgColours = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .filter(([, n]) => n > border.length * 0.1)
    .map(([k]) => k.split(',').map((v) => Number(v) * 8));
  const isBg = (p) =>
    bgColours.some((c) =>
      Math.abs(data[p * 4] - c[0]) <= TOL &&
      Math.abs(data[p * 4 + 1] - c[1]) <= TOL &&
      Math.abs(data[p * 4 + 2] - c[2]) <= TOL);
  const seen = new Uint8Array(n);
  const stack = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  let cleared = 0;
  while (stack.length) {
    const p = stack.pop();
    if (seen[p] || !isBg(p)) continue;
    seen[p] = 1;
    data[p * 4 + 3] = 0;
    cleared++;
    const x = p % width, y = (p / width) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < width - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - width);
    if (y < height - 1) stack.push(p + width);
  }
  return { cleared, alreadyTransparent: false };
}

async function importOne(file, outDir, dry) {
  const id = path.basename(file).replace(/^dls(r|-art)-/, '').replace(/(-fixed)?\.png$/, '');
  const cls = classFor(id);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bg = clearFlatBackground(data, info.width, info.height);
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(cut).trim({ threshold: 1 }).toBuffer();
  const innerW = Math.round(cls.width * (1 - 2 * cls.margin));
  const innerH = Math.round(cls.height * (1 - 2 * cls.margin));
  const fitted = await sharp(trimmed)
    .resize(innerW, innerH, { fit: 'inside', kernel: 'lanczos3' })
    .toBuffer({ resolveWithObject: true });
  const out = await sharp({
    create: { width: cls.width, height: cls.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      {
        input: fitted.data,
        left: Math.round((cls.width - fitted.info.width) / 2),
        top: Math.round((cls.height - fitted.info.height) / 2),
      },
    ])
    .webp({ quality: cls.quality, alphaQuality: 90, effort: 6 })
    .toBuffer();
  const target = path.join(outDir, `${id}.webp`);
  if (!dry) fs.writeFileSync(target, out);
  return { id, bytes: out.length, background: bg.alreadyTransparent ? 'alpha' : `cleared ${bg.cleared}px` };
}

async function main() {
  const [src, ...rest] = process.argv.slice(2);
  if (!src) {
    console.error('usage: node scripts/art/import-generated.mjs <source dir> [--dry]');
    process.exit(2);
  }
  const dry = rest.includes('--dry');
  const outDir = path.join(root, 'assets', 'images', 'studio-night');
  const files = fs.readdirSync(src).filter((f) => /^dls(r|-art)-.+\.png$/.test(f));
  // A `-fixed` file replaces the plain one for the same id.
  const byId = new Map();
  for (const f of files) {
    const id = f.replace(/^dls(r|-art)-/, '').replace(/(-fixed)?\.png$/, '');
    if (!byId.has(id) || f.includes('-fixed')) byId.set(id, path.join(src, f));
  }
  let total = 0;
  for (const file of byId.values()) {
    const r = await importOne(file, outDir, dry);
    total += r.bytes;
    console.log(`${r.id.padEnd(24)} ${(r.bytes / 1024).toFixed(0).padStart(5)} KB  ${r.background}`);
  }
  console.log(`${byId.size} assets, ${(total / 1024).toFixed(0)} KB${dry ? ' (dry run)' : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
