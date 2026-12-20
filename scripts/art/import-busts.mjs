#!/usr/bin/env node
/**
 * Import the generated avatar busts (owner decision 2026-12-20, lib/avatar/bust.ts):
 *
 *   node scripts/art/import-busts.mjs <source dir> [--dry] [--only key,key] [--prune]
 *
 * Source files are `dlsav-<key>.png` (a `dlsav-<key>-fixed.png` sibling wins),
 * where <key> is a bust key, `<sex>-<age>-<skin>-<type>`, e.g.
 * `dlsav-female-young-light-a.png`. Anything else in the folder is listed and
 * skipped. For each master this:
 *
 *   1. mattes it (scripts/art/matte-bust.py: keeps real alpha, otherwise rembg
 *      isnet-general-use; largest blob, defringed edge). Mattes are cached in
 *      `<source dir>/.matte/` and redone when the master is newer;
 *   2. normalises the framing on the `bust` canvas (384x384, the class in
 *      scripts/lib/artQa.mjs): the base's lowest pixel on BUST_FRAME.bottom,
 *      the base (the widest row in the bottom 8% of the figure, i.e. the
 *      shoulders' cut, not the hair) fitted to BUST_FRAME.baseWidth and
 *      centred, unless that pushes the head above BUST_FRAME.top, in which
 *      case the height is fitted instead. Every bust so stands on the same
 *      line at the same shoulder width, whatever its hair;
 *   3. encodes WebP q`BUST_QUALITY` (alpha quality `BUST_ALPHA_QUALITY`);
 *   4. measures the head-crop circle list avatars draw (headCrop below);
 *   5. writes `assets/images/avatar-bust/<key>.webp`, records it in
 *      `art/avatar-bust/manifest.json` and regenerates
 *      `components/avatar/bustArt.ts` (static requires) from that manifest.
 *
 * Re-running for a subset keeps every other bust; `--prune` deletes shipped
 * busts that are not in the source folder. The run ends with the shipped
 * total against AVATAR_BUST_BUDGET_KB (scripts/lib/bustBudget.js): when the
 * full set lands, raise that ceiling by the measured amount in the same
 * commit, then run `npm run art:qa`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const sharp = createRequire(path.join(root, 'art', 'studio-night', 'package.json'))('sharp');
const { AVATAR_BUST_BUDGET_KB } = require('../lib/bustBudget.js');

/** Mirrors BUST_FRAME in lib/avatar/bust.ts (a test pins the two). */
export const FRAME = { canvas: 384, bottom: 0.975, baseWidth: 0.8, top: 0.03 };
const QUALITY = Number(process.env.BUST_QUALITY || 88);
/** Step-down floor and the per-file target (under the 30 KB `bust` class budget). */
const MIN_QUALITY = 72;
const FILE_TARGET_BYTES = 29.5 * 1024;
const ALPHA_QUALITY = Number(process.env.BUST_ALPHA_QUALITY || 80);

export const OUT_DIR = 'assets/images/avatar-bust';
export const MANIFEST = 'art/avatar-bust/manifest.json';
export const REGISTRY = 'components/avatar/bustArt.ts';

/** Mirrors ALL_BUST_KEYS: hijab (h) only for women of 20 and over. */
export const KEY_RE = /^(male|female)-(child|teen|young|adult|senior)-(light|medium|brown|deep)-(a|b|c|h)$/;
export function isKey(k) {
  const m = KEY_RE.exec(k);
  if (!m) return false;
  return m[4] !== 'h' || (m[1] === 'female' && ['young', 'adult', 'senior'].includes(m[2]));
}

