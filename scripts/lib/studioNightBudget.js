/**
 * The shipped studio-night art budget (assets/images/studio-night).
 *
 * WHY THIS REPLACED THE OLD CAP
 * -----------------------------
 * The family used to be held by one flat tripwire in
 * `__tests__/render/worldPrimitives.render.test.tsx`: <= 100 files and
 * <= 1,100 KB. Stage 7 wave D left it at exactly 100 files and 1,066 KB, so
 * the next registered object failed it, while every remaining stage of the
 * immersive program (the wedding rings, the birth rattle, the candle on each
 * home for the death scene, the store's gem pile and perk objects) is planned
 * as studio-night art. The cap was blocking the plan it was written to guard.
 *
 * It was also measuring the wrong things. A file COUNT is not a cost: a glow
 * mask is about 1 KB, so "100 files" charged a mask the same as a scene.
 * And the total said nothing about whether any one file was the size the art
 * bible allows, which is the failure that actually bloats a bundle (a 1024
 * master shipped by mistake).
 *
 * WHAT IS CHECKED NOW
 * -------------------
 * 1. Per file, against the size classes the bake and the art QA gate already
 *    share (`scripts/lib/artQa.mjs` SIZE_CLASSES, ASSETS.md §4.6): a base
 *    must be exactly one class's dimensions and within that class's byte
 *    budget; a mask must match its base's dimensions and stay within the
 *    class's mask budget. This is what stops a master or a bulk copy.
 * 2. The family total, against a ceiling sized from the PLAN, not from
 *    today: what ships now plus the program's remaining studio-night art at
 *    its class budget (below). It is a brake on drift past the plan; the real
 *    payload ceiling is `ASSET_BUDGET_MB` in `assetBudget.js` (24 MB, 12.8 MB
 *    used on 2026-12-13), which this family sits well inside.
 *
 * The registry-equals-disk check stays in the render test: nothing ships
 * unless `components/stage/studioNightArt.ts` names it.
 */
const fs = require('fs');
const path = require('path');

