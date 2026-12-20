#!/usr/bin/env node
/**
 * Derive the glow masks of the generated scenes (art reset, style R) from the
 * images themselves:
 *
 *   node scripts/art/derive-masks.mjs            write every mask the registry lists
 *   node scripts/art/derive-masks.mjs room,city  a subset
 *   node scripts/art/derive-masks.mjs --sheet    also write tasks/art-reset/masks-R-contact.jpg
 *   ... --sheet --sheet=<name>.jpg                the sheet under another name (a subset)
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
 *   lit     a lit surface of any hue against its dark surround (a laptop
 *           screen, a lamp shade's glow, a ring light): value >= 0.42 and
 *           at least the box's 40th percentile
 *   solid   the whole object inside the box (alpha >= 128): a gem IS its
 *           light, so its mask is its shape, not its brightest facets
 *   red     a ruby: red hue, saturation >= 0.6, value >= 0.55 (not the
 *           darker velvet around it)
 *   glass   a glossy coloured display (a phone screen): saturation >= 0.3
 *           and value >= 0.25, so the unsaturated metal frame stays out
 *   rim     the object's outline: alpha >= 128 within `width` px (default
 *           4) of a transparent pixel. A card's bevel and rim highlight,
 *           which the bake modelled as its own part
 *   quad    a screen seen at an angle: the convex polygon `points` ([x, y]
 *           in percent, in order) with corners rounded by `radius` percent
 *           of the canvas width, rasterised 4x4 supersampled so its edge is
 *           real coverage. The phone's screen (TestFlight 2.23.0): `glass`
 *           picked the saturated wallpaper, so its pale highlights came out
 *           as holes and the orange-lit frame leaked in. `boxes` is the
 *           search box as usual (only for the hotspot table's sake).
 *   fill    the whole box (a rounded rectangle). Used where the image shows
 *           the THING but not a light (an unlit window, a switched-off
 *           monitor): the mask is where it would glow. Every `fill` is a
 *           judgement, and is listed as such by the script's output.
 *
 * Then small specks are dropped, `largest` keeps one blob (a lamp is one
 * lamp), the shape is closed over thin gaps, its holes are filled (a lit
 * window is lit between its mullions; every part but the `rim` ring), and its
 * edge becomes coverage: a Gaussian of 1.2 px over the binary shape, so the
 * outline is smooth instead of a staircase of whole pixels (2.23.0's masks
 * scored up to 69% extra outline on `scripts/art/audit-edges.py`). Last it
 * is cleared where the image is clear so it registers with the art (art:qa
 * checks this). If a colour rule finds almost nothing in its box, the part falls
 * back to `fill` and the run says so: a hotspot never points at nothing.
 *
 * Output is the bake's mask format: white RGB, alpha = coverage, the same
 * canvas as `<id>.webp`, lossy WebP with alpha quality 30 (stepping down to
 * 20, then 10, for a mask that would not fit its class's byte budget). Re-run this after
 * re-importing a scene, then `node scripts/gen-mask-bounds.cjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SIZE_CLASSES } from '../lib/artQa.mjs';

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
  // Re-derived on the city-v2 master (2026-12-20, the corner cafe block).
  city: {
    // city-v2 lights only its cafe front and a few panes, ~1% of this box,
    // under the default 4% floor (which made it fall back to a fill of the
    // whole block). Splitting the box per storey found less, not more: the
    // upper panes are dim and pale, not warm.
    window: { boxes: [[12, 8, 80, 72]], rule: 'warm', minFound: 0.005 },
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
  // ---- Heroes (512x512, the bake's 0.1094-0.8906 frame), art reset batch O
  // (2026-12-20). Boxes read off a 10% grid over each image. Several heroes
  // were redrawn without the lit thing their part was named for; the part
  // then marks the closest thing that carries the same meaning, and says so.
  // The screen faces the camera, so its rectangle is the screen.
  laptop: { screen: { boxes: [[13, 23, 61, 56]], rule: 'fill' } },
  // The screen as the polygon it is, read off a 5% grid over phone.webp
  // (2026-12-20): `glass` left holes in its pale highlights and took the
  // orange-lit frame (TestFlight 2.23.0).
  phone: {
    screen: {
      boxes: [[15, 24, 86, 67]],
      rule: 'quad',
      points: [[15.0, 31.6], [41.0, 24.6], [85.3, 55.9], [59.6, 66.7]],
      radius: 3,
    },
  },
  'cash-phone': { screen: { boxes: [[27, 22, 78, 62]], rule: 'glass', close: 24 } },
  desk: {
    lamp: { boxes: [[29, 17, 43, 28]], rule: 'lit', largest: true },
    // No screen on the new desk: the closed book is the study light.
    screen: { boxes: [[44, 41, 60, 47]], rule: 'fill' },
  },
  lamp: { lamp: { boxes: [[48, 22, 80, 40]], rule: 'lit' } },
  'ring-light': { lamp: { boxes: [[35, 10, 64, 41]], rule: 'lit' } },
  briefcase: { clasp: { boxes: [[31, 50, 40, 66], [68, 50, 77, 66]], rule: 'warm' } },
  'suit-hanger': {
    // No tie clip: the white shirt, tie and pocket square.
    clasp: { boxes: [[43, 20, 63, 46]], rule: 'pale' },
  },
  gem: { gem: { boxes: [[10, 6, 90, 80]], rule: 'solid' } },
  'gem-pile-small': { gem: { boxes: [[12, 17, 88, 73]], rule: 'solid' } },
  'gem-pile-large': { gem: { boxes: [[10, 22, 90, 76]], rule: 'solid' } },
  crown: { gem: { boxes: [[8, 8, 92, 88]], rule: 'red', close: 3, minFound: 0.005 } },
  diploma: { seal: { boxes: [[31, 40, 70, 80]], rule: 'sat' } },
  passport: { seal: { boxes: [[38, 28, 64, 56]], rule: 'warm' } },
  memorial: {
    // No candle on the new stone: the lilies laid at its foot.
    candle: { boxes: [[54, 51, 84, 75]], rule: 'pale', close: 5 },
  },
  wallet: {
    // No card chip: the banknotes showing at the top.
    chip: { boxes: [[52, 13, 76, 27]], rule: 'pale' },
    // The lit top rim of the leather, where the bake's bevel highlight was.
    edge: { boxes: [[14, 24, 82, 37]], rule: 'bright' },
  },
  'id-badge': {
    // No chip: the gold stripe across the card.
    chip: { boxes: [[58, 66, 76, 86]], rule: 'sat', close: 4 },
  },
  'gym-bag': {
    // No membership fob: the towel on top.
    chip: { boxes: [[44, 24, 87, 40]], rule: 'pale' },
  },
  'server-rack': { led: { boxes: [[28, 18, 58, 75]], rule: 'sat' } },
  'delivery-bag': {
    // No LED: the yellow reflective tape.
    led: { boxes: [[36, 30, 84, 86]], rule: 'sat' },
  },
  headphones: {
    // No LED: the lit rim of the right ear cup.
    led: { boxes: [[45, 42, 80, 84]], rule: 'bright' },
  },
  'shop-shutter': { window: { boxes: [[29, 60, 76, 82]], rule: 'warm', close: 10 } },
  safe: { vault: { boxes: [[33, 17, 50, 76]], rule: 'warm', close: 10 } },
  'car-sedan': { lamp: { boxes: [[10, 47, 52, 57]], rule: 'bright' } },
  motorbike: { lamp: { boxes: [[65, 29, 78, 40]], rule: 'bright', largest: true } },
  bicycle: { lamp: { boxes: [[66, 34, 77, 45]], rule: 'bright', largest: true } },
  // The sound hole and rosette (the strings are thinner than a mask pixel).
  guitar: { inlay: { boxes: [[44, 53, 56, 65]], rule: 'fill' } },
  // The straight-on bank card (WalletDeck crops its face and chip by pixel
  // rects, SLAB / CHIP): the gold contacts, and the bevel all round.
  card: {
    chip: { boxes: [[18.5, 40.5, 30.5, 51.5]], rule: 'sat', close: 3 },
    edge: { boxes: [[0, 0, 100, 100]], rule: 'rim', width: 5 },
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
  const vLit = Math.max(0.42, quantile(vals, 0.4));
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
      else if (rule === 'lit') hit = v >= vLit;
      else if (rule === 'solid') hit = true;
      else if (rule === 'red') hit = (h <= 15 || h >= 340) && s >= 0.6 && v >= 0.55;
      else if (rule === 'glass') hit = s >= 0.3 && v >= 0.25;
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
 * Coverage (0-1 per pixel) of a convex polygon with rounded corners, 4x4
 * supersampled. `points` in pixels, in order (either winding); `r` in pixels.
 * A point is inside when its distance to the polygon shrunk by `r` is <= r.
 */
