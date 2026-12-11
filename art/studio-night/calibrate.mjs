// Calibration boards: `node art/studio-night/calibrate.mjs <out dir> <id,...> [--tag name]`
// For each id: the v1 render (as shipped) on a card, the night bake on a card,
// the night bake with its glow mask tinted (a stand-in for Stage 4's runtime
// glow) on the bare canvas, and a 104 pt list thumbnail of each on the canvas.
// Writes small JPGs to calibration/<id>[.<tag>].jpg. Review aid only.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const tagAt = argv.indexOf('--tag');
const tag = tagAt >= 0 ? argv.splice(tagAt, 2)[1] : '';
const [outDir, idList] = argv;
const ids = idList.split(',');
const CANVAS = '#071321', CARD = '#102235', ACCENT = '#168BFF';
const PW = 400, PH = 300, M = 16, TOP = 40;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (s, x, y, size = 13, fill = '#C8D4E4') => `<text x="${x}" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" fill="${fill}">${esc(s)}</text>`;

async function fit(file, w, h) {
  return sharp(file).trim({ threshold: 1 }).resize(w, h, { fit: 'inside' }).png().toBuffer();
}
async function panel(img, bg, w = PW, h = PH, pad = 24) {
  const f = await fit(img, w - 2 * pad, h - 2 * pad);
  const meta = await sharp(f).metadata();
  return sharp({ create: { width: w, height: h, channels: 4, background: bg } })
    .composite([{ input: f, left: Math.round((w - meta.width) / 2), top: Math.round((h - meta.height) / 2) }]).png().toBuffer();
}
async function glowed(id) {
  const base = path.join(outDir, `${id}.webp`), mask = path.join(outDir, `${id}.mask.webp`);
  if (!fs.existsSync(mask)) return sharp(base).png().toBuffer();
  const { width, height } = await sharp(base).metadata();
  const m = await sharp(mask).ensureAlpha().extractChannel(3).raw().toBuffer();
  const tintMask = async (blurSigma, gain) => {
    const b = await sharp(m, { raw: { width, height, channels: 1 } }).blur(blurSigma).extractChannel(0).raw().toBuffer();
    return Buffer.from(b.map((v) => Math.min(255, v * gain)));
  };
  const solid = (hex, a) => sharp({ create: { width, height, channels: 3, background: hex } }).joinChannel(a, { raw: { width, height, channels: 1 } }).png().toBuffer();
  const core = await solid('#DCEBFF', await tintMask(0.6, 0.9));
  const halo = await solid(ACCENT, await tintMask(14, 1.6));
  return sharp(base).composite([{ input: halo, blend: 'screen' }, { input: core, blend: 'over' }]).png().toBuffer();
}

for (const id of ids) {
  const night = path.join(outDir, `${id}.webp`);
  const v1 = path.resolve(here, '../game-assets-v1/renders', `${id}.png`);
  const W = M + 3 * (PW + M), H = TOP + PH + 40 + 130;
  const layers = [];
  const cols = [
    [fs.existsSync(v1) ? v1 : night, CARD, 'v1 render (as shipped/archived), card #102235'],
    [night, CARD, 'studio-night bake, card #102235'],
    [await glowed(id), CANVAS, 'night + mask tinted #168BFF (runtime stand-in), canvas'],
  ];
  let svg = text(`${id}${tag ? '  -  ' + tag : ''}`, M, 26, 16, '#E8EEF6');
  for (let i = 0; i < cols.length; i++) {
    const [img, bg, label] = cols[i];
    layers.push({ input: await panel(img, bg), left: M + i * (PW + M), top: TOP });
    svg += text(label, M + i * (PW + M), TOP + PH + 20, 12);
  }
  // 104 pt list thumbnail at 2x on the bare canvas: v1 then night.
  const y2 = TOP + PH + 36;
  svg += text('104 pt thumbnail on #071321: v1 | night', M, y2 + 12, 12, '#8C9CB2');
  for (const [j, img] of [v1, night].entries()) {
    if (!fs.existsSync(img)) continue;
    layers.push({ input: await fit(img, 156, 117), left: M + j * 180, top: y2 + 20 });
  }
  layers.push({ input: Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`), left: 0, top: 0 });
  fs.mkdirSync(path.join(here, 'calibration'), { recursive: true });
  const file = path.join(here, 'calibration', `${id}${tag ? '.' + tag : ''}.jpg`);
  await sharp({ create: { width: W, height: H, channels: 3, background: CANVAS } }).composite(layers).jpeg({ quality: 78, mozjpeg: true }).toFile(file);
  console.log(file, (fs.statSync(file).size / 1024).toFixed(1) + ' KB');
}
