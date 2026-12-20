#!/usr/bin/env node
/**
 * Derive the glow masks of the generated scenes (art reset, style R) from the
 * images themselves:
 *
 *   node scripts/art/derive-masks.mjs            write every mask the registry lists
 *   node scripts/art/derive-masks.mjs room,city  a subset
 *   node scripts/art/derive-masks.mjs --sheet    also write tasks/art-reset/masks-R-contact.jpg
 *
 * A generated image has no part ids, so a mask cannot come from the model the
 * way the bake's do (art/studio-night/README.md). Instead each part is found
 * by colour inside a SEARCH REGION: `HINTS` below names, per scene and part,
 * where in the picture that thing is (a box in percent of the canvas, read off
 * the contact sheet) and which kind of light it is. Inside the box, the pixels
 * that match the rule are the part:
 *
 *   warm    a lit window or lamp: warm hue, high value, against the local
 *           brightness of the box (so a lit pane wins over lit brick)
 *   night   an interior's window onto the night: the blue panes and the warm
 *           city lights in them (not a saturated yellow object in front),
 *           closed over the mullions into one shape
 *   bright  a screen: the brightest pixels in the box, any hue
 *   sat     an LED: saturated and bright
 *   pale    a paper backdrop: bright and unsaturated
 *   fill    the whole box (a rounded rectangle). Used where the image shows
 *           the THING but not a light (an unlit window, a switched-off
 *           monitor): the mask is where it would glow. Every `fill` is a
 *           judgement, and is listed as such by the script's output.
 *
 * Then small specks are dropped, `largest` keeps one blob (a lamp is one
 * lamp), the shape is closed over thin gaps and softened by a pixel, and it
 * is clipped to the image's alpha so it registers with the art (art:qa checks
 * this). If a colour rule finds almost nothing in its box, the part falls
 * back to `fill` and the run says so: a hotspot never points at nothing.
 *
 * Output is the bake's mask format: white RGB, alpha = coverage, the same
 * canvas as `<id>.webp`, lossy WebP with alpha quality 30. Re-run this after
 * re-importing a scene, then `node scripts/gen-mask-bounds.cjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(root, 'assets', 'images', 'studio-night');

/**
 * Per scene id, per part: `[x0, y0, x1, y1]` in percent of the canvas (one box
 * or several), the rule, and whether to keep only the largest blob.
 * Parts are exactly the ones `components/stage/studioNightArt.ts` registers.
 */
