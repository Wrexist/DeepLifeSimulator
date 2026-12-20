// The studio-night bake: `npm run bake [-- id,id ...] [--out dir] [--png]`.
//
// Reads manifest.json, renders each asset from art/game-assets-v1/source/
// models.mjs through the one rig (rig.mjs, stage.mjs) in headless Chrome with
// software WebGL, composites AO + contact shadow (composite.mjs) and writes
//   out/<id>.webp              the rest state at its size class (@3x)
//   out/<id>.mask.webp         union of every glow part (white on transparent)
//   out/<id>.mask.<part>.webp  one per glow kind listed in the manifest
//   out/index.json             rig version, bytes and sha256 per file
// `--png` also writes the supersampled composite to out/masters/ (gitignored).
import { Buffer } from 'node:buffer';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { RIG, RIG_VERSION } from './rig.mjs';
import { composite, maskToAlpha, unionMasks } from './composite.mjs';
import { SIZE_CLASSES } from '../../scripts/lib/artQa.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const artRoot = path.resolve(here, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8'));

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const outDir = path.resolve(flag('--out') || path.join(here, 'out'));
const writePng = argv.includes('--png');
const wanted = argv.filter((a) => !a.startsWith('--')).flatMap((a) => a.split(',')).filter(Boolean);
// A generated asset (art reset, "source": "generated") is imported, not baked:
// it has no model, and baking would overwrite nothing it ships.
const generated = (a) => a.source === 'generated';
const jobs = wanted.length
  ? wanted.map((id) => {
      const a = manifest.assets.find((x) => x.id === id) || die(`Not in manifest.json: ${id}`);
      return generated(a) ? die(`${id} is generated art (scripts/art/import-generated.mjs), not baked`) : a;
    })
  : manifest.assets.filter((a) => !generated(a));

function die(msg) { console.error('bake: ' + msg); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript' };
function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let file;
      try { file = path.resolve(artRoot, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
      if (!file.startsWith(artRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}
const decode = async (b64) => {
  const { data, info } = await sharp(Buffer.from(b64, 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const encode = (data, w, h, c, opts) => sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width: w, height: h, channels: 4 } })
  .resize(c.width, c.height, { kernel: 'lanczos3' }).webp(opts).toBuffer();
// Masks: the resize premultiplies alpha, so fully clear pixels come back with
// black RGB and the encoder would pay for the shape twice (RGB and alpha).
// Re-whiten after the resize so the file really is "white RGB, alpha = mask".
const encodeMask = async (data, w, h, c) => {
  const { data: px, info } = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width: w, height: h, channels: 4 } })
    .resize(c.width, c.height, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  for (let p = 0; p < px.length; p += 4) px[p] = px[p + 1] = px[p + 2] = 255;
  return sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).webp(MASK_WEBP).toBuffer();
};
// Masks: RGB is constant white, so only alpha costs bytes. Lossy alpha at 30
// keeps a three-part scene union under the 2 KB mask budget (lossless measured
// 2.9 KB for business-bank) and the runtime blurs the edge anyway.
const MASK_WEBP = { quality: 80, alphaQuality: 30, effort: 6 };
const sha = (b) => createHash('sha256').update(b).digest('hex');

if (!fs.existsSync(path.join(here, 'node_modules', 'three'))) die('run `npm ci --prefix art/studio-night` first');
fs.mkdirSync(outDir, { recursive: true });
const indexPath = path.join(outDir, 'index.json');
const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : { rig: RIG_VERSION, assets: {} };
index.rig = RIG_VERSION;

const server = await serve();
const chrome = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const timings = {};
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/studio-night/stage.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => die('stage did not load: ' + errors.join('; ')));
  for (const job of jobs) {
    const c = SIZE_CLASSES[job.class] || die(`${job.id}: unknown class ${job.class}`);
    const W = c.width * RIG.supersample, H = c.height * RIG.supersample;
    const t0 = Date.now();
    const info = await page.evaluate((j) => window.load(j), { model: job.model, view: job.view, camera: job.camera, width: W, height: H });
    const parts = job.parts || [];
    const missing = parts.filter((p) => !info.kinds[p]);
    if (missing.length) die(`${job.id}: manifest asks for glow parts the model does not have: ${missing.join(', ')} (has ${Object.keys(info.kinds).join(', ') || 'none'})`);
    const beautyB64 = await page.evaluate(() => window.beauty()); const t1 = Date.now();
    const aoB64 = await page.evaluate(() => window.ao()); const t2 = Date.now();
    const maskB64 = parts.length ? await page.evaluate((k) => window.masks(k), parts) : {}; const t3 = Date.now();
    if (errors.length) die(`${job.id}: page error: ${errors.join('; ')}`);

    const beauty = await decode(beautyB64), ao = await decode(aoB64);
    const rgba = composite(beauty.data, ao.data, W, H, RIG.supersample);
    const files = {};
    const put = (name, buf) => { fs.writeFileSync(path.join(outDir, name), buf); files[name] = { bytes: buf.length, sha256: sha(buf) }; };
    put(`${job.id}.webp`, await encode(rgba, W, H, c, { quality: c.quality, alphaQuality: c.alphaQuality, effort: 6 }));
    if (writePng) {
      fs.mkdirSync(path.join(outDir, 'masters'), { recursive: true });
      await sharp(Buffer.from(rgba.buffer), { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(outDir, 'masters', `${job.id}.png`));
    }
    const maskData = [];
    for (const kind of parts) {
      const m = await decode(maskB64[kind]);
      const { data } = maskToAlpha(m.data, W, H);
      maskData.push(data);
      put(`${job.id}.mask.${kind}.webp`, await encodeMask(data, W, H, c));
    }
    if (maskData.length) put(`${job.id}.mask.webp`, await encodeMask(unionMasks(maskData), W, H, c));
    const t4 = Date.now();
    index.assets[job.id] = { model: job.model, view: job.view, class: job.class, parts, rig: RIG_VERSION, files };
    timings[job.id] = { beautyMs: t1 - t0, aoMs: t2 - t1, masksMs: t3 - t2, compositeMs: t4 - t3, totalMs: t4 - t0, triangles: info.triangles };
    console.log(`${job.id.padEnd(24)} ${(timings[job.id].totalMs / 1000).toFixed(1)}s  beauty ${t1 - t0}ms  ao ${t2 - t1}ms  masks ${t3 - t2}ms  composite ${t4 - t3}ms  ${(files[`${job.id}.webp`].bytes / 1024).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}
index.assets = Object.fromEntries(Object.entries(index.assets).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');
const total = Object.values(timings).reduce((s, t) => s + t.totalMs, 0);
console.log(`baked ${jobs.length} asset(s) in ${(total / 1000).toFixed(1)}s with ${RIG_VERSION} (${RIG.ao.directions} AO directions, ${RIG.supersample}x supersample)`);
