/**
 * Art QA for the studio-night bake (tasks/immersive/audit/ASSETS.md §4.3-4.6).
 *
 * Pure checks over decoded RGBA images ({ width, height, data }), so they can
 * be unit-tested on tiny in-memory fixtures and the CLI (scripts/art-qa.mjs)
 * only has to decode files. The size classes live HERE, not in the bake, so
 * the gate and the producer cannot drift: art/studio-night/bake.mjs imports
 * them from this file.
 *
 * Saturation is measured the way the asset audit measured the families it
 * graded (mean HSV saturation over pixels with alpha > 200); since the art
 * reset it is a sanity ceiling only (see LIMITS.maxMeanSaturation).
 */

/** Runtime sizes are @3x pixels (ASSETS.md §4.6). Budgets are per file. */
export const SIZE_CLASSES = {
  // 240x180 pt cards at 3x.
  scene: { width: 720, height: 540, quality: 85, alphaQuality: 95, maxBytes: 28 * 1024, maskMaxBytes: 2 * 1024 },
  // ~170 pt square heroes at 3x.
  hero: { width: 512, height: 512, quality: 85, alphaQuality: 95, maxBytes: 30 * 1024, maskMaxBytes: 2 * 1024 },
  // 128 pt collectibles at 3x.
  collectible: { width: 384, height: 384, quality: 80, alphaQuality: 95, maxBytes: 40 * 1024, maskMaxBytes: 2 * 1024 },
  // 240x60 pt foreground bands at 3x: Home's seasonal ground strip (Immersive 2 Stage B, IM2 W15).
  strip: { width: 720, height: 180, quality: 80, alphaQuality: 95, maxBytes: 14 * 1024, maskMaxBytes: 2 * 1024 },
  // Art reset, style R (tasks/art-reset/PLAN.md §3c): the generated
  // photoreal scenes, imported by scripts/art/import-generated.mjs (CLASSES.scene
  // there must match). Home draws a scene `contain` in a scale(220) pt tall
  // box, so at most ~336 pt wide on a Pro Max: ~1,010 px at 3x, and 1080 covers
  // it. Same 4:3 as `scene`, so normalised hotspots are unchanged.
  // Budget from the measured import (2026-12-19, q70, 34 scenes): the largest
  // scene is work-garden at 195.4 KB, so 204 KB (+4%); the largest mask is
  // house-penthouse's window at 4.8 KB, so 6 KB. Masks come from
  // scripts/art/derive-masks.mjs (alpha quality 30, like the bake's).
  'scene-r': { width: 1080, height: 810, quality: 70, alphaQuality: 90, maxBytes: 204 * 1024, maskMaxBytes: 6 * 1024 },
  // Art reset batch O (2026-12-20): the generated heroes, same 512 canvas and
  // the same 0.1094-0.8906 frame as the bake's `hero`, so every layout tuned on
  // the baked heroes still lands. q70 with alpha quality 70: alpha quality 90
  // cost 38% more on a 12-hero sample with no edge difference visible at 3x
  // zoom. 49 heroes measured 875 KB (the 49 baked ones were 951 KB); the
  // largest is the bicycle at 47.8 KB (spokes), so 50 KB (+4%). The largest
  // derived mask is gem's at 1.9 KB, so the bake's 2 KB holds. Same pixel size
  // as `hero`, so the studio-night budget reads the class from the manifest.
  'hero-r': { width: 512, height: 512, quality: 70, alphaQuality: 70, maxBytes: 50 * 1024, maskMaxBytes: 2 * 1024 },
  // Home's season strip, generated: drawn at the scene's width (~1,010 px at
  // 3x), so 1.5x the baked 720x180, same 4:1. Largest measured: season-summer
  // 49.7 KB, so 52 KB (+4%). No parts.
  'strip-r': { width: 1080, height: 270, quality: 70, alphaQuality: 70, maxBytes: 52 * 1024, maskMaxBytes: 2 * 1024 },
  // The avatar busts (owner decision 2026-12-20, lib/avatar/bust.ts),
  // imported by scripts/art/import-busts.mjs. The largest drawn size is
  // Customize's PORTRAIT_SIZE, ~128 pt (384 px at 3x); list avatars crop the
  // head out of the same file. q88 with alpha quality 80 puts the six pilots
  // at 21.3-27.3 KB (q72/alpha 60 measured 11-14 KB with visible blocking in
  // the hair at 3x). Budget: the largest pilot (the afro, 27.3 KB) + ~10%,
  // since the full set carries more big hair than the pilot did. No masks.
  bust: { width: 384, height: 384, quality: 88, alphaQuality: 80, maxBytes: 30 * 1024, maskMaxBytes: 0 },
};

export const LIMITS = {
  // A SANITY ceiling, not a style rule. It was 0.55 and existed to force the
  // muted look the owner rejected on 2026-12-19 ("boring and bland and
  // cheap", tasks/art-reset/PLAN.md §1.2). The style-R scenes measure
  // 0.34-0.64 (destination-lounge is the top, its green velvet sofa), the
  // baked set stays under 0.55. 0.80 still fails what this check is for: a
  // broken file, such as swapped channels, a flat saturated fill or a
  // posterised export, which measures 0.85-1.0 on the same measure.
  maxMeanSaturation: 0.80,
  // Transparent-background policy: enough clear pixels that it is not a
  // rectangle, enough solid ones that it is not empty.
  minClearFraction: 0.10,
  minSolidFraction: 0.03,
  // Corners must be clear: a baked slab fills them first.
  maxCornerAlpha: 8,
  // A mask pixel (alpha >= 128) must sit on image alpha >= 128; antialiased
  // edges may disagree on at most this fraction of the lit mask pixels.
  maxMaskOutside: 0.01,
};