export function quadCoverage(points, r, w, h) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  const sign = area > 0 ? 1 : -1;
  // Inward unit normals and the edge lines moved in by r.
  const lines = points.map(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % n];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / len) * sign, ny = ((x1 - x0) / len) * sign;
    return { x0: x0 + nx * r, y0: y0 + ny * r, dx: x1 - x0, dy: y1 - y0, nx, ny };
  });
  // The shrunk polygon: each vertex is where two neighbouring moved lines meet.
  const inner = lines.map((a, i) => {
    const b = lines[(i + 1) % n];
    const det = a.dx * b.dy - a.dy * b.dx;
    const t = det === 0 ? 0 : ((b.x0 - a.x0) * b.dy - (b.y0 - a.y0) * b.dx) / det;
    return [a.x0 + a.dx * t, a.y0 + a.dy * t];
  });
  const distOut = (px, py) => {
    let inside = true;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = inner[i], [bx, by] = inner[(i + 1) % n];
      const ex = bx - ax, ey = by - ay;
      const side = (ex * (py - ay) - ey * (px - ax)) * sign;
      if (side < 0) inside = false;
      const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
      best = Math.min(best, Math.hypot(px - (ax + ex * t), py - (ay + ey * t)));
    }
    return inside ? 0 : best;
  };
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const out = new Float32Array(w * h);
  const S = 4;
  for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 1); y < Math.min(h, Math.ceil(Math.max(...ys)) + 1); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 1); x < Math.min(w, Math.ceil(Math.max(...xs)) + 1); x++) {
      let hit = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        if (distOut(x + (sx + 0.5) / S, y + (sy + 0.5) / S) <= r) hit++;
      }
      out[y * w + x] = hit / (S * S);
    }
  }
  return out;
}

