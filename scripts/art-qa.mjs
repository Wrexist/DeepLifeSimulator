#!/usr/bin/env node
/**
 * QA gate for the studio-night bake: `npm run art:qa [-- <out dir>]`.
 *
 * Reads art/studio-night/manifest.json and every file in art/studio-night/out
 * and checks, per image: pixel size against its size class, alpha coverage
 * (not empty, not a rectangle, clear corners), mean saturation <= 0.80 (a sanity ceiling), and
 * bytes against the class budget; per mask: registration inside the image's
 * alpha and the mask byte budget. A manifest entry that has not been baked yet
 * is listed, not failed; a file in out/ that no entry explains is a failure.
 * Exits 1 with a table when anything fails. It reads files; it never renders.
 *
 * Generated art (art reset, `"source": "generated"` in the manifest) is not
 * baked, so it has nothing in out/: its image and per-part masks are checked
 * where they SHIP, assets/images/studio-night, against the same checks and
 * its own size class (`scene-r`). A missing generated file fails exactly like
 * a missing bake.
 *
 * The avatar busts (assets/images/avatar-bust, scripts/art/import-busts.mjs)
 * are checked the same way against the `bust` class: every shipped file is
 * registered in components/avatar/bustArt.ts and every registered file
 * exists, and the family fits AVATAR_BUST_BUDGET_KB (scripts/lib/bustBudget.js).
 *
 * WebP decoding uses sharp from art/studio-night (`npm run bake:install`).
 * The checks themselves are pure and unit-tested: scripts/lib/artQa.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SIZE_CLASSES, evaluateAsset, expectedFiles, formatTable } from './lib/artQa.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rigDir = path.join(root, 'art', 'studio-night');
const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const outDir = path.resolve(positional[0] || path.join(rigDir, 'out'));
const shippedDir = path.join(root, 'assets', 'images', 'studio-night');

let sharp;
try {
  sharp = createRequire(path.join(rigDir, 'package.json'))('sharp');
} catch {
  console.error('art-qa: sharp is not installed for art/studio-night. Run `npm run bake:install` first.');
  process.exit(2);
}

const manifest = JSON.parse(fs.readFileSync(path.join(rigDir, 'manifest.json'), 'utf8'));
const rows = [];
const fail = (file, check, value, limit = '') => rows.push({ file, check, value, limit, pass: false });

const seen = new Set();
for (const a of manifest.assets) {
  if (seen.has(a.id)) fail('manifest.json', 'unique id', a.id, 'once');
  seen.add(a.id);
  if (!SIZE_CLASSES[a.class]) fail('manifest.json', 'class', `${a.id}: ${a.class}`, Object.keys(SIZE_CLASSES).join('|'));
}

const files = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => fs.statSync(path.join(outDir, f)).isFile()) : [];
// index.json is the bake's ledger; CONTACT*.jpg are the review sheets
// art/studio-night/contact.mjs writes (never shipped, never required).
const explained = new Set(['index.json', 'CONTACT.jpg', 'CONTACT-masks.jpg']);
const decode = async (file, dir = outDir) => {
  const full = path.join(dir, file);
  const { data, info } = await sharp(full).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { file, img: { width: info.width, height: info.height, data }, bytes: fs.statSync(full).size };
};

let checked = 0;
let generated = 0;
const pending = [];
for (const entry of manifest.assets) {
  const expected = expectedFiles(entry);
  if (entry.source === 'generated') {
    const missing = expected.filter((f) => !fs.existsSync(path.join(shippedDir, f)));
    for (const f of missing) fail(`studio-night/${f}`, 'exists', 'missing', 'imported (scripts/art/import-generated.mjs) and masks derived');
    if (missing.includes(expected[0])) continue;
    const masks = await Promise.all(expected.slice(1).filter((f) => !missing.includes(f)).map((f) => decode(f, shippedDir)));
    rows.push(...evaluateAsset({ id: entry.id, cls: entry.class, image: await decode(expected[0], shippedDir), masks }));
    checked++;
    generated++;
    continue;
  }
  expected.forEach((f) => explained.add(f));
  // A declared asset with no image fails, so a deleted file or a missing out/
  // cannot pass the gate (Codex review, PR #294). An asset that is genuinely
  // not baked yet says so in the manifest with "pending": true.
  if (!files.includes(expected[0])) {
    if (entry.pending === true) { pending.push(entry.id); continue; }
    fail(expected[0], 'exists', 'missing', 'baked (or "pending": true in manifest.json)');
    continue;
  }
  const present = expected.slice(1).filter((f) => files.includes(f));
  for (const f of expected.slice(1)) if (!files.includes(f)) fail(f, 'exists', 'missing', 'baked with its image');
  rows.push(...evaluateAsset({ id: entry.id, cls: entry.class, image: await decode(expected[0]), masks: await Promise.all(present.map((f) => decode(f))) }));
  checked++;
}
for (const f of files) if (!explained.has(f)) fail(f, 'manifest', 'not explained by any entry', 'listed in manifest.json');

// Avatar busts.
const bustDir = path.join(root, 'assets', 'images', 'avatar-bust');
const bustRegistry = fs.readFileSync(path.join(root, 'components', 'avatar', 'bustArt.ts'), 'utf8');
const bustRegistered = [...bustRegistry.matchAll(/require\('@\/assets\/images\/avatar-bust\/([^']+)'\)/g)].map((m) => m[1]);
const bustOnDisk = fs.existsSync(bustDir) ? fs.readdirSync(bustDir).filter((f) => f.endsWith('.webp')) : [];
for (const f of bustOnDisk) if (!bustRegistered.includes(f)) fail(`avatar-bust/${f}`, 'registered', 'not in bustArt.ts', 'scripts/art/import-busts.mjs');
let busts = 0;
let bustBytes = 0;
for (const f of bustRegistered) {
  if (!bustOnDisk.includes(f)) { fail(`avatar-bust/${f}`, 'exists', 'missing', 'imported'); continue; }
  const image = await decode(f, bustDir);
  bustBytes += image.bytes;
  rows.push(...evaluateAsset({ id: f, cls: 'bust', image: { ...image, file: `avatar-bust/${f}` }, masks: [] }));
  busts++;
}
const { AVATAR_BUST_BUDGET_KB } = createRequire(import.meta.url)('./lib/bustBudget.js');
rows.push({ file: 'avatar-bust/*', check: 'family bytes', value: `${(bustBytes / 1024).toFixed(1)} KB`, limit: `<=${AVATAR_BUST_BUDGET_KB} KB`, pass: bustBytes <= AVATAR_BUST_BUDGET_KB * 1024 });

const failures = rows.filter((r) => !r.pass);
const show = process.argv.includes('--all') ? rows : failures;
if (show.length) console.log(formatTable(show) + '\n');
console.log(`art-qa: ${checked} asset(s) (${checked - generated} baked in ${path.relative(root, outDir) || outDir}, ${generated} generated in ${path.relative(root, shippedDir)}), ${busts} avatar bust(s), ${rows.length} check(s), ${failures.length} failure(s)`);
if (pending.length) console.log(`art-qa: not baked yet (${pending.length}): ${pending.join(', ')}`);
process.exit(failures.length ? 1 : 0);
