// Review sheets for a bake: `node art/studio-night/contact.mjs [outDir]`.
//   <outDir>/CONTACT.jpg        every baked asset, labelled, on the app canvas #071321
//   <outDir>/CONTACT-masks.jpg  every asset that has masks: the union mask tinted
//                               #168BFF with a blurred halo over the image (a
//                               stand-in for Stage 4's runtime GlowMask), plus the
//                               per-part masks in their own hues
// Reads <outDir>/index.json, so it shows exactly what the bake wrote.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.argv[2] || path.join(here, 'out'));
const index = JSON.parse(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8'));
const ids = Object.keys(index.assets);
const BG = { r: 7, g: 19, b: 33, alpha: 1 };
const TILE_W = 300, TILE_H = 262, IMG_W = 284, IMG_H = 213, COLS = 6;
const HUES = { window: '#F2C46B', screen: '#168BFF', lamp: '#F5B25C', vault: '#E2C27A', led: '#59D7C4', clasp: '#E2C27A', chip: '#E2C27A', edge: '#9CC8FF', gem: '#7FE0D2', seal: '#F08A5D', candle: '#F7B955',
  // Creator desk and guitar parts (rig.mjs GLOW_PARTS): pearl rosette, the on-air
  // red of a live mic, the webcam's tally, and the green screen's wash.
  inlay: '#E6DCC8', mic: '#F0706A', camera: '#E2556B', backdrop: '#6FD58A' };

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const label = (text, sub) => Buffer.from(`<svg width="${TILE_W}" height="44" xmlns="http://www.w3.org/2000/svg">
  <text x="8" y="18" font-family="DejaVu Sans, sans-serif" font-size="15" fill="#E8EEF5">${esc(text)}</text>
  <text x="8" y="37" font-family="DejaVu Sans, sans-serif" font-size="11" fill="#8696A8">${esc(sub)}</text></svg>`);

async function fitted(file) {
  return sharp(file).resize(IMG_W, IMG_H, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}
async function tinted(maskFile, hex, opacity = 0.9) {
  const { data, info } = await sharp(maskFile).resize(IMG_W, IMG_H, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let p = 0; p < data.length; p += 4) { data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = Math.round(data[p + 3] * opacity); }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}
async function blurred(buf, sigma) { return sharp(buf).blur(sigma).png().toBuffer(); }

async function sheet(tiles, file) {
  const rows = Math.ceil(tiles.length / COLS);
  const layers = [];
  tiles.forEach((t, i) => {
    const left = (i % COLS) * TILE_W, top = Math.floor(i / COLS) * TILE_H;
    for (const l of t.layers) layers.push({ input: l, left: left + 8, top: top + 6 });
    layers.push({ input: label(t.title, t.sub), left, top: top + IMG_H + 8 });
  });
  await sharp({ create: { width: COLS * TILE_W, height: rows * TILE_H, channels: 4, background: BG } })
    .composite(layers).flatten({ background: BG }).jpeg({ quality: 86 }).toFile(file);
  console.log(`${path.relative(process.cwd(), file)}: ${tiles.length} tiles`);
}

const plain = [], masked = [];
for (const id of ids) {
  const a = index.assets[id];
  const img = path.join(outDir, `${id}.webp`);
  if (!fs.existsSync(img)) continue;
  const kb = (a.files[`${id}.webp`].bytes / 1024).toFixed(1);
  const base = await fitted(img);
  plain.push({ title: id, sub: `${a.class} · ${a.view} · ${kb} KB${a.parts.length ? ' · ' + a.parts.join(', ') : ''}`, layers: [base] });
  if (!a.parts.length) continue;
  const dim = await sharp(base).modulate({ brightness: 0.62 }).png().toBuffer();
  const layers = [dim];
  for (const part of a.parts) {
    const t = await tinted(path.join(outDir, `${id}.mask.${part}.webp`), HUES[part] || '#168BFF');
    layers.push(await blurred(t, 6), t);
  }
  masked.push({ title: id, sub: a.parts.map((p) => `${p} ${(a.files[`${id}.mask.${p}.webp`].bytes / 1024).toFixed(1)} KB`).join(' · '), layers });
}
await sheet(plain, path.join(outDir, 'CONTACT.jpg'));
if (masked.length) await sheet(masked, path.join(outDir, 'CONTACT-masks.jpg'));