/** Fill the holes of a binary shape: zeros the border cannot reach become ones. */
export function fillHoles(bin, w, h) {
  const reach = new Uint8Array(bin.length);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (reach[p] || bin[p]) continue;
    reach[p] = 1;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin[i] || !reach[i] ? 1 : 0;
  return out;
}

/** Separable Gaussian blur of a float plane (sigma in px). */
export function gaussian(src, w, h, sigma) {
  const k = Math.max(1, Math.ceil(sigma * 3));
  const kern = [];
  let sum = 0;
  for (let i = -k; i <= k; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); kern.push(v); sum += v; }
  for (let i = 0; i < kern.length; i++) kern[i] /= sum;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let i = -k; i <= k; i++) { const xx = Math.min(w - 1, Math.max(0, x + i)); v += src[y * w + xx] * kern[i + k]; }
    tmp[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let i = -k; i <= k; i++) { const yy = Math.min(h - 1, Math.max(0, y + i)); v += tmp[yy * w + x] * kern[i + k]; }
    out[y * w + x] = v;
  }
  return out;
}

/** The edge softness of a derived mask, in px (the Gaussian's sigma). */
/**
 * Alpha qualities tried in turn: the first whose file fits the class's mask
 * budget (`SIZE_CLASSES[cls].maskMaxBytes`, scripts/lib/artQa.mjs) is kept.
 * 30 keeps ~8 alpha levels across the edge; 20 and 10 quantise harder (10
 * keeps 4: 0, 81, 174, 255). A soft edge costs bytes on a mask made of many
 * small blobs (the server rack's LEDs, the penthouse's windows), and the
 * budget wins over the softness: the runtime blurs a halo over it anyway.
 */
