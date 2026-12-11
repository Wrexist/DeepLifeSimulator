#!/usr/bin/env node
/**
 * QA gate for the studio-night bake: `npm run art:qa [-- <out dir>]`.
 *
 * Reads art/studio-night/manifest.json and every file in art/studio-night/out
 * and checks, per image: pixel size against its size class, alpha coverage
 * (not empty, not a rectangle, clear corners), mean saturation <= 0.55, and
 * bytes against the class budget; per mask: registration inside the image's
 * alpha and the mask byte budget. A manifest entry that has not been baked yet
 * is listed, not failed; a file in out/ that no entry explains is a failure.
 * Exits 1 with a table when anything fails. It reads files; it never renders.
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
const decode = async (file) => {
  const full = path.join(outDir, file);
  const { data, info } = await sharp(full).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { file, img: { width: info.width, height: info.height, data }, bytes: fs.statSync(full).size };
};

let checked = 0;
const pending = [];
for (const entry of manifest.assets) {
  const expected = expectedFiles(entry);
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
  rows.push(...evaluateAsset({ id: entry.id, cls: entry.class, image: await decode(expected[0]), masks: await Promise.all(present.map(decode)) }));
  checked++;
}
for (const f of files) if (!explained.has(f)) fail(f, 'manifest', 'not explained by any entry', 'listed in manifest.json');

const failures = rows.filter((r) => !r.pass);
const show = process.argv.includes('--all') ? rows : failures;
if (show.length) console.log(formatTable(show) + '\n');
console.log(`art-qa: ${checked} asset(s), ${rows.length} check(s), ${failures.length} failure(s) in ${path.relative(root, outDir) || outDir}`);
if (pending.length) console.log(`art-qa: not baked yet (${pending.length}): ${pending.join(', ')}`);
process.exit(failures.length ? 1 : 0);