function alphaAt(img, i) { return img.data[i * 4 + 3]; }

export function checkSize(img, cls) {
  const c = SIZE_CLASSES[cls];
  if (!c) return { pass: false, value: `unknown class "${cls}"`, limit: Object.keys(SIZE_CLASSES).join('|') };
  return { pass: img.width === c.width && img.height === c.height, value: `${img.width}x${img.height}`, limit: `${c.width}x${c.height}` };
}

export function alphaCoverage(img) {
  const n = img.width * img.height;
  let clear = 0, solid = 0;
  for (let i = 0; i < n; i++) { const a = alphaAt(img, i); if (a < 10) clear++; if (a > 240) solid++; }
  const w = img.width, h = img.height;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => alphaAt(img, i));
  return { clear: clear / n, solid: solid / n, cornerMax: Math.max(...corners) };
}

export function checkAlpha(img) {
  const c = alphaCoverage(img);
  const pass = c.clear >= LIMITS.minClearFraction && c.solid >= LIMITS.minSolidFraction && c.cornerMax <= LIMITS.maxCornerAlpha;
  return {
    pass,
    value: `clear ${c.clear.toFixed(2)} solid ${c.solid.toFixed(2)} corner ${c.cornerMax}`,
    limit: `clear>=${LIMITS.minClearFraction} solid>=${LIMITS.minSolidFraction} corner<=${LIMITS.maxCornerAlpha}`,
  };
}

export function meanSaturation(img) {
  let sum = 0, count = 0;
  const d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] <= 200) continue;
    const mx = Math.max(d[p], d[p + 1], d[p + 2]), mn = Math.min(d[p], d[p + 1], d[p + 2]);
    sum += mx === 0 ? 0 : (mx - mn) / mx;
    count++;
  }
  return count ? sum / count : 0;
}

export function checkSaturation(img) {
  const s = meanSaturation(img);
  return { pass: s <= LIMITS.maxMeanSaturation, value: s.toFixed(3), limit: `<=${LIMITS.maxMeanSaturation}` };
}

export function maskRegistration(mask, img) {
  if (mask.width !== img.width || mask.height !== img.height) return { lit: 0, outside: 0, sizeMismatch: true };
  const n = img.width * img.height;
  let lit = 0, outside = 0;
  for (let i = 0; i < n; i++) {
    if (alphaAt(mask, i) < 128) continue;
    lit++;
    if (alphaAt(img, i) < 128) outside++;
  }
  return { lit, outside, sizeMismatch: false };
}

export function checkMask(mask, img) {
  const r = maskRegistration(mask, img);
  if (r.sizeMismatch) return { pass: false, value: `${mask.width}x${mask.height}`, limit: `${img.width}x${img.height}` };
  const frac = r.lit ? r.outside / r.lit : 0;
  return { pass: r.lit > 0 && frac <= LIMITS.maxMaskOutside, value: `lit ${r.lit} outside ${(frac * 100).toFixed(2)}%`, limit: `lit>0 outside<=${LIMITS.maxMaskOutside * 100}%` };
}

export function checkBytes(bytes, max) {
  return { pass: bytes <= max, value: `${(bytes / 1024).toFixed(1)} KB`, limit: `<=${(max / 1024).toFixed(0)} KB` };
}

/**
 * One asset: { id, cls, image: {file, img, bytes}, masks: [{file, img, bytes}] }.
 * Returns table rows { file, check, value, limit, pass }.
 */
export function evaluateAsset(asset) {
  const rows = [];
  const add = (file, check, r) => rows.push({ file, check, ...r });
  const c = SIZE_CLASSES[asset.cls];
  const { file, img, bytes } = asset.image;
  add(file, 'size', checkSize(img, asset.cls));
  add(file, 'alpha', checkAlpha(img));
  add(file, 'saturation', checkSaturation(img));
  if (c) add(file, 'bytes', checkBytes(bytes, c.maxBytes));
  for (const m of asset.masks) {
    add(m.file, 'registration', checkMask(m.img, img));
    if (c) add(m.file, 'bytes', checkBytes(m.bytes, c.maskMaxBytes));
  }
  return rows;
}

/**
 * Files an asset must have: the image, the union mask and one per part.
 * A generated asset (`"source": "generated"`, art reset) has no union mask:
 * it is checked where it ships, and nothing ships a union.
 */
export function expectedFiles(entry) {
  const parts = entry.parts || [];
  const files = [`${entry.id}.webp`];
  if (parts.length && entry.source !== 'generated') files.push(`${entry.id}.mask.webp`);
  files.push(...parts.map((p) => `${entry.id}.mask.${p}.webp`));
  return files;
}

export function formatTable(rows) {
  const head = ['', 'file', 'check', 'value', 'limit'];
  const body = rows.map((r) => [r.pass ? 'ok' : 'FAIL', r.file, r.check, String(r.value), String(r.limit)]);
  const widths = head.map((_, i) => Math.max(head[i].length, ...body.map((b) => b[i].length)));
  const line = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  return [line(head), line(widths.map((w) => '-'.repeat(w))), ...body.map(line)].join('\n');
}
