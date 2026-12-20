#!/usr/bin/env node
/**
 * Import generated art (art reset, style R) into the app:
 *   python3 -I scripts/art/matte-fallback.py <source dir>   (first: mattes painted backgrounds)
 *   node scripts/art/import-generated.mjs <source dir> [--dry] [--only id,id]
 *
 * Source files are named `dlsr-<id>.png` or `dls-art-<id>.png` (a `-fixed.png`
 * sibling wins). Where a master goes is `routeFor`: `l-<id>` to luxury-v2,
 * `v-<id>` to the catalogue vehicles, `season-*` to the strip class, everything
 * else to studio-night (objects in `OBJECT_IDS`, scenes otherwise); `SKIP` lists
 * masters deliberately not imported, with the reason.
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
 * Alpha quality 70 (was 90): on 12 heroes 399 -> 248 KB, no edge change visible at 3x zoom;
 * city 246 -> 149 KB. The colour quality step 70 -> 60 saved only 5% more on the heroes.
 * Then run `node scripts/art/derive-masks.mjs`, `node scripts/gen-mask-bounds.cjs` and
 * `npm run art:qa`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sharp = createRequire(path.join(root, 'art', 'studio-night', 'package.json'))('sharp');
const OBJECT_QUALITY = Number(process.env.OBJECT_QUALITY || 70);
const LUXURY_WIDTH = Number(process.env.LUXURY_WIDTH || 1024);
const ALPHA_QUALITY = Number(process.env.ALPHA_QUALITY || 70);

export const CLASSES = {
  scene: { width: 1080, height: 810, margin: 0.04, quality: 70 },
  // Heroes: the bake's frame, so every layout tuned on the baked heroes (the
  // plinth rims, the vehicle ground lines, the bay drops) still lands: the
  // baked heroes all fill a centred box 0.1094-0.8906 of the 512 canvas.
  object: { width: 512, height: 512, margin: 0.1094, quality: OBJECT_QUALITY },
  // Home's season strip, drawn at the scene's width (~1,010 px at 3x), so 1.5x
  // the old 720x180 bake; the slab's bottom sits on STRIP_GROUND_BOTTOM
  // (157/180 of the canvas, components/home/HomeStage.tsx).
  strip: { width: 1080, height: 270, margin: 0.039, quality: 70, bottom: 157 / 180 },
  // Catalogue vehicles (life-family-v1/vehicles): square, drawn by CarOnPlinth
  // (car = 0.66 of a scale(240) plinth, ~475 px at 3x) and the dealership's
  // CatalogArt. Wheels on one ground line for every vehicle (VEHICLE_GROUND_LINE).
  vehicle: { width: 512, height: 512, margin: 0.04, quality: 70, bottom: 0.88, top: 0.12 },
  // Luxury lots (luxury-v2): drawn 2:1 across a full-width card and on a bay plinth.
  luxury: { width: LUXURY_WIDTH, height: LUXURY_WIDTH / 2, margin: 0.04, quality: 70 },
};

/**
 * Heroes whose layouts are tuned to where their bottom edge sits (the plinth
 * base lines in HomeStage, ProfileHall, DeathHero, LuxuryApp...; the household
 * vehicle's ground in HomeStage): they stand on the baked hero's bottom edge,
 * as a fraction of the canvas (measured on the bakes' alpha, 2026-12-20),
 * instead of being centred.
 */
export const GROUNDED = { plinth: 0.6719, 'plinth-wide': 0.6191, 'car-sedan': 0.7344, motorbike: 0.7949 };

/** Master ids that differ from the catalogue id they replace. */
const VEHICLE_IDS = { premium_sedan: 'sedan_premium' };

/**
 * Masters that are deliberately NOT imported, with the reason. A skip is
 * printed, never silent.
 */
export const SKIP = {
  chair: 'no screen requires it (not in components/stage/studioNightArt.ts)',
  sofa: 'no screen requires it (registered nowhere; the bake never shipped it either)',
  plant: 'no screen requires it',
  'coffee-table': 'no screen requires it',
  'cold-wallet': 'no screen requires it',
  'contacts-modern': 'components/ui/SceneCard.tsx, its only consumer, is not reachable from the app and was deleted',
  'health-modern': 'see contacts-modern',
  'work-food-modern': 'see contacts-modern',
  'work-office-modern': 'see contacts-modern',
  'work-study-modern': 'see contacts-modern',
};

/** Where a master goes: { id, dir (repo-relative), cls }. */
export function routeFor(masterId) {
  if (masterId.startsWith('l-')) return { id: masterId.slice(2), dir: 'assets/images/luxury-v2', cls: CLASSES.luxury };
  if (masterId.startsWith('v-')) {
    const id = masterId.slice(2);
    return { id: VEHICLE_IDS[id] || id, dir: 'assets/images/life-family-v1/vehicles', cls: CLASSES.vehicle };
  }
  const id = masterId === 'city-v2' ? 'city' : masterId;
  const dir = 'assets/images/studio-night';
  if (id.startsWith('season-')) return { id, dir, cls: CLASSES.strip };
  return { id, dir, cls: classFor(id), groundedAt: GROUNDED[id] };
}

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