/**
 * Family ceiling, KB. Derivation (2026-12-12, S2 §7 + README §4 Stages 8-9,
 * every new file at its class budget: hero 30 KB + one 2 KB mask):
 *
 *   shipped after Stage 7D                         1,066 KB  (100 files)
 *   Stage 8: rings, rattle, stone+candle plinth,
 *            pill capsule (4 heroes + masks)          128 KB
 *   Stage 8: a candle mask on the six home tiers       12 KB
 *   Stage 9 (SHIPPED, measured): onboarding and store
 *            objects, 20 heroes + 8 part masks         420 KB  (28 files)
 *            (delivery-bag, id-badge, shop-shutter, kettlebell, backpack,
 *            cash-phone, ring-light, safe, suitcase, key-tag, stroller,
 *            stethoscope, duffel, rent-sign, hourglass, crown, dice,
 *            gift-box, headphones, frame; 14-29 KB each, masks <= 2 KB)
 *            plus the store's gem-pile-small, gem-pile-large and
 *            pill capsule (baked in Stage 3, shipped now) + 2 masks   65 KB
 *                                                   -------
 *                                                   1,626 KB  -> 1,800 kept
 *
 * The planned Stage 9 rows (gem pile 32 + perk objects 320 + hobby props
 * 192 = 544 KB) became the 20 objects above at 420 KB. The family measured
 * 1,487 KB on disk once they were registered, 1,552 KB with the gem piles
 * and pill (2026-12-12).
 *
 * Immersive 2 Stage B (SHIPPED, measured 2026-12-13, 30 files, +151 KB):
 *   W2: screen + lamp masks on the six house exteriors
 *       (12 new masks, window masks shrank)             11 KB
 *   W7: room-shared + room-bedsit scenes, 4 masks each   63 KB
 *   W7: office-exec (corner office) scene + 3 masks      32 KB
 *   W15: four season strips (new `strip` class, 720x180) 46 KB
 *                                                   -------
 *   family on disk                                   1,701 KB  (163 files)
 *   B3: the household's vehicle on Home's plinth, two
 *       original generic heroes + one lamp mask each
 *       (car-sedan 17.9 + 1.4, motorbike 29.7 + 0.8)    50 KB  (4 files)
 *                                                   -------
 *   family on disk                                   1,751 KB  (167 files)
 * The owner approved raising this ceiling to about 2,000 KB for the
 * Immersive 2 art (PLAN owner answers, 13 Dec 2026). Stage B fits under
 * 1,800, so it is not raised there; Stage D raises it by what it spends.
 *
 * Immersive 2 Stage D (SHIPPED, measured 2026-12-14, 20 files, +196 KB):
 *   W4: Market possessions, five original heroes + one mask each
 *       bicycle 28.1 + 0.7 (lamp), guitar 17.5 + 1.7 (inlay),
 *       suit-hanger 14.9 + 0.7 (clasp), passport 19.5 + 1.5 (seal),
 *       gym-bag 26.2 + 0.7 (chip)                       111 KB  (10 files)
 *   W5: creator-desk scene 27.3 + five gear masks
 *       (screen, lamp, mic, camera, backdrop) 5.4         33 KB   (6 files)
 *   W9: destination-cafe 23.4 + 1.2 and destination-lounge
 *       25.5 + 1.2 (window), baked in Stage 5, shipped now 51 KB  (4 files)
 *                                                   -------
 *   family on disk                                   1,946 KB  (187 files)
 * Ceiling raised 1,800 -> 1,950: what Stage D spent, rounded up to 10 KB.
 *
 * Immersive 2 Stage E (SHIPPED, measured 2026-12-14, 1 file, +12 KB):
 *   IM4-02: travel-map scene 11.7 (no masks; the app
 *           draws the pins)                          12 KB   (1 file)
 *                                                   -------
 *   family on disk                                   1,958 KB  (188 files)
 * Ceiling raised 1,950 -> 1,960: what Stage E spent, rounded up to 10 KB.
 *
 * Art reset, style R (SHIPPED, measured 2026-12-19, +3,566 KB): the owner
 * rejected the baked art as cheap (tasks/art-reset/PLAN.md); 33 scenes were
 * replaced by generated photoreal scale models and the Work tab's Underworld
 * got its own scene (work-underworld, it borrowed `city` before). They ship
 * in the new `scene-r` class, 1080x810 WebP q70 (Home draws a scene ~1,010 px
 * wide at 3x; 1200x900 q75 measured 5,415 KB for the same 34).
 *   34 scenes, 98-195 KB each                    4,299 KB  (was 888 KB with
 *   69 masks re-derived from the new art           155 KB   their old masks)
 *                                                   -------
 *   family on disk                                   5,524 KB  (190 files)
 * Ceiling raised 1,960 -> 5,530 (+3,570 KB): what the reset spent, rounded up
 * to 10 KB. The shipped payload stays inside ASSET_BUDGET_MB (assetBudget.js).
 *
 * Art reset batch O (SHIPPED, measured 2026-12-20, +168 KB, same 190 files):
 * the owner asked for "items and everything else in the same style". The 49
 * shipped heroes (all but card) are generated in the new `hero-r` class
 * (512x512 like the bake, q70 with alpha quality 70: alpha 90 measured 38%
 * more on a sample with no visible edge gain); the season strips moved to
 * `strip-r` (1080x270, the scene's drawn width); city has a new master (the
 * old one had a checker in its bus shelter); work-recycling is generated.
 *   49 heroes                     951 ->   875 KB
 *   29 hero masks re-derived       32 ->    34 KB
 *   4 season strips                46 ->   175 KB
 *   city + its window mask        132 ->   152 KB
 *   work-recycling                 23 ->   115 KB
 *                                                   -------
 *   family on disk                                   5,692 KB  (190 files)
 * Ceiling raised 5,530 -> 5,700 (+170 KB): what the batch spent, rounded up
 * to 10 KB. The same change deleted 470 KB of unread vehicle cutouts that
 * every build shipped (assets/images/Vehicles), so the binary got smaller.
 *
 * The last hero, card (measured 2026-12-20, +3.3 KB, same 190 files): a
 * straight-on style-R master in `hero-r`, 5.0 -> 7.9 KB, its chip and edge
 * masks 1.4 -> 1.7 KB. Family on disk 5,695 KB, inside the 5,700 ceiling,
 * which is unchanged.
 *
 * Edge fixes (measured 2026-12-20, TestFlight 2.23.0 "edges are not clear",
 * +20.9 KB, same 190 files): every derived mask re-made with its holes
 * filled and a 1.2 px coverage edge instead of a whole-pixel staircase
 * (scripts/art/derive-masks.mjs, scripts/art/audit-edges.py); a soft edge
 * costs alpha bytes. 100 masks 190.3 -> 211.2 KB (each still inside its
 * class's mask budget: the encoder steps alpha quality 30 -> 20 -> 10 for
 * the four that would not fit); the re-matted laptop 11.9 -> 11.8 KB.
 * Family on disk 5,716 KB. Ceiling raised 5,700 -> 5,720 (+20 KB): what the
 * fix spent, rounded up to 10 KB. Alpha quality 10 on every mask measured
 * 188.8 KB and would have fit the old ceiling, at four alpha levels per edge.
 *
 * Lower it when a stage lands under its share. Raise it only in a commit that
 * adds art the plan did not foresee, and add that art to the table above.
 */