export const MASK_ALPHA_QUALITIES = [30, 20, 10];
export const EDGE_SIGMA = Number(process.env.EDGE_SIGMA || 1.2);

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
  if (hint.rule === 'quad') {
    const pts = hint.points.map(([x, y]) => [(x / 100) * w, (y / 100) * h]);
    // The same edge softness as every other part.
    const cov = gaussian(quadCoverage(pts, ((hint.radius ?? 3) / 100) * w, w, h), w, h, EDGE_SIGMA);
    for (let i = 0; i < cov.length; i++) if (data[i * 4 + 3] < 128) cov[i] = 0;
    for (let i = 0; i < cov.length; i++) bin[i] = cov[i] >= 0.5 ? 1 : 0;
    return { bin, cov, guessed: false };
  }
  if (!guessed && hint.rule === 'rim') {
    // The outline band: solid pixels that an erosion by `width` removes.
    const solid = new Uint8Array(w * h);
    for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
    const inner = morph(solid, w, h, hint.width ?? 4, false);
    for (const r of rects) for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) {
      const i = y * w + x;
      if (solid[i] && !inner[i]) bin[i] = 1;
    }
    if (bin.reduce((a, v) => a + v, 0) < 12) guessed = true;
  } else if (!guessed) {
    for (const r of rects) classify(img, r, hint.rule, bin);
    // Close over mullions and thin gaps, then drop specks.
    const k = hint.close ?? (hint.rule === 'night' ? 4 : 2);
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
    if (found < boxArea * (hint.minFound ?? MIN_FOUND)) guessed = true;
  }
  if (guessed) {
    bin = new Uint8Array(w * h);
    for (const r of rects) fillRect(bin, r, w);
  }
  // A lit part is lit between its mullions and over its highlights: no holes
  // (a rim is a ring by design and keeps its hole).
  if (hint.rule !== 'rim') bin = fillHoles(bin, w, h);
  // Coverage: a smooth edge instead of a staircase, then registered with the
  // art (cleared where the picture is, so nothing lights where it is clear).
  // Clipped, not multiplied: a mask that copied the image's soft alpha edge
  // (a gem's, whose mask is the gem) cost 10-30% more bytes for an edge the
  // image draws anyway.
  const soft = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) soft[i] = bin[i];
  const cov = gaussian(soft, w, h, EDGE_SIGMA);
  for (let i = 0; i < cov.length; i++) {
    // Keep the interior solid: the blur only shapes the outer edge.
    const c = bin[i] ? Math.max(cov[i], Math.min(1, cov[i] * 2)) : cov[i];
    cov[i] = data[i * 4 + 3] < 128 ? 0 : c;
    bin[i] = cov[i] >= 0.5 ? 1 : 0;
  }
  return { bin, cov, guessed };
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
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'art', 'studio-night', 'manifest.json'), 'utf8'));
  const classes = Object.fromEntries((manifest.assets ?? manifest).map((a) => [a.id, a.class]));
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
      const { cov, guessed } = derivePart(img, HINTS[id][part]);
      const alpha = Uint8Array.from(cov, (c) => (c < 0.02 ? 0 : Math.round(Math.min(1, c) * 255)));
      const px = Buffer.alloc(info.width * info.height * 4, 255);
      let lit = 0;
      for (let i = 0; i < alpha.length; i++) { px[i * 4 + 3] = alpha[i]; if (alpha[i] >= 128) lit++; }
      const budget = SIZE_CLASSES[classes[id]]?.maskMaxBytes ?? Infinity;
      let buf;
      let aq;
      for (aq of MASK_ALPHA_QUALITIES) {
        buf = await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } })
          .webp({ quality: 50, alphaQuality: aq, effort: 6 })
          .toBuffer();
        if (buf.length <= budget) break;
      }
      const file = `${id}.mask.${part}.webp`;
      fs.writeFileSync(path.join(DIR, file), buf);
      masks.push({ part, px });
      console.log(`${file.padEnd(44)} ${(buf.length / 1024).toFixed(1).padStart(5)} KB  ${String(lit).padStart(7)} px  ${guessed ? 'GUESSED (fill)' : HINTS[id][part].rule}${aq !== MASK_ALPHA_QUALITIES[0] ? `  alpha q${aq} (budget)` : ''}`);
    }
    sheet.push({ id, base, masks, width: info.width, height: info.height });
  }
  if (args.includes('--sheet')) await contactSheet(sharp, sheet, args.find((a) => a.startsWith('--sheet=')));
  if (failed) process.exit(1);
}

const HUES = { window: [242, 196, 107], screen: [22, 139, 255], lamp: [245, 178, 92], candle: [247, 185, 85], vault: [226, 194, 122], led: [89, 215, 196], mic: [240, 112, 106], camera: [226, 85, 107], backdrop: [111, 213, 138], clasp: [255, 92, 205], gem: [120, 255, 120], seal: [80, 220, 255], chip: [255, 230, 60], edge: [255, 120, 60], inlay: [190, 120, 255] };

/** tasks/art-reset/masks-R-contact.jpg: each scene with its masks tinted over it, outlined. */
async function contactSheet(sharp, scenes, named) {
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
    const merged = await sharp(await sharp(dim).composite(layers).png().toBuffer()).resize(TW, TH, { fit: 'contain', background: '#071321' }).png().toBuffer();
    const label = Buffer.from(`<svg width="${TW}" height="28" xmlns="http://www.w3.org/2000/svg"><rect width="${TW}" height="28" fill="#071321" fill-opacity="0.8"/><text x="8" y="19" font-family="DejaVu Sans, sans-serif" font-size="15" fill="#E8EEF5">${s.id}: ${s.masks.map((m) => m.part).join(', ')}</text></svg>`);
    tiles.push(await sharp({ create: { width: TW, height: TH, channels: 4, background: '#071321' } }).composite([{ input: merged }, { input: label, left: 0, top: 0 }]).png().toBuffer());
  }
  const rows = Math.ceil(tiles.length / COLS);
  const file = path.join(root, 'tasks', 'art-reset', named ? named.slice('--sheet='.length) : 'masks-R-contact.jpg');
  await sharp({ create: { width: COLS * TW, height: rows * TH, channels: 4, background: '#071321' } })
    .composite(tiles.map((t, i) => ({ input: t, left: (i % COLS) * TW, top: Math.floor(i / COLS) * TH })))
    .flatten({ background: '#071321' })
    .jpeg({ quality: 82 })
    .toFile(file);
  console.log(`${path.relative(root, file)}: ${tiles.length} scenes`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