/** Alpha bounding box and the base row of an RGBA buffer, or null when empty. */
export function measureFigure(data, width, height, solid = 128) {
  let top = -1, bottom = -1;
  const rowSpan = (y) => {
    let l = -1, r = -1;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= solid) {
        if (l < 0) l = x;
        r = x;
      }
    }
    return l < 0 ? null : [l, r];
  };
  for (let y = 0; y < height; y++) if (rowSpan(y)) { top = y; break; }
  for (let y = height - 1; y >= 0; y--) if (rowSpan(y)) { bottom = y; break; }
  if (top < 0) return null;
  const h = bottom - top + 1;
  let base = [width, -1];
  for (let y = Math.max(top, Math.round(bottom - h * 0.08)); y <= bottom; y++) {
    const s = rowSpan(y);
    if (s && s[1] - s[0] > base[1] - base[0]) base = s;
  }
  return { top, bottom, height: h, baseLeft: base[0], baseRight: base[1], baseWidth: base[1] - base[0] + 1 };
}

/**
 * The head-crop circle, in fractions of the canvas, measured on the
 * NORMALISED bust: centred on the figure's mass in its top 30% (the head),
 * with the radius and centre height a fixed share of the figure's height
 * (tuned on the contact sheet, tasks/art-reset/avatar-bust/sheet.png).
 */
export function headCrop(data, width, height) {
  const f = measureFigure(data, width, height);
  if (!f) return { cx: 0.5, cy: 0.3, r: 0.25 };
  let sx = 0, n = 0;
  const limit = f.top + Math.round(f.height * 0.3);
  for (let y = f.top; y <= limit; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a >= 128) { sx += x; n++; }
    }
  }
  const cx = n ? sx / n : (f.baseLeft + f.baseRight) / 2;
  const cy = f.top + f.height * 0.26;
  const r = f.height * 0.28;
  const round = (v) => Math.round(v * 1000) / 1000;
  return { cx: round(cx / width), cy: round(cy / height), r: round(r / width) };
}

function matte(src, cacheDir) {
  const out = path.join(cacheDir, path.basename(src));
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) return { file: out, how: 'cached' };
  const line = execFileSync('python3', ['-I', path.join(root, 'scripts/art/matte-bust.py'), src, out], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim().split('\n').pop();
  return { file: out, how: JSON.parse(line).how };
}

async function normalise(file) {
  const S = FRAME.canvas;
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const f = measureFigure(data, info.width, info.height);
  if (!f) throw new Error(`${file}: empty after matting`);
  const bottom = Math.round(S * FRAME.bottom);
  const room = bottom - Math.round(S * FRAME.top);
  const k = Math.min((S * FRAME.baseWidth) / f.baseWidth, room / f.height);
  // Crop to the figure's rows (full width, so the base centre keeps its x),
  // scale, then place: base centre on the canvas centre, lowest pixel on `bottom`.
  const cropped = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract({ left: 0, top: f.top, width: info.width, height: f.height })
    .resize(Math.max(1, Math.round(info.width * k)), Math.max(1, Math.round(f.height * k)), { kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const baseCentre = ((f.baseLeft + f.baseRight + 1) / 2) * k;
  let left = Math.round(S / 2 - baseCentre);
  let top = bottom - cropped.info.height;
  // Composite cannot place outside the canvas: pre-crop what would overhang.
  const ex = { left: Math.max(0, -left), top: Math.max(0, -top) };
  ex.width = Math.min(cropped.info.width - ex.left, S - Math.max(0, left));
  ex.height = Math.min(cropped.info.height - ex.top, S - Math.max(0, top));
  const piece = await sharp(cropped.data, { raw: { width: cropped.info.width, height: cropped.info.height, channels: 4 } })
    .extract(ex)
    .png()
    .toBuffer();
  const canvas = await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: piece, left: Math.max(0, left), top: Math.max(0, top) }])
    .raw()
    .toBuffer();
  // Most busts land well under the class budget at QUALITY. A few with very
  // fine hair (tight curls, braids) do not, so step the quality down for just
  // that file until it fits, rather than raising the class budget for all.
  let webp;
  let quality = QUALITY;
  for (;;) {
    webp = await sharp(canvas, { raw: { width: S, height: S, channels: 4 } })
      .webp({ quality, alphaQuality: ALPHA_QUALITY, effort: 6 })
      .toBuffer();
    if (webp.length <= FILE_TARGET_BYTES || quality <= MIN_QUALITY) break;
    quality -= 4;
  }
  return { webp, head: headCrop(canvas, S, S), scale: k, quality };
}