export const HINTS = {
  // ---- Home exteriors. window = the home's own lit windows, screen = a
  // study window, lamp = a living-room window (README, Immersive 2 W2).
  'house-studio': {
    window: { boxes: [[63, 27, 71, 40]], rule: 'warm' },
    screen: { boxes: [[64, 45, 70, 57]], rule: 'fill' },
    lamp: { boxes: [[64, 62, 70, 73]], rule: 'fill' },
  },
  'house-townhouse': {
    window: { boxes: [[40, 29, 47, 41]], rule: 'warm' },
    screen: { boxes: [[53, 29, 58, 41]], rule: 'warm' },
    lamp: { boxes: [[37, 52, 51, 66]], rule: 'warm' },
  },
  'house-condo': {
    window: { boxes: [[40, 29, 79, 41]], rule: 'warm' },
    screen: { boxes: [[40, 44, 50, 55]], rule: 'warm' },
    lamp: { boxes: [[56, 44, 79, 55]], rule: 'warm' },
  },
  'house-suburban': {
    window: { boxes: [[48, 24, 62, 32]], rule: 'warm' },
    screen: { boxes: [[24, 47, 30, 57]], rule: 'warm' },
    lamp: { boxes: [[40, 46, 53, 58]], rule: 'warm' },
  },
  'house-penthouse': {
    window: { boxes: [[11, 24, 65, 55]], rule: 'warm' },
    screen: { boxes: [[52, 59, 75, 86]], rule: 'warm' },
    lamp: { boxes: [[11, 56, 33, 87]], rule: 'warm' },
  },
  'house-mansion': {
    window: { boxes: [[50, 23, 66, 47]], rule: 'warm' },
    screen: { boxes: [[70, 30, 78, 39]], rule: 'warm' },
    lamp: { boxes: [[21, 45, 42, 58]], rule: 'warm' },
  },
  // ---- The city at night (Home's fallback scene): every lit window.
  city: {
    window: { boxes: [[15, 12, 80, 72]], rule: 'warm' },
  },
  // ---- The Work tab's Underworld: the one lit upstairs window over the alley.
  'work-underworld': {
    window: { boxes: [[23, 17, 29, 32]], rule: 'warm' },
  },
  // ---- Rooms. window = the night window, screen = the laptop, lamp = the
  // desk lamp, candle = the small warm light by the window.
  room: {
    window: { boxes: [[19, 20, 38, 51]], rule: 'night' },
    screen: { boxes: [[24, 49, 31, 58]], rule: 'bright' },
    lamp: { boxes: [[14, 43, 22, 58]], rule: 'warm', largest: true },
    candle: { boxes: [[33, 51, 36, 56]], rule: 'warm', largest: true },
  },
  'room-shared': {
    window: { boxes: [[25, 23, 40, 53]], rule: 'night' },
    screen: { boxes: [[18, 51, 24, 58]], rule: 'bright' },
    lamp: { boxes: [[10, 45, 19, 55]], rule: 'warm', largest: true },
    candle: { boxes: [[45, 44, 49, 51]], rule: 'warm', largest: true },
  },
  'room-bedsit': {
    window: { boxes: [[24, 29, 41, 55]], rule: 'night' },
    // No screen in this room: the framed picture beside the window is the
    // closest screen-shaped thing (a judgement, so `fill`).
    screen: { boxes: [[44, 30, 50, 46]], rule: 'fill' },
    lamp: { boxes: [[50, 44, 56, 50]], rule: 'warm', largest: true },
    candle: { boxes: [[37, 49, 40, 53]], rule: 'warm', largest: true },
  },
  home: {
    window: { boxes: [[20, 21, 39, 51]], rule: 'night' },
    candle: { boxes: [[50, 63, 56, 68]], rule: 'warm' },
  },
  'office-exec': {
    window: { boxes: [[19, 20, 37, 60]], rule: 'night' },
    screen: { boxes: [[36, 49, 47, 58]], rule: 'fill' },
    lamp: { boxes: [[64, 47, 75, 62]], rule: 'warm', largest: true },
  },
  'creator-desk': {
    // The two monitors show a dim sunset; `bright` only finds its horizon
    // line, so the panels themselves are the mask.
    screen: { boxes: [[43, 41, 55, 51], [55, 41, 68, 51]], rule: 'fill' },
    lamp: { boxes: [[15, 30, 24, 44]], rule: 'bright' },
    mic: { boxes: [[46, 37, 50, 45]], rule: 'fill' },
    camera: { boxes: [[23, 40, 30, 47]], rule: 'fill' },
    backdrop: { boxes: [[75, 20, 90, 65]], rule: 'pale' },
  },
  // ---- Workplaces and businesses.
  'work-network': {
    screen: { boxes: [[52, 28, 87, 77], [34, 48, 42, 56]], rule: 'bright' },
  },
  'work-retail': {
    screen: { boxes: [[31, 43, 41, 51]], rule: 'fill' },
  },
  'business-ai': {
    window: { boxes: [[19, 22, 34, 50]], rule: 'night' },
    screen: { boxes: [[25, 42, 36, 51], [77, 41, 86, 51]], rule: 'bright' },
    lamp: { boxes: [[58, 59, 62, 66]], rule: 'warm', largest: true },
    led: { boxes: [[65, 31, 71, 68]], rule: 'sat' },
  },
  'business-bank': {
    window: { boxes: [[16, 23, 30, 55]], rule: 'night' },
    screen: { boxes: [[27, 47, 36, 55], [48, 47, 54, 55]], rule: 'fill' },
    vault: { boxes: [[64, 27, 90, 67]], rule: 'warm' },
  },
  'business-factory': {
    window: { boxes: [[17, 30, 41, 50], [66, 32, 80, 50]], rule: 'night' },
    screen: { boxes: [[19, 51, 24, 56]], rule: 'bright' },
  },
  'business-realestate': {
    window: { boxes: [[16, 21, 31, 54]], rule: 'night' },
    screen: { boxes: [[42, 47, 48, 56]], rule: 'fill' },
    lamp: { boxes: [[17, 42, 23, 53]], rule: 'warm', largest: true },
  },
  'business-restaurant': {
    window: { boxes: [[16, 23, 26, 53]], rule: 'night' },
  },
  'destination-cafe': {
    window: { boxes: [[17, 19, 48, 55]], rule: 'night' },
  },
  'destination-clinic': {
    window: { boxes: [[20, 21, 34, 50]], rule: 'night' },
    screen: { boxes: [[20, 47, 28, 58]], rule: 'fill' },
    lamp: { boxes: [[13, 47, 20, 59]], rule: 'warm', largest: true },
  },
  'destination-gym': {
    window: { boxes: [[16, 21, 33, 60]], rule: 'night' },
  },
  'destination-lounge': {
    window: { boxes: [[19, 20, 37, 50]], rule: 'night' },
  },
  'destination-studio': {
    window: { boxes: [[19, 21, 30, 52]], rule: 'night' },
    screen: { boxes: [[52, 41, 67, 52]], rule: 'bright' },
    lamp: { boxes: [[32, 45, 38, 52]], rule: 'warm', largest: true },
  },
  'destination-university': {
    window: { boxes: [[19, 18, 34, 57]], rule: 'night' },
    // The lecture hall's "screen" is its chalkboard (unlit, so `fill`).
    screen: { boxes: [[59, 28, 88, 50]], rule: 'fill' },
    lamp: { boxes: [[49, 39, 54, 47]], rule: 'warm', largest: true },
  },
};

