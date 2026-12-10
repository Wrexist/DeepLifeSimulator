import { Buffer } from "node:buffer";
// Drives night.html headlessly; writes raw passes to out/raw/. Proof only.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright';
const root = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const jobs = (process.argv[2] || 'room:scene,business-restaurant:scene,business-bank:scene,briefcase:hero').split(',').map(s => s.split(':'));
const K = +(process.argv[3] || 28);
const out = path.join(root, 'out/raw'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const timings = {};
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', e => console.error('PAGEERR', e.message)); page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/night.html`); await page.waitForFunction(() => window.ready, { timeout: 60000 });
  for (const [id, view] of jobs) {
    const t0 = Date.now();
    await page.evaluate(([f, v]) => window.load(f, v), [id + '.glb', view]);
    const b = await page.evaluate(() => window.beauty()); const t1 = Date.now();
    const a = await page.evaluate(k => window.ao(k), K); const t2 = Date.now();
    const m = await page.evaluate(() => window.mask()); const t3 = Date.now();
    fs.writeFileSync(path.join(out, id + '.beauty.png'), Buffer.from(b, 'base64'));
    fs.writeFileSync(path.join(out, id + '.ao.png'), Buffer.from(a, 'base64'));
    fs.writeFileSync(path.join(out, id + '.mask.png'), Buffer.from(m.png, 'base64'));
    timings[id] = { beautyMs: t1 - t0, aoMs: t2 - t1, maskMs: t3 - t2, aoSamples: K, glowParts: m.parts, view };
    console.log(id, JSON.stringify(timings[id]));
  }
} finally { await browser.close(); server.close(); }
fs.writeFileSync(path.join(root, 'out/timings.json'), JSON.stringify(timings, null, 2));