/**
 * The catalogue families keep a provenance manifest (art/life-family-v1,
 * art/luxury-v2) that their normalize scripts rewrite from the old sheets. A
 * replaced entry is marked `"generated": true` with the master's name, so a
 * re-run of the normalize script keeps the new art instead of restoring the old.
 */
const PROVENANCE = {
  'assets/images/luxury-v2': { manifest: 'art/luxury-v2/manifest.json' },
  'assets/images/life-family-v1/vehicles': { manifest: 'art/life-family-v1/manifest.json', family: 'vehicles' },
};

function recordProvenance(route, master, bytes, cls) {
  const p = PROVENANCE[route.dir];
  if (!p) return;
  const file = path.join(root, p.manifest);
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entry = doc.assets.find((a) => a.id === route.id && (!p.family || a.family === p.family));
  if (!entry) throw new Error(`${p.manifest} has no entry for ${route.id}`);
  for (const k of ['crop', 'sourceSha256']) delete entry[k];
  Object.assign(entry, {
    generated: true,
    source: `art reset style R master ${master} (tasks/art-reset/prompts.md, scripts/art/import-generated.mjs)`,
    width: cls.width,
    height: cls.height,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  });
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
}

async function importOne(file, masterId, dry) {
  const route = routeFor(masterId);
  const cls = route.cls;
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bg = clearFlatBackground(data, info.width, info.height);
  // rembg leaves a haze of alpha 1-9 out to the canvas edges. Invisible, but
  // `trim` keeps it, so the subject was fitted smaller (the card: 372 of 400
  // px) and stood above its ground line. Below 10 is transparent, the same
  // rule as `clearFlatBackground`'s "already transparent" count.
  for (let p = 3; p < data.length; p += 4) if (data[p] < 10) data[p] = 0;
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(cut).trim({ threshold: 1 }).toBuffer();
  const mx = Math.round(cls.width * cls.margin);
  const top = cls.top !== undefined ? Math.round(cls.height * cls.top) : Math.round(cls.height * cls.margin);
  const bottomAt = route.groundedAt ?? cls.bottom;
  const bottom = bottomAt !== undefined ? Math.round(cls.height * bottomAt) : cls.height - Math.round(cls.height * cls.margin);
  const innerW = cls.width - 2 * mx;
  const innerH = bottom - top;
  const fitted = await sharp(trimmed)
    .resize(innerW, innerH, { fit: 'inside', kernel: 'lanczos3' })
    .toBuffer({ resolveWithObject: true });
  // Centred in the frame; a strip, a vehicle and a grounded hero stand on the
  // frame's bottom instead, so their ground line is fixed whatever their height.
  const standing = bottomAt !== undefined;
  const out = await sharp({
    create: { width: cls.width, height: cls.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      {
        input: fitted.data,
        left: Math.round((cls.width - fitted.info.width) / 2),
        top: standing ? bottom - fitted.info.height : Math.round(top + (innerH - fitted.info.height) / 2),
      },
    ])
    .webp({ quality: cls.quality, alphaQuality: ALPHA_QUALITY, effort: 6 })
    .toBuffer();
  const target = path.join(root, route.dir, `${route.id}.webp`);
  if (!dry) {
    fs.writeFileSync(target, out);
    recordProvenance(route, path.basename(file), out, cls);
  }
  return { id: `${path.basename(route.dir)}/${route.id}`, bytes: out.length, background: bg.alreadyTransparent ? 'alpha' : `cleared ${bg.cleared}px` };
}

async function main() {
  const [src, ...rest] = process.argv.slice(2);
  if (!src) {
    console.error('usage: node scripts/art/import-generated.mjs <source dir> [--dry] [--only id,id]');
    process.exit(2);
  }
  const dry = rest.includes('--dry');
  const only = rest.includes('--only') ? new Set(rest[rest.indexOf('--only') + 1].split(',')) : null;
  const files = fs.readdirSync(src).filter((f) => /^dls(r|-art)-.+\.png$/.test(f));
  // A `-fixed` file replaces the plain one for the same id.
  const byId = new Map();
  for (const f of files) {
    const id = f.replace(/^dls(r|-art)-/, '').replace(/(-fixed)?\.png$/, '');
    if (!byId.has(id) || f.includes('-fixed')) byId.set(id, path.join(src, f));
  }
  let total = 0;
  let n = 0;
  for (const [id, file] of [...byId.entries()].sort()) {
    if (only && !only.has(id)) continue;
    if (SKIP[id]) {
      console.log(`${id.padEnd(30)} skipped: ${SKIP[id]}`);
      continue;
    }
    const r = await importOne(file, id, dry);
    total += r.bytes;
    n++;
    console.log(`${r.id.padEnd(30)} ${(r.bytes / 1024).toFixed(1).padStart(6)} KB  ${r.background}${file.includes('-fixed') ? ' (-fixed)' : ''}`);
  }
  console.log(`${n} assets, ${(total / 1024).toFixed(0)} KB${dry ? ' (dry run)' : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