/** Below this share of its box, a colour rule is taken to have found nothing. */
const MIN_FOUND = 0.04;

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx / 255];
}

function quantile(values, q) {
  if (!values.length) return 0;
  const s = Float32Array.from(values).sort();
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/** Pixel rectangle of a percent box, clamped to the canvas. */
function rectOf(box, w, h) {
  const [x0, y0, x1, y1] = box;
  return {
    x0: Math.max(0, Math.floor((x0 / 100) * w)),
    y0: Math.max(0, Math.floor((y0 / 100) * h)),
    x1: Math.min(w, Math.ceil((x1 / 100) * w)),
    y1: Math.min(h, Math.ceil((y1 / 100) * h)),
  };
}

/** A rounded-rectangle `fill` of the box (corner radius a quarter of the short side). */
function fillRect(out, r, w) {
  const rad = Math.min(r.x1 - r.x0, r.y1 - r.y0) / 4;
  for (let y = r.y0; y < r.y1; y++) {
    for (let x = r.x0; x < r.x1; x++) {
      const dx = Math.max(r.x0 + rad - x, 0, x - (r.x1 - 1 - rad));
      const dy = Math.max(r.y0 + rad - y, 0, y - (r.y1 - 1 - rad));
      if (dx * dx + dy * dy <= rad * rad) out[y * w + x] = 1;
    }
  }
}

/** Which pixels of rect `r` match `rule`. */
function classify(img, r, rule, out) {
  const { data, width: w } = img;
  const vals = [];
  for (let y = r.y0; y < r.y1; y++) {
    for (let x = r.x0; x < r.x1; x++) {
      const p = (y * w + x) * 4;
      if (data[p + 3] < 128) continue;
      vals.push(Math.max(data[p], data[p + 1], data[p + 2]) / 255);
    }
  }
  const vWarm = Math.max(0.55, quantile(vals, 0.6));
  const vBright = Math.max(0.5, quantile(vals, 0.85));
  for (let y = r.y0; y < r.y1; y++) {
    for (let x = r.x0; x < r.x1; x++) {
      const p = (y * w + x) * 4;
      if (data[p + 3] < 128) continue;
      const [h, s, v] = hsv(data[p], data[p + 1], data[p + 2]);
      let hit = false;
      if (rule === 'warm') hit = h >= 15 && h <= 62 && s >= 0.25 && v >= vWarm;
      else if (rule === 'night') hit = (h >= 195 && h <= 265 && s >= 0.18 && v >= 0.22) || (h >= 15 && h <= 62 && s <= 0.55 && v >= 0.6);
      else if (rule === 'bright') hit = v >= vBright;
      else if (rule === 'sat') hit = s >= 0.45 && v >= 0.45;
      else if (rule === 'pale') hit = s <= 0.45 && v >= 0.45;
      if (hit) out[y * w + x] = 1;
    }
  }
}

/** Binary dilate (grow) or erode with a square of radius `k`. */
function morph(bin, w, h, k, grow) {
  const out = new Uint8Array(bin.length);
  // Separable: rows then columns.
  const tmp = new Uint8Array(bin.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let d = -k; d <= k; d++) {
        const xx = x + d;
        const b = xx < 0 || xx >= w ? 0 : bin[y * w + xx];
        if (grow ? b : !b) { v = grow ? 1 : 0; break; }
      }
      tmp[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let d = -k; d <= k; d++) {
        const yy = y + d;
        const b = yy < 0 || yy >= h ? 0 : tmp[yy * w + x];
        if (grow ? b : !b) { v = grow ? 1 : 0; break; }
      }
      out[y * w + x] = v;
    }
  }
  return out;
}