export function renderRegistry(entries) {
  const lines = entries.map(
    ([key, e]) =>
      `  '${key}': { source: require('@/${OUT_DIR}/${key}.webp'), head: { cx: ${e.head.cx}, cy: ${e.head.cy}, r: ${e.head.r} } },`,
  );
  return `/**
 * GENERATED by scripts/art/import-busts.mjs from ${MANIFEST}. Do not edit:
 * re-run the importer. The busts that ship, by key (lib/avatar/bust.ts), each
 * with the head-crop circle list avatars draw, in fractions of the 384 px
 * canvas. A key with no entry here renders the drawn VectorAvatar instead.
 */
import type { ImageSourcePropType } from 'react-native';
import type { BustHead, BustKey } from '@/lib/avatar/bust';

export interface BustAsset {
  source: ImageSourcePropType;
  head: BustHead;
}

export const BUST_ART: Partial<Record<BustKey, BustAsset>> = {
${lines.join('\n')}
};
`;
}

async function main() {
  const args = process.argv.slice(2);
  const src = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--only');
  if (!src) {
    console.error('usage: node scripts/art/import-busts.mjs <source dir> [--dry] [--only key,key] [--prune]');
    process.exit(2);
  }
  const dry = args.includes('--dry');
  const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
  const byKey = new Map();
  for (const f of fs.readdirSync(src).filter((f) => f.endsWith('.png')).sort()) {
    const key = f.replace(/^dlsav-/, '').replace(/(-fixed)?\.png$/, '');
    if (!f.startsWith('dlsav-') || !isKey(key)) {
      console.log(`${f.padEnd(40)} skipped: not dlsav-<bust key>.png`);
      continue;
    }
    if (!byKey.has(key) || f.includes('-fixed')) byKey.set(key, path.join(src, f));
  }
  const cacheDir = path.join(src, '.matte');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(path.join(root, OUT_DIR), { recursive: true });
  const manifestFile = path.join(root, MANIFEST);
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { busts: {} };
  for (const [key, file] of byKey) {
    if (only && !only.has(key)) continue;
    const m = matte(file, cacheDir);
    const r = await normalise(m.file);
    console.log(`${key.padEnd(28)} ${(r.webp.length / 1024).toFixed(1).padStart(5)} KB  ${m.how.padEnd(6)} x${r.scale.toFixed(3)}  head ${JSON.stringify(r.head)}`);
    if (dry) continue;
    fs.writeFileSync(path.join(root, OUT_DIR, `${key}.webp`), r.webp);
    manifest.busts[key] = {
      source: path.basename(file),
      bytes: r.webp.length,
      sha256: crypto.createHash('sha256').update(r.webp).digest('hex'),
      head: r.head,
    };
  }
  if (!dry && args.includes('--prune')) {
    for (const key of Object.keys(manifest.busts)) {
      if (byKey.has(key)) continue;
      fs.rmSync(path.join(root, OUT_DIR, `${key}.webp`), { force: true });
      delete manifest.busts[key];
      console.log(`${key.padEnd(28)} pruned`);
    }
  }
  const entries = Object.entries(manifest.busts).sort(([a], [b]) => a.localeCompare(b));
  const total = entries.reduce((s, [, e]) => s + e.bytes, 0);
  if (!dry) {
    manifest.busts = Object.fromEntries(entries);
    fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync(path.join(root, REGISTRY), renderRegistry(entries));
  }
  const kb = total / 1024;
  console.log(`${entries.length} busts shipped, ${kb.toFixed(1)} KB (ceiling ${AVATAR_BUST_BUDGET_KB} KB)${dry ? ' (dry run: nothing written)' : ''}`);
  if (kb > AVATAR_BUST_BUDGET_KB) {
    console.log(`Over the ceiling: raise AVATAR_BUST_BUDGET_KB in scripts/lib/bustBudget.js to ${Math.ceil(kb)} and add the row to its table.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