const STUDIO_NIGHT_BUDGET_KB = 5720;

const MASK_RE = /^([a-z0-9-]+)\.mask\.([a-z]+)\.webp$/;

/**
 * Pixel size of a WebP from its header (VP8X extended, VP8L lossless, or VP8
 * lossy). Returns null for anything that is not a WebP.
 */
function webpSize(buf) {
  if (buf.length < 30) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
  }
  if (chunk === 'VP8 ') {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  return null;
}

/**
 * The size class whose dimensions match, or null. Two classes can share a
 * pixel size (`hero` and the generated `hero-r`, both 512x512), so a
 * `declared` class (the manifest's) wins when its dimensions match; without
 * one the first matching class in the table is used.
 */
function classFor(size, sizeClasses, declared) {
  if (!size) return null;
  const fits = (c) => c && c.width === size.width && c.height === size.height;
  if (declared && fits(sizeClasses[declared])) return declared;
  const hit = Object.entries(sizeClasses).find(([, c]) => fits(c));
  return hit ? hit[0] : null;
}

/**
 * Evaluate the registered files in `dir`.
 *
 * @param {string} dir  the shipped folder
 * @param {string[]} files  registered file names (the registry's requires)
 * @param {Record<string, {width:number,height:number,maxBytes:number,maskMaxBytes:number}>} sizeClasses
 * @param {Record<string, string>} [declared]  asset id -> its manifest class
 * @returns {{ totalBytes: number, ceilingBytes: number, violations: string[] }}
 */
function evaluateStudioNight(dir, files, sizeClasses, declared = {}) {
  const violations = [];
  const info = new Map();
  let totalBytes = 0;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    totalBytes += buf.length;
    info.set(f, { bytes: buf.length, size: webpSize(buf) });
  }
  for (const f of files) {
    const { bytes, size } = info.get(f);
    const mask = MASK_RE.exec(f);
    if (!size) {
      violations.push(`${f}: not a WebP`);
      continue;
    }
    if (mask) {
      const base = info.get(`${mask[1]}.webp`);
      const cls = base ? classFor(base.size, sizeClasses, declared[mask[1]]) : null;
      if (!base || !cls) {
        violations.push(`${f}: no base in a known size class`);
        continue;
      }
      if (size.width !== base.size.width || size.height !== base.size.height) {
        violations.push(`${f}: ${size.width}x${size.height}, base is ${base.size.width}x${base.size.height}`);
      }
      if (bytes > sizeClasses[cls].maskMaxBytes) {
        violations.push(`${f}: ${(bytes / 1024).toFixed(1)} KB > ${sizeClasses[cls].maskMaxBytes / 1024} KB mask budget`);
      }
      continue;
    }
    const cls = classFor(size, sizeClasses, declared[f.replace(/\.webp$/, '')]);
    if (!cls) {
      violations.push(`${f}: ${size.width}x${size.height} is not a size class (${Object.keys(sizeClasses).join(', ')})`);
      continue;
    }
    if (bytes > sizeClasses[cls].maxBytes) {
      violations.push(`${f}: ${(bytes / 1024).toFixed(1)} KB > ${sizeClasses[cls].maxBytes / 1024} KB ${cls} budget`);
    }
  }
  const ceilingBytes = STUDIO_NIGHT_BUDGET_KB * 1024;
  if (totalBytes > ceilingBytes) {
    violations.push(`family total ${(totalBytes / 1024).toFixed(0)} KB > ${STUDIO_NIGHT_BUDGET_KB} KB ceiling`);
  }
  return { totalBytes, ceilingBytes, violations };
}

module.exports = { STUDIO_NIGHT_BUDGET_KB, webpSize, classFor, evaluateStudioNight };