/** Connected components (4-neighbour) of `bin`: [{ size, pixels }]. */
function components(bin, w, h) {
  const label = new Int32Array(bin.length).fill(-1);
  const comps = [];
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i] || label[i] >= 0) continue;
    const pixels = [];
    const stack = [i];
    label[i] = comps.length;
    while (stack.length) {
      const p = stack.pop();
      pixels.push(p);
      const x = p % w, y = (p / w) | 0;
      const next = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of next) if (q >= 0 && bin[q] && label[q] < 0) { label[q] = comps.length; stack.push(q); }
    }
    comps.push({ size: pixels.length, pixels });
  }
  return comps;
}

/**
 * One part's binary mask from its hint. Pure over a decoded RGBA image.
 * Returns { bin, guessed } where guessed is true when the part is a `fill`
 * (by hint or by fallback).
 */
export function derivePart(img, hint) {
  const { width: w, height: h, data } = img;
  const rects = hint.boxes.map((b) => rectOf(b, w, h));
  let bin = new Uint8Array(w * h);
  let guessed = hint.rule === 'fill';
  if (!guessed) {
    for (const r of rects) classify(img, r, hint.rule, bin);
    // Close over mullions and thin gaps, then drop specks.
    const k = hint.rule === 'night' ? 4 : 2;
    bin = morph(morph(bin, w, h, k, true), w, h, k, false);
    // Never let the closing spill outside the search boxes.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (bin[i] && !rects.some((q) => x >= q.x0 && x < q.x1 && y >= q.y0 && y < q.y1)) bin[i] = 0;
    }
    const boxArea = rects.reduce((a, r) => a + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
    let comps = components(bin, w, h).filter((c) => c.size >= Math.max(12, boxArea * 0.004));
    if (hint.largest && comps.length) comps = [comps.reduce((a, b) => (b.size > a.size ? b : a))];
    bin = new Uint8Array(w * h);
    for (const c of comps) for (const p of c.pixels) bin[p] = 1;
    const found = comps.reduce((a, c) => a + c.size, 0);
    if (found < boxArea * MIN_FOUND) guessed = true;
  }
  if (guessed) {
    bin = new Uint8Array(w * h);
    for (const r of rects) fillRect(bin, r, w);
  }
  // Register with the art: nothing outside the image's own alpha.
  for (let i = 0; i < bin.length; i++) if (data[i * 4 + 3] < 128) bin[i] = 0;
  return { bin, guessed };
}

/** Soft coverage: the binary shape with a one-pixel feather, as alpha 0-255. */
export function coverage(bin, w, h) {
  const a = new Uint8Array(bin.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!bin[i]) continue;
      let n = 0, t = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        t++;
        if (bin[yy * w + xx]) n++;
      }
      a[i] = n === t ? 255 : Math.round(160 + (95 * n) / t);
    }
  }
  return a;
}

/** Registry parts per scene id, read from components/stage/studioNightArt.ts. */
function registryParts() {
  const src = fs.readFileSync(path.join(root, 'components/stage/studioNightArt.ts'), 'utf8');
  const out = {};
  for (const m of src.matchAll(/studio-night\/([a-z0-9-]+)\.mask\.([a-z0-9]+)\.webp/g)) (out[m[1]] = out[m[1]] || []).push(m[2]);
  return out;
}

async function main() {
  const sharp = createRequire(path.join(root, 'art', 'studio-night', 'package.json'))('sharp');
  const args = process.argv.slice(2);
  const wanted = args.filter((a) => !a.startsWith('--')).flatMap((a) => a.split(','));
  const reg = registryParts();
  const ids = Object.keys(HINTS).filter((id) => !wanted.length || wanted.includes(id));
  let failed = false;
  const sheet = [];
  for (const id of ids) {
    const base = path.join(DIR, `${id}.webp`);
    const { data, info } = await sharp(base).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const img = { width: info.width, height: info.height, data };
    const parts = reg[id] || [];
    const missing = parts.filter((p) => !HINTS[id][p]);
    const extra = Object.keys(HINTS[id]).filter((p) => !parts.includes(p));
    if (missing.length || extra.length) {
      console.error(`${id}: registry parts [${parts}] vs hints [${Object.keys(HINTS[id])}]`);
      failed = true;
      continue;
    }
    const masks = [];
    for (const part of parts) {
      const { bin, guessed } = derivePart(img, HINTS[id][part]);
      const alpha = coverage(bin, info.width, info.height);
      const px = Buffer.alloc(info.width * info.height * 4, 255);
      let lit = 0;
      for (let i = 0; i < alpha.length; i++) { px[i * 4 + 3] = alpha[i]; if (alpha[i] >= 128) lit++; }
      const buf = await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } })
        .webp({ quality: 50, alphaQuality: 30, effort: 6 })
        .toBuffer();
      const file = `${id}.mask.${part}.webp`;
      fs.writeFileSync(path.join(DIR, file), buf);
      masks.push({ part, px });
      console.log(`${file.padEnd(44)} ${(buf.length / 1024).toFixed(1).padStart(5)} KB  ${String(lit).padStart(7)} px  ${guessed ? 'GUESSED (fill)' : HINTS[id][part].rule}`);
    }
    sheet.push({ id, base, masks, width: info.width, height: info.height });
  }
  if (args.includes('--sheet')) await contactSheet(sharp, sheet);
  if (failed) process.exit(1);
}

const HUES = { window: [242, 196, 107], screen: [22, 139, 255], lamp: [245, 178, 92], candle: [247, 185, 85], vault: [226, 194, 122], led: [89, 215, 196], mic: [240, 112, 106], camera: [226, 85, 107], backdrop: [111, 213, 138] };

/** tasks/art-reset/masks-R-contact.jpg: each scene with its masks tinted over it, outlined. */
async function contactSheet(sharp, scenes) {
  const TW = 540, TH = 405, COLS = 4;
  const tiles = [];
  for (const s of scenes) {
    const layers = [];
    for (const m of s.masks) {
      const [r, g, b] = HUES[m.part] || [255, 255, 255];
      const tint = Buffer.from(m.px);
      for (let i = 0; i < tint.length; i += 4) { tint[i] = r; tint[i + 1] = g; tint[i + 2] = b; tint[i + 3] = Math.round(tint[i + 3] * 0.7); }
      layers.push({ input: await sharp(tint, { raw: { width: s.width, height: s.height, channels: 4 } }).png().toBuffer() });
    }
    const dim = await sharp(s.base).modulate({ brightness: 0.55 }).png().toBuffer();
    const merged = await sharp(await sharp(dim).composite(layers).png().toBuffer()).resize(TW, TH).png().toBuffer();
    const label = Buffer.from(`<svg width="${TW}" height="28" xmlns="http://www.w3.org/2000/svg"><rect width="${TW}" height="28" fill="#071321" fill-opacity="0.8"/><text x="8" y="19" font-family="DejaVu Sans, sans-serif" font-size="15" fill="#E8EEF5">${s.id}: ${s.masks.map((m) => m.part).join(', ')}</text></svg>`);
    tiles.push(await sharp({ create: { width: TW, height: TH, channels: 4, background: '#071321' } }).composite([{ input: merged }, { input: label, left: 0, top: 0 }]).png().toBuffer());
  }
  const rows = Math.ceil(tiles.length / COLS);
  const file = path.join(root, 'tasks', 'art-reset', 'masks-R-contact.jpg');
  await sharp({ create: { width: COLS * TW, height: rows * TH, channels: 4, background: '#071321' } })
    .composite(tiles.map((t, i) => ({ input: t, left: (i % COLS) * TW, top: Math.floor(i / COLS) * TH })))
    .flatten({ background: '#071321' })
    .jpeg({ quality: 82 })
    .toFile(file);
  console.log(`${path.relative(root, file)}: ${tiles.length} scenes`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
